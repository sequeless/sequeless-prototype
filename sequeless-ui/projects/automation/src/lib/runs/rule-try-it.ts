/**
 * Contract (runs/rule-try-it.ts): `SqRuleTryIt` is the Try it tab. It picks an object and shows the server's verdict for
 * the selected transition and for each other imported transition that leaves the object's state. Nothing is stored. A
 * transition that is not imported shows the import hint and makes no call. The pane only words the server's answer.
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ObjectsClient, TypesClient } from '@sequeless/core-api';
import type {
  ApiError,
  BusinessObjectResponse,
  DryRunRequest,
  DryRunResponse,
  ExpressionErrorResponse,
  StateResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { SqField, SqNotice, SqProblemBanner } from '@sequeless/ui-kit';
import { forkJoin } from 'rxjs';

import { localName } from '../state-machine-view/rule-model';
import type { Rule } from '../state-machine-view/rule-model';
import { describeApiAction } from './runs-format';

const PAGE_SIZE = 50;
const MAX_GUARD_LENGTH = 2000;
const SELF_PATTERN = /\bself\.([A-Za-z_][A-Za-z0-9_]*)/g;

interface Fact {
  readonly label: string;
  readonly value: string;
}

/** The server's answer for one transition, worded for the pane. */
interface VerdictRow {
  readonly name: string;
  readonly mine: boolean;
  readonly label: string;
  readonly allowed: boolean;
  readonly verdict: string;
  readonly guardError: string | null;
  readonly sideEffects: readonly string[];
}

/** What is shown above the verdicts: the object's state, the values the condition reads and two notes. */
interface Header {
  readonly stateLabel: string;
  readonly facts: readonly Fact[];
  readonly tooLong: boolean;
  readonly draftNote: boolean;
}

/** One dry run to send. The selected transition is always first. */
interface Send {
  readonly name: string;
  readonly request: DryRunRequest;
}

interface Plan {
  readonly header: Header;
  readonly sends: readonly Send[];
}

interface Shown {
  readonly header: Header;
  readonly rows: readonly VerdictRow[];
}

/** Imported means the descriptor has a transition with the rule's name. */
function isImported(rule: Rule, descriptor: TypeDetailResponse | null): boolean {
  const transitions = descriptor?.stateMachine?.transitions ?? [];
  return rule.name !== null && transitions.some((t) => t.name === rule.name);
}

/** The properties the condition reads as `self.<name>`, each once, in order of appearance. */
function readProperties(guard: string): string[] {
  const names = new Set<string>();
  for (const match of guard.matchAll(SELF_PATTERN)) {
    names.add(match[1]);
  }
  return [...names];
}

function valueText(value: unknown): string {
  if (value === null || value === undefined) {
    return 'empty';
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function stateLabelOf(states: readonly StateResponse[], shortName: string | null): string {
  if (shortName === null) {
    return 'No state';
  }
  return states.find((s) => s.name === shortName)?.label || shortName;
}

function errorText(error: ExpressionErrorResponse): string {
  return error.line !== null && error.column !== null
    ? `Line ${error.line}, column ${error.column}: ${error.message}`
    : error.message;
}

function rowFor(response: DryRunResponse, mine: boolean): VerdictRow {
  const error = response.guard?.error ?? null;
  return {
    name: response.transition,
    mine,
    label: response.label || response.transition,
    allowed: response.available,
    verdict: response.available ? 'Allowed' : (response.reason ?? 'Not allowed'),
    guardError: error === null ? null : errorText(error),
    sideEffects: response.actions.map((action) => describeApiAction(action)),
  };
}

/**
 * The sends for one pick. The draft condition goes only with the selected transition, and only when it differs from the
 * imported one. Over-long text sends nothing.
 */
function planFor(rule: Rule, descriptor: TypeDetailResponse, object: BusinessObjectResponse): Plan {
  const name = rule.name ?? '';
  const states = descriptor.stateMachine?.states ?? [];
  const transitions = descriptor.stateMachine?.transitions ?? [];
  const imported = transitions.find((t) => t.name === name)?.guard ?? '';

  const guard = rule.guard ?? '';
  const draft = guard.trim();
  const tooLong = guard.length > MAX_GUARD_LENGTH;
  const header: Header = {
    stateLabel: stateLabelOf(states, object.state),
    facts: readProperties(guard).map((property) => ({
      label: `self.${property}`,
      value: valueText(object.properties[property]),
    })),
    tooLong,
    draftNote: draft === '' && imported.trim() !== '',
  };
  if (tooLong) {
    return { header, sends: [] };
  }

  const base = { state: object.state, properties: object.properties };
  const sendDraft = draft !== '' && draft !== imported.trim();
  const selected: Send = { name, request: sendDraft ? { ...base, guard } : base };
  // The server names the from-state of a transition by its short name, as it does for the object's state.
  const leaving = transitions.filter((t) => t.from === object.state && t.name !== name);
  return { header, sends: [selected, ...leaving.map((t): Send => ({ name: t.name, request: base }))] };
}

@Component({
  selector: 'sq-rule-try-it',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqField, SqNotice, SqProblemBanner],
  template: `
    <p class="sq-hint">The server answers for imported transitions.</p>
    @if (hint()) {
      <sq-notice kind="info">This transition is not on the server yet. Import it to try it and to see its runs.</sq-notice>
    } @else {
      <sq-field label="Object to try">
        <select class="sq-input" #box (change)="selectedId.set(box.value)">
          <option value="" [selected]="selectedId() === ''">Pick a {{ typeName() }}…</option>
          @if (fromObjects().length) {
            <optgroup [label]="fromLabel()">
              @for (o of fromObjects(); track o.id) {
                <option [value]="o.id" [selected]="o.id === selectedId()">{{ o.id }}</option>
              }
            </optgroup>
          }
          @if (otherObjects().length) {
            <optgroup label="Other state">
              @for (o of otherObjects(); track o.id) {
                <option [value]="o.id" [selected]="o.id === selectedId()">{{ o.id }}</option>
              }
            </optgroup>
          }
        </select>
      </sq-field>
      @if (truncated()) {
        <p class="sq-hint">Showing the first 50 objects.</p>
      }
      @if (browseError(); as problem) {
        <sq-problem-banner [problems]="problem" />
      }
      @if (verdictError(); as problem) {
        <sq-problem-banner [problems]="problem" />
      }
      @if (shown(); as view) {
        <dl class="facts">
          <dt>State</dt>
          <dd>{{ view.header.stateLabel }}</dd>
          @for (fact of view.header.facts; track fact.label) {
            <dt>{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          }
        </dl>
        @if (view.header.tooLong) {
          <sq-notice kind="attention">The condition is longer than 2000 characters, so it is not tried here.</sq-notice>
        } @else {
          @if (view.rows.length) {
            <ul class="verdicts">
              @for (row of view.rows; track row.name) {
                <li [class.mine]="row.mine" [class.ok]="row.allowed">
                  <div class="head">
                    <span class="mark" aria-hidden="true">{{ row.allowed ? '✓' : '✗' }}</span>
                    <b>{{ row.label }}</b>
                    <span [class.allowed]="row.allowed">{{ row.verdict }}</span>
                  </div>
                  @if (row.guardError; as message) {
                    <span class="error">{{ message }}</span>
                  }
                  @if (row.sideEffects.length) {
                    <span class="sq-label">Side effects</span>
                    <ul class="effects">
                      @for (line of row.sideEffects; track $index) {
                        <li>{{ line }}</li>
                      }
                    </ul>
                  }
                </li>
              }
            </ul>
            @if (view.header.draftNote) {
              <p class="sq-hint">Your unsaved condition is empty, so this verdict uses the imported condition.</p>
            }
          } @else {
            <p class="sq-hint">Asking the server…</p>
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
      min-width: 0;
      font-size: var(--sq-text-sm);
      color: var(--sq-ink-700);
    }

    p {
      margin: 0;
    }

    select {
      max-width: 100%;
    }

    .facts {
      display: grid;
      grid-template-columns: minmax(0, auto) minmax(0, 1fr);
      gap: 4px 12px;
      margin: 0;
    }

    .facts dt {
      color: var(--sq-ink-500);
    }

    .facts dd {
      margin: 0;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .verdicts,
    .effects {
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .verdicts li {
      display: grid;
      gap: 4px;
      min-width: 0;
      padding: 8px 12px;
      border: 1px solid var(--sq-line);
      border-radius: var(--sq-radius-md);
      overflow-wrap: anywhere;
    }

    .verdicts li.mine {
      background: var(--sq-brand-50);
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 8px;
    }

    .mark,
    .verdicts b {
      color: var(--sq-danger);
    }

    .verdicts li.ok .mark,
    .verdicts li.ok b {
      color: var(--sq-success);
    }

    .allowed {
      font-weight: 600;
      color: var(--sq-ink-900);
    }

    .error {
      color: var(--sq-danger);
    }

    .effects {
      gap: 2px;
    }
  `,
})
export class SqRuleTryIt {
  readonly rule = input.required<Rule>();
  readonly typeName = input.required<string>();
  readonly descriptor = input<TypeDetailResponse | null>(null);

  private readonly objectsClient = inject(ObjectsClient);
  private readonly types = inject(TypesClient);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly imported = computed(() => isImported(this.rule(), this.descriptor()));
  private readonly fromState = computed(
    () => this.descriptor()?.stateMachine?.states.find((s) => s.iri === this.rule().fromIri) ?? null,
  );
  private readonly fromShortName = computed(() => this.fromState()?.name ?? null);
  protected readonly fromLabel = computed(() => {
    const state = this.fromState();
    return state ? state.label || state.name : localName(this.rule().fromIri);
  });
  /** Only the browse runs for an imported transition: nothing is listed or sent for one that is not. */
  private readonly browseType = computed(() => (this.imported() ? this.typeName() : null));

  protected readonly objects = signal<readonly BusinessObjectResponse[]>([]);
  protected readonly totalObjects = signal(0);
  protected readonly selectedId = signal('');
  protected readonly browseError = signal<ApiError | null>(null);
  protected readonly verdictError = signal<ApiError | null>(null);
  /** Set when the server has no such transition: the import hint replaces the pane. */
  protected readonly missing = signal(false);
  protected readonly shown = signal<Shown | null>(null);

  protected readonly hint = computed(() => !this.imported() || this.missing());
  protected readonly truncated = computed(() => this.totalObjects() > this.objects().length);
  protected readonly fromObjects = computed(() => {
    const short = this.fromShortName();
    return this.objects().filter((o) => short !== null && o.state === short);
  });
  protected readonly otherObjects = computed(() => {
    const short = this.fromShortName();
    return this.objects().filter((o) => short === null || o.state !== short);
  });
  private readonly picked = computed(() => this.objects().find((o) => o.id === this.selectedId()) ?? null);

  private latestBrowse = 0;
  private latestVerdicts = 0;

  constructor() {
    effect(() => {
      this.loadObjects(this.browseType());
    });
    effect(() => {
      this.askVerdicts(this.picked(), this.rule(), this.descriptor(), this.typeName());
    });
  }

  private loadObjects(type: string | null): void {
    const request = ++this.latestBrowse;
    this.objects.set([]);
    this.totalObjects.set(0);
    this.selectedId.set('');
    this.browseError.set(null);
    if (type === null) {
      return;
    }
    this.objectsClient
      .browse(type, { page: 0, size: PAGE_SIZE, sort: [], facets: [], filters: [] })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          if (request === this.latestBrowse) {
            this.objects.set(page.items);
            this.totalObjects.set(page.totalItems);
          }
        },
        error: (problem: ApiError) => {
          if (request === this.latestBrowse) {
            this.browseError.set(problem);
          }
        },
      });
  }

  /** Sends the verdicts for the picked object. A later call makes an earlier answer stale, so it is ignored. */
  private askVerdicts(
    object: BusinessObjectResponse | null,
    rule: Rule,
    descriptor: TypeDetailResponse | null,
    type: string,
  ): void {
    const request = ++this.latestVerdicts;
    this.verdictError.set(null);
    this.missing.set(false);
    if (object === null || descriptor === null || !isImported(rule, descriptor)) {
      this.shown.set(null);
      return;
    }
    const plan = planFor(rule, descriptor, object);
    this.shown.set({ header: plan.header, rows: [] });
    if (plan.sends.length === 0) {
      return;
    }
    forkJoin(plan.sends.map((send) => this.types.dryRun(type, send.name, send.request)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (responses) => {
          if (request === this.latestVerdicts) {
            // The selected transition is the first send, so its row is the first response.
            const rows = responses.map((response, index) => rowFor(response, index === 0));
            this.shown.set({ header: plan.header, rows });
          }
        },
        error: (problem: ApiError) => {
          if (request !== this.latestVerdicts) {
            return;
          }
          this.shown.set(null);
          if (problem.status === 404 && problem.slug === 'transition-not-found') {
            this.missing.set(true);
          } else {
            this.verdictError.set(problem);
          }
        },
      });
  }
}
