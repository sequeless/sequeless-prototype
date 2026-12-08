/**
 * The automation editor for one type, on `/automation/:type`. The type's state machine is drawn as a diagram with a
 * table of its transitions and an inspector for the chosen one; `?view=rules` shows the same transitions as
 * sentences. Every edit is a change to the ontology session, and only the change card saves it.
 *
 * Wide layout: the list and the inspector side by side, and the first transition chosen. Phone layout: the list is
 * the page, and a tapped transition opens the inspector as a sheet; nothing is chosen until then.
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, convertToParamMap, Router, RouterLink } from '@angular/router';
import { SettingsClient, TypesClient, VocabularyClient } from '@sequeless/core-api';
import type {
  ApiError,
  SettingsResponse,
  TypeDetailResponse,
  VocabularyResponse,
} from '@sequeless/core-api';
import { ControlRegistry, ImportFlow, OntologySession, SqChangeCard } from '@sequeless/ontology';
import { readClasses, readProperties, readStateMachine } from '@sequeless/rdf';
import type { RdfStore, StateMachineView } from '@sequeless/rdf';
import {
  scrollPageToTop,
  SqNotice,
  SqPageHeader,
  SqProblemBanner,
} from '@sequeless/ui-kit';
import type { SqCrumb } from '@sequeless/ui-kit';
import { catchError, firstValueFrom, of } from 'rxjs';

import { EXTRA_TABS, GUARD_CHECK, stateCounts } from './extension-slots';
import { AutomationSummary } from '../runs/automation-summary';
import { InspectorSheet } from './inspector-sheet';
import { SqRuleDiagram } from './rule-diagram';
import { planEdit, readableProperties, watchableProperties } from './rule-edits';
import type { EditContext, RuleEdit } from './rule-edits';
import { SqRuleInspector } from './rule-inspector';
import { humanise, localName, orderedStates, readRules, ruleChange, triggerPhrase } from './rule-model';
import type { Rule, RuleChange, RuleReadOptions } from './rule-model';
import { SqRuleSentences } from './rule-sentences';

const EMPTY_PARAMS = convertToParamMap({});

/** The badge of a row whose transition the descriptor changed or does not have; none when they agree. */
const CHANGE_MARK: Readonly<Record<RuleChange, string | null>> = {
  same: null,
  changed: 'Changed',
  new: 'New',
};

/**
 * The words the rules are shown with: labels of classes and properties (else the local name), the action kinds
 * from the vocabulary (else humanised), and the labels the imported descriptor gives transitions.
 */
function readOptions(
  store: RdfStore | null,
  vocabulary: VocabularyResponse | null,
  descriptor: TypeDetailResponse | null,
): RuleReadOptions {
  const labels = new Map<string, string>();
  if (store) {
    for (const { iri, label } of [...readClasses(store), ...readProperties(store)]) {
      if (label) {
        labels.set(iri, label);
      }
    }
  }
  const importedLabels = new Map<string, string>();
  for (const t of descriptor?.stateMachine?.transitions ?? []) {
    if (t.label) {
      importedLabels.set(t.name, t.label);
    }
  }
  return {
    labelOf: (iri) => labels.get(iri) ?? localName(iri),
    kindLabel: (kind) =>
      vocabulary?.actionKinds.find((k) => k.kind === kind)?.label ?? humanise(localName(kind)),
    importedLabels,
  };
}

@Component({
  selector: 'sq-state-machine-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    SqChangeCard,
    SqNotice,
    SqPageHeader,
    SqProblemBanner,
    SqRuleDiagram,
    SqRuleInspector,
    SqRuleSentences,
  ],
  providers: [OntologySession, ControlRegistry, ImportFlow, AutomationSummary],
  template: `
    <sq-page-header [title]="title()" [crumbs]="crumbs()" [lead]="lead()">
      <span sqActions class="sq-seg" role="group" aria-label="View">
        <a
          [routerLink]="[]"
          [queryParams]="{ view: null }"
          queryParamsHandling="merge"
          [class.on]="!rulesView()"
          [attr.aria-current]="rulesView() ? null : 'page'"
          (click)="reopened = false"
        >Editor</a>
        <a
          [routerLink]="[]"
          [queryParams]="{ view: 'rules' }"
          queryParamsHandling="merge"
          [class.on]="rulesView()"
          [attr.aria-current]="rulesView() ? 'page' : null"
        >Read all rules</a>
      </span>
    </sq-page-header>

    @if (problem(); as problem) {
      <sq-problem-banner [problems]="problem" />
    }
    <sq-change-card />
    @if (settings(); as s) {
      @if (s.automation.running) {
        <p class="sq-hint">Automatic rules run through the {{ s.automation.adapter }} adapter.</p>
      } @else {
        <sq-notice kind="attention" summary="Automatic transitions do not run on this server.">
          Change, timer and signal rules run only when the server is started with an automation
          adapter. A person can still press the button.
        </sq-notice>
      }
    }

    @if (machine(); as m) {
      @if (rulesView()) {
        <sq-rule-sentences [rules]="rules()" [counts]="counts()" />
      } @else {
        <div class="editor">
          <div class="list" [attr.inert]="sheet.open() ? '' : null">
            <sq-rule-diagram
              [machine]="m"
              [rules]="rules()"
              [selected]="selectedName()"
              [counts]="counts()"
              (ruleSelect)="choose($event, focusedElement())"
            />
            <table class="sq-table pick" aria-label="Transitions">
              <thead>
                <tr>
                  <th scope="col">Transition</th>
                  <th scope="col">From → To</th>
                  <th scope="col">Runs when</th>
                  <th scope="col">If</th>
                  <th scope="col">Side effects</th>
                </tr>
              </thead>
              <tbody>
                @for (rule of rules(); track rule.name ?? $index) {
                  <tr
                    tabindex="0"
                    [class.sel]="isSelected(rule)"
                    [attr.aria-current]="isSelected(rule) ? 'true' : null"
                    (click)="pickRow(rule, $event)"
                    (keydown)="rowKey(rule, $event)"
                  >
                    <td>
                      <strong>{{ rule.label }}</strong>
                      @if (changeMarks().get(rule); as mark) {
                        <span class="sq-badge mark">{{ mark }}</span>
                      }
                    </td>
                    <td>{{ rule.fromLabel }} → {{ rule.toLabel }}</td>
                    <td>{{ phrase(rule.trigger) }}</td>
                    <td>{{ rule.guard ? 'Yes' : '—' }}</td>
                    <td>{{ rule.actions.length }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5">No transitions yet.</td>
                  </tr>
                }
              </tbody>
            </table>
            <button
              type="button"
              class="sq-btn"
              [disabled]="states().length === 0"
              (click)="addTransition()"
            >
              + New transition
            </button>
          </div>

          <div
            class="inspector"
            [class.sheet-open]="sheet.open()"
            [attr.role]="sheet.open() ? 'dialog' : null"
            [attr.aria-modal]="sheet.open() ? 'true' : null"
            [attr.aria-label]="sheet.open() ? 'Edit transition ' + (selectedRule()?.label ?? '') : null"
          >
            @if (sheet.open()) {
              <header class="sheet-head">
                <button #back type="button" class="sq-btn quiet" (click)="sheet.hide()">
                  ‹ Transitions
                </button>
                <strong>{{ selectedRule()?.label }}</strong>
              </header>
            }
            @if (selectedRule(); as rule) {
              <sq-rule-inspector
                [rule]="rule"
                [typeName]="name()"
                [states]="states()"
                [descriptor]="descriptor()"
                [vocabulary]="vocabulary()"
                [readable]="readable()"
                [watchable]="watchable()"
                [rules]="rules()"
                [editError]="editError()"
                [extraTabs]="extraTabs"
                [guardCheck]="guardCheck"
                (edit)="applyEdit($event)"
              />
            } @else if (!sheet.phone()) {
              <p class="sq-hint">Select a transition to edit it.</p>
            }
          </div>
        </div>
      }
    } @else if (noMachine()) {
      <p class="sq-hint">
        This type has no state machine yet.
        <a [routerLink]="['/ontology/raw']" [queryParams]="{ view: 'code' }">Edit as Turtle</a>
      </p>
    } @else if (!problem()) {
      <p class="sq-hint">Loading the rules…</p>
    }
  `,
  styles: `
    :host { display: block; }
    p { margin: 0; }
    .editor { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 24px; align-items: start; }
    .list { display: grid; gap: 12px; min-width: 0; }
    .pick tbody tr { cursor: pointer; }
    .pick tbody tr.sel { background: var(--sq-brand-50); }
    .mark { margin-left: 8px; }
    .pick tbody tr:focus-visible { outline: 2px solid var(--sq-brand-600); outline-offset: -2px; }
    .inspector {
      position: sticky;
      top: 8px;
      display: grid;
      gap: 12px;
      align-content: start;
      padding: 16px;
      border: 1px solid var(--sq-line);
      border-radius: var(--sq-radius-md);
      background: var(--sq-paper-0);
      font-size: var(--sq-text-sm);
    }
    .sheet-head { display: none; }
    @media (max-width: 900px) {
      .editor { display: block; }
      .inspector { display: none; }
      .inspector.sheet-open {
        display: grid;
        position: fixed;
        inset: 0;
        z-index: 100;
        overflow-y: auto;
        overscroll-behavior: contain;
        border: 0;
        border-radius: 0;
        padding: 0 16px 48px;
      }
      .sheet-head {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        gap: 12px;
        margin: 0 -16px;
        padding: 8px 16px;
        background: var(--sq-paper-0);
        border-bottom: 1px solid var(--sq-line);
      }
    }
  `,
})
export class SqStateMachineView {
  /** Overrides the route's `:type` parameter; the shell does not bind route params to inputs. */
  readonly type = input<string>();

  private readonly types = inject(TypesClient);
  private readonly session = inject(OntologySession);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router);
  private readonly routeParams = toSignal(this.route?.paramMap ?? of(EMPTY_PARAMS), {
    initialValue: EMPTY_PARAMS,
  });
  private readonly queryParams = toSignal(this.route?.queryParamMap ?? of(EMPTY_PARAMS), {
    initialValue: EMPTY_PARAMS,
  });
  private readonly backButton = viewChild<ElementRef<HTMLButtonElement>>('back');

  /** Loaded once: the vocabulary and the settings. A failed request leaves null, which the views handle. */
  protected readonly vocabulary = toSignal(
    inject(VocabularyClient).get().pipe(catchError(() => of(null))),
    { initialValue: null },
  );
  protected readonly settings = toSignal(
    inject(SettingsClient).get().pipe(catchError(() => of<SettingsResponse | null>(null))),
    { initialValue: null },
  );

  /** The phone sheet. Its `open` and `phone` signals drive the template; `dispose` runs on destroy. */
  protected readonly sheet = new InspectorSheet({
    initialFocus: () => this.backButton()?.nativeElement,
    scroller: () => this.scrollingAncestor(),
  });

  protected readonly name = computed(() => this.type() ?? this.routeParams().get('type') ?? '');
  protected readonly descriptor = signal<TypeDetailResponse | null>(null);
  private readonly describeError = signal<ApiError | null>(null);
  protected readonly problem = computed(() => this.describeError() ?? this.session.loadError());
  /** Object counts per state, from the automation summary of this type; null when they are not known. */
  protected readonly counts = stateCounts(this.descriptor);
  protected readonly extraTabs = EXTRA_TABS;
  protected readonly guardCheck = GUARD_CHECK;

  /** The transition the user chose, by name. Null until a tap (phone) or until the wide layout's default applies. */
  private readonly picked = signal<string | null>(null);
  protected readonly editError = signal<string | null>(null);
  /** The type whose descriptor was asked for last: a different one starts from nothing. */
  private shownName: string | null = null;
  /** The `?transition=` name already applied, so that it selects once and not again after each change. */
  private handledTransition: string | null = null;
  /** Set when the reading view was shown, so that the next `?transition=` link opens the sheet even if it names the pick. */
  protected reopened = false;

  protected readonly rulesView = computed(() => this.queryParams().get('view') === 'rules');
  private readonly transitionParam = computed(() => this.queryParams().get('transition'));
  protected readonly phrase = triggerPhrase;

  protected readonly label = computed(() => this.descriptor()?.label ?? this.name());
  protected readonly title = computed(() => `${this.label()} rules`);
  protected readonly lead = computed(
    () =>
      `The states a ${this.label()} moves through, and what moves it: a person, a timer, a change or a signal.`,
  );
  protected readonly crumbs = computed<SqCrumb[]>(() => [
    { label: 'Automation', link: ['/automation'] },
    { label: this.label() },
  ]);

  private readonly typeIri = computed(() => this.descriptor()?.iri ?? null);

  /** The working store. Read through the revision, because the store itself is mutated in place. */
  private workingStore(): RdfStore | null {
    this.session.revision();
    return this.session.store();
  }

  protected readonly machine = computed<StateMachineView | null>(() => {
    const store = this.workingStore();
    const iri = this.typeIri();
    return store && iri ? readStateMachine(store, iri) : null;
  });
  /** The type is known and the ontology is loaded, but the type has no state machine in it. */
  protected readonly noMachine = computed(
    () => this.descriptor() !== null && this.workingStore() !== null && this.machine() === null,
  );
  protected readonly states = computed(() => {
    const machine = this.machine();
    return machine ? orderedStates(machine) : [];
  });
  private readonly ruleOptions = computed(() =>
    readOptions(this.workingStore(), this.vocabulary(), this.descriptor()),
  );
  protected readonly rules = computed<readonly Rule[]>(() => {
    const store = this.workingStore();
    const machine = this.machine();
    return store && machine ? readRules(store, machine, this.ruleOptions()) : [];
  });
  /** The Changed or New badge of each row, compared with the descriptor's transition of the same name. */
  protected readonly changeMarks = computed(() => {
    const imported = this.descriptor()?.stateMachine?.transitions ?? [];
    return new Map(
      this.rules().map((rule) => {
        const change = ruleChange(rule, imported.find((t) => t.name === rule.name));
        return [rule, CHANGE_MARK[change]] as const;
      }),
    );
  });
  protected readonly readable = computed(() => {
    const store = this.workingStore();
    const iri = this.typeIri();
    return store && iri ? readableProperties(store, iri) : [];
  });
  protected readonly watchable = computed(() => {
    const store = this.workingStore();
    const iri = this.typeIri();
    return store && iri ? watchableProperties(store, iri) : [];
  });

  /**
   * The name of the selected transition. A chosen one wins while it exists. Otherwise the wide layout takes the
   * first transition, and the phone layout takes none until a tap.
   */
  protected readonly selectedName = computed<string | null>(() => {
    const picked = this.picked();
    if (picked !== null && this.rules().some((r) => r.name === picked)) {
      return picked;
    }
    return this.sheet.phone() ? null : (this.rules()[0]?.name ?? null);
  });
  protected readonly selectedRule = computed<Rule | null>(() => {
    const name = this.selectedName();
    return name === null ? null : (this.rules().find((r) => r.name === name) ?? null);
  });

  constructor() {
    scrollPageToTop();
    void this.session.ensureLoaded();

    effect((onCleanup) => {
      const name = this.name();
      this.session.importRevision();
      let stale = false;
      onCleanup(() => (stale = true));
      untracked(() => void this.load(name, () => stale));
    });

    effect(() => {
      const wanted = this.transitionParam();
      const rules = this.rules();
      const reading = this.rulesView();
      untracked(() => {
        if (reading) {
          // The reading view has no sheet. Leaving it (Edit on a card) applies the link once, and that opens the sheet.
          this.handledTransition = null;
          this.reopened = true;
          return;
        }
        this.selectWanted(wanted, rules);
      });
    });

    // Reload and tab close warn while there are edits the server does not have; in-app navigation does not.
    const warnBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (this.session.dirty()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      this.sheet.dispose();
    });
  }

  protected isSelected(rule: Rule): boolean {
    return rule.name !== null && rule.name === this.selectedName();
  }

  /** Chooses a transition by name. On a phone this also opens the sheet; on the wide layout `show` does nothing. */
  protected choose(name: string, opener: HTMLElement | null): void {
    if (!name) {
      return;
    }
    this.editError.set(null);
    this.select(name, opener);
  }

  protected pickRow(rule: Rule, event: Event): void {
    const row = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.choose(rule.name ?? '', row);
  }

  protected rowKey(rule: Rule, event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.pickRow(rule, event);
    }
  }

  protected focusedElement(): HTMLElement | null {
    return document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  protected addTransition(): void {
    this.applyEdit({ type: 'addTransition' });
  }

  /** Plans an inspector edit against the store. An error is shown; a delta is applied to the session. */
  protected applyEdit(edit: RuleEdit): void {
    const store = this.workingStore();
    const machine = this.machine();
    if (!store || !machine) {
      return;
    }
    const outcome = planEdit(store, this.selectedRule(), edit, this.editContext(machine));
    if ('error' in outcome) {
      this.editError.set(outcome.error);
      return;
    }
    this.session.apply(outcome.delta);
    this.editError.set(null);
    if (edit.type === 'rename') {
      this.select(edit.name.trim());
    }
    if (edit.type === 'removeTransition') {
      this.picked.set(null);
      this.sheet.hide();
    }
  }

  /**
   * Makes `name` the chosen transition and writes it to the `transition` parameter, so that the editor, a reload and
   * the reading view agree. The write replaces the current entry and passes its history state on, because that state
   * holds the phone sheet's mark. A phone sheet opens after the write, so its own history entry carries the new URL
   * and Back returns to the same choice.
   */
  private select(name: string, opener: HTMLElement | null = null): void {
    this.picked.set(name);
    this.handledTransition = null;
    this.reopened = false;
    void this.router
      .navigate([], {
        relativeTo: this.route,
        queryParams: { transition: name },
        queryParamsHandling: 'merge',
        replaceUrl: true,
        state: { ...window.history.state },
      })
      .then(() => this.sheet.show(opener));
  }

  private editContext(machine: StateMachineView): EditContext {
    return {
      machine,
      rules: this.rules(),
      resolveProperty: (name) => this.resolveProperty(name),
    };
  }

  /**
   * `prefix:name` expands with the document's prefix; a bare name is a readable property of the type, by its local
   * name. Anything else is unknown.
   */
  private resolveProperty(name: string): string | null {
    const colon = name.indexOf(':');
    if (colon > 0) {
      const base = this.session.baseDocument()?.prefixes[name.slice(0, colon)];
      return typeof base === 'string' ? base + name.slice(colon + 1) : null;
    }
    return this.readable().find((p) => localName(p.iri) === name)?.iri ?? null;
  }

  /**
   * Selects the `?transition=` rule once it exists. A link to a rule other than the chosen one opens the sheet on the
   * phone layout; a pick already opened it (see `select`), and its URL write arrives here with the same name.
   */
  private selectWanted(wanted: string | null, rules: readonly Rule[]): void {
    if (!wanted || wanted === this.handledTransition || !rules.some((r) => r.name === wanted)) {
      return;
    }
    const fromLink = wanted !== this.picked() || this.reopened;
    this.reopened = false;
    this.handledTransition = wanted;
    this.picked.set(wanted);
    if (fromLink) {
      this.sheet.show(null);
    }
  }

  /** The nearest ancestor that scrolls, which is the one the sheet locks (the shell's content, not the document). */
  private scrollingAncestor(): HTMLElement | null {
    for (let el = this.host.nativeElement.parentElement; el; el = el.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY)) {
        return el;
      }
    }
    return null;
  }

  private async load(name: string, isStale: () => boolean): Promise<void> {
    if (!name) {
      return;
    }
    if (name !== this.shownName) {
      this.shownName = name;
      this.descriptor.set(null);
      this.picked.set(null);
      this.handledTransition = null;
    }
    this.describeError.set(null);
    try {
      const detail = await firstValueFrom(this.types.describe(name));
      if (!isStale()) {
        this.descriptor.set(detail);
      }
    } catch (error) {
      if (!isStale()) {
        this.describeError.set(error as ApiError);
      }
    }
  }
}
