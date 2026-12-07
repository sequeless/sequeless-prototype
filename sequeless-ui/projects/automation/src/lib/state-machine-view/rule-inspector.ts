/**
 * Contract (state-machine-view/rule-inspector.ts): `SqRuleInspector` edits one transition. Every change is emitted as one
 * RuleEdit and the host applies it; the inspector holds no copy of the rule except the guard, its message and the timer
 * while they are being typed (the timer is saved on focus out). Tabs: Trigger, Condition, Actions, then the extra tabs of the seam. The add form is built from the
 * vocabulary; without one it is replaced by a notice. CREATE_OBJECT Side effects are listed, never offered.
 */
import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import type { Type } from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  ActionKind,
  TriggerKind,
  TypeDetailResponse,
  VocabularyKindResponse,
  VocabularyParameterResponse,
  VocabularyResponse,
} from '@sequeless/core-api';
import type { PropertyView, StateView } from '@sequeless/rdf';
import { SqDurationField, SqField, SqNotice } from '@sequeless/ui-kit';

import { OFFERED_ACTION_KINDS } from './rule-actions';
import type { GuardCheckContract, InspectorTab } from './extension-slots';
import { defaultTrigger, signalCollisions } from './rule-edits';
import type { RuleEdit } from './rule-edits';
import { localName, TRIGGER_PHRASES } from './rule-model';
import type { ActionValue, Rule } from './rule-model';

const TRIGGER_KINDS: readonly TriggerKind[] = ['USER_ACTION', 'ON_CHANGE', 'TIMER', 'EXTERNAL_SIGNAL'];

/** The parameter value types the add form draws. Any other type is left out; a kind that needs one is not offered. */
const FORM_VALUE_TYPES: ReadonlySet<string> = new Set(['property', 'choice', 'text', 'value', 'expression', 'template']);

let instances = 0;

/** The non-empty parts joined by one space. */
function words(...parts: readonly (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

interface KindChoice {
  readonly kind: TriggerKind;
  readonly label: string;
  readonly description: string;
}

@Component({
  selector: 'sq-rule-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, RouterLink, SqDurationField, SqField, SqNotice],
  template: `
    @if (editError(); as message) {
      <sq-notice kind="error">{{ message }}</sq-notice>
    }
    <h3 class="sq-h2 title">{{ rule().label }}</h3>
    <div class="basics" [class.off]="tab() !== 'trigger'">
      <sq-field label="Name" hint="Used in the API. The label is what people see." [error]="nameError()">
        <input class="name" #nameBox [value]="rule().name ?? ''" (change)="send({ type: 'rename', name: nameBox.value })" />
      </sq-field>
      <sq-field label="Label" hint="Empty falls back to the imported label, or to the name in words.">
        <input #labelBox [value]="rule().label" (change)="send({ type: 'label', label: labelBox.value })" />
      </sq-field>
      <div class="route">
        <sq-field label="From">
          <select #fromBox (change)="send({ type: 'from', stateIri: fromBox.value })">
            @for (s of states(); track s.iri) {
              <option [value]="s.iri" [selected]="s.iri === rule().fromIri">{{ s.label || localName(s.iri) }}</option>
            }
          </select>
        </sq-field>
        <span class="arrow" aria-hidden="true">→</span>
        <sq-field label="To">
          <select #toBox (change)="send({ type: 'to', stateIri: toBox.value })">
            @for (s of states(); track s.iri) {
              <option [value]="s.iri" [selected]="s.iri === rule().toIri">{{ s.label || localName(s.iri) }}</option>
            }
          </select>
        </sq-field>
      </div>
    </div>

    <div class="sq-tabs" role="tablist" aria-label="Transition settings">
      @for (t of tabs(); track t.id) {
        <button
          type="button"
          role="tab"
          [id]="uid + '-tab-' + t.id"
          [class.on]="tab() === t.id"
          [attr.aria-selected]="tab() === t.id"
          [attr.tabindex]="tab() === t.id ? 0 : -1"
          [attr.aria-controls]="uid + '-panel'"
          (click)="tab.set(t.id)"
          (keydown)="moveTab($event, $index)"
        >{{ t.label }}</button>
      }
    </div>

    <div class="pane" role="tabpanel" [id]="uid + '-panel'" [attr.aria-labelledby]="uid + '-tab-' + tab()">
      @switch (tab()) {
        @case ('trigger') {
          @let trigger = rule().trigger;
          <fieldset class="kinds">
            <legend class="sq-label">Runs when</legend>
            @for (k of kinds(); track k.kind) {
              <label class="sq-check boxed" [class.on]="k.kind === trigger.kind">
                <input
                  type="radio"
                  [attr.name]="uid + '-kind'"
                  [checked]="k.kind === trigger.kind"
                  (change)="chooseKind(k.kind)"
                />
                <span><b>{{ k.label }}</b> {{ k.description }}</span>
              </label>
            }
          </fieldset>

          @if (trigger.kind === 'TIMER') {
            <sq-field
              class="timer"
              [group]="true"
              [label]="afterLabel()"
              [hint]="afterHint()"
              (focusout)="commitTimer($event)"
            >
              <sq-duration-field [value]="trigger.after" (valueChange)="timerDraft.set($event)" />
            </sq-field>
          }

          @if (trigger.kind === 'ON_CHANGE') {
            <sq-field [group]="true" [label]="watchLabel()" [hint]="watchHint()">
              @for (p of watchable(); track p.iri) {
                <label class="sq-check">
                  <input
                    #box
                    type="checkbox"
                    [checked]="trigger.watchIris.includes(p.iri)"
                    (change)="toggleWatch(p.iri, box.checked)"
                  />
                  <span>Any {{ localName(p.domainIri) }} linked by “{{ p.label ?? localName(p.iri) }}”</span>
                </label>
              } @empty {
                <small>No relationship on another type points at this type.</small>
              }
            </sq-field>
          }

          @if (trigger.kind === 'EXTERNAL_SIGNAL') {
            <sq-field [label]="signalLabel()" [hint]="signalHint()">
              <input #signalBox [value]="trigger.signalName" (change)="setSignal(signalBox.value)" />
            </sq-field>
            @if (collisions().length) {
              <sq-notice kind="attention">The signal name is also used by {{ collisions().join(', ') }}.</sq-notice>
            }
            <pre class="sq-pre">POST /api/objects/{{ typeName() }}/&#123;id&#125;/signals/{{ trigger.signalName }}</pre>
          }
        }

        @case ('condition') {
          <sq-field label="Allowed only if" note="(JEXL)">
            <textarea
              #guardBox
              rows="3"
              placeholder="Leave empty to always allow"
              [value]="expression()"
              (input)="expression.set(guardBox.value)"
              (change)="saveGuard()"
            ></textarea>
          </sq-field>
          @if (guardCheck(); as check) {
            <ng-container [ngComponentOutlet]="check" [ngComponentOutletInputs]="guardInputs()" />
          } @else {
            <p class="sq-hint">Checked by the server when the transition runs.</p>
          }
          <sq-field label="Message when it is not allowed">
            <input #messageBox [value]="message()" (input)="message.set(messageBox.value)" (change)="saveGuard()" />
          </sq-field>
          <h4 class="sq-label">Values you can read</h4>
          <ul class="props">
            @for (p of readable(); track p.iri) {
              <li>
                <button type="button" (click)="append(p, guardBox)">
                  <span>{{ p.label ?? localName(p.iri) }}</span>
                  <code class="sq-code">self.{{ localName(p.iri) }}</code>
                  <small>
                    {{ p.kind === 'attribute' ? p.datatype.toLowerCase() : 'link' }}
                    @if (p.derivation !== null) {
                      · computed on read, may be stale in a guard
                    }
                  </small>
                </button>
              </li>
            } @empty {
              <li class="none">No values yet.</li>
            }
          </ul>
        }

        @case ('actions') {
          <ol class="actions">
            @for (a of rule().actions; track $index) {
              <li>
                <b>{{ a.label }}</b>
                <button type="button" class="sq-btn quiet danger" (click)="send({ type: 'removeAction', index: $index })">Remove</button>
                <dl>
                  @for (f of a.fields; track $index) {
                    <dt>{{ f.label }}</dt>
                    <dd>{{ f.value }}</dd>
                  }
                </dl>
                @if (!a.editable) {
                  <a class="turtle" [routerLink]="['/ontology/raw']" [queryParams]="{ view: 'code' }">Edit as Turtle</a>
                }
              </li>
            } @empty {
              <li class="none">No actions. The object only changes state.</li>
            }
          </ol>
          <p class="sq-hint">Actions run in order after the state change commits. A new object's assignments are edited in Turtle.</p>

          @if (vocabulary()) {
            @if (offered().length) {
              <form class="add" #addForm (submit)="$event.preventDefault(); addAction(addForm)">
                <sq-field label="Kind of action">
                  <select #kindBox (change)="pickKind(kindBox.value)">
                    @for (k of offered(); track k.kind) {
                      <option [value]="k.kind" [selected]="k.kind === chosenKind()?.kind">{{ k.label }}</option>
                    }
                  </select>
                </sq-field>
                <datalist [id]="listId">
                  @for (p of readable(); track p.iri) {
                    <option [value]="localName(p.iri)">{{ p.label ?? '' }}</option>
                  }
                </datalist>
                @for (p of formParameters(); track p.name) {
                  @switch (p.valueType) {
                    @case ('property') {
                      <sq-field [label]="p.label" [hint]="p.description" [required]="p.required">
                        <input [name]="p.name" [attr.list]="listId" autocomplete="off" />
                      </sq-field>
                    }
                    @case ('choice') {
                      <sq-field [label]="p.label" [hint]="p.description" [required]="p.required">
                        <select [name]="p.name">
                          @if (!p.required) {
                            <option value="">(none)</option>
                          }
                          @for (c of p.choices ?? []; track c.value) {
                            <option [value]="c.value">{{ c.label }}</option>
                          }
                        </select>
                      </sq-field>
                    }
                    @default {
                      <sq-field [label]="p.label" [hint]="p.description" [required]="p.required">
                        <input [name]="p.name" />
                      </sq-field>
                    }
                  }
                }
                @if (addError(); as message) {
                  <p class="err" role="alert">{{ message }}</p>
                }
                <button type="submit" class="sq-btn primary">Add action</button>
              </form>
            } @else {
              <p class="sq-hint">No action kind can be added here.</p>
            }
          } @else {
            <sq-notice kind="attention">Actions cannot be added right now: the list of action kinds did not load.</sq-notice>
          }
        }

        @default {
          @if (extraTab(); as extra) {
            <ng-container [ngComponentOutlet]="extra.component" [ngComponentOutletInputs]="extraInputs()" />
          }
        }
      }
    </div>

    <button type="button" class="sq-btn danger del" (click)="send({ type: 'removeTransition' })">Delete this transition</button>
  `,
  styles: `
    :host { display: grid; gap: 12px; font-size: var(--sq-text-sm); }
    .title { margin: 0; }
    .name { font-family: var(--sq-font-mono); }
    .basics { display: grid; gap: 12px; }
    .route { display: flex; align-items: flex-end; gap: 8px; }
    .route sq-field { flex: 1 1 0; min-width: 0; }
    .arrow { padding-bottom: 10px; color: var(--sq-ink-500); }
    .pane { display: grid; gap: 12px; }
    .pane p { margin: 0; }
    .kinds { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; min-width: 0; }
    .kinds legend { padding: 0; }
    .props { list-style: none; margin: 0; padding: 0; max-height: 240px; overflow: auto; display: grid; gap: 4px; }
    .props button { display: grid; grid-template-columns: 1fr auto; gap: 0 8px; width: 100%; padding: 8px; border: 0; border-radius: var(--sq-radius-sm); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .props button:hover, .props button:focus-visible { background: var(--sq-brand-50); }
    .props small { grid-column: 1 / -1; color: var(--sq-ink-500); font-size: var(--sq-text-xs); }
    .props .none { padding: 8px; color: var(--sq-ink-500); }
    .actions { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; counter-reset: step; }
    .actions li { counter-increment: step; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 8px; padding: 8px 8px 12px 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); }
    .actions li b::before { content: counter(step) '. '; color: var(--sq-ink-500); }
    .actions li.none { display: block; color: var(--sq-ink-500); }
    .actions dl { grid-column: 1 / -1; display: grid; grid-template-columns: 96px 1fr; gap: 4px 12px; margin: 0; }
    .actions dt { color: var(--sq-ink-500); }
    .actions dd { margin: 0; overflow-wrap: anywhere; }
    .turtle { grid-column: 1 / -1; justify-self: start; }
    .add { display: grid; gap: 12px; padding: 12px; border-radius: var(--sq-radius-md); background: var(--sq-paper-100); }
    .add .sq-btn, .del { justify-self: start; }
    .err { margin: 0; color: var(--sq-danger); }
    @media (max-width: 900px) {
      .title { display: none; }
      .basics.off { display: none; }
    }
  `,
})
export class SqRuleInspector {
  readonly rule = input.required<Rule>();
  readonly typeName = input.required<string>();
  readonly states = input.required<readonly StateView[]>();
  readonly descriptor = input<TypeDetailResponse | null>(null);
  /** Null while the vocabulary is loading or failed: the add form is then replaced by a notice. */
  readonly vocabulary = input<VocabularyResponse | null>(null);
  /** The type's own and inherited properties: the guard's values and the property list of the add form. */
  readonly readable = input<readonly PropertyView[]>([]);
  /** Relationships on other types that point at this type: the ON_CHANGE checkboxes. */
  readonly watchable = input<readonly PropertyView[]>([]);
  /** Every rule of the machine: for the signal collision warning. */
  readonly rules = input<readonly Rule[]>([]);
  /** The message of a refused edit, shown at the top as an alert. */
  readonly editError = input<string | null>(null);
  readonly extraTabs = input<readonly InspectorTab[]>([]);
  readonly guardCheck = input<Type<GuardCheckContract> | null>(null);
  readonly edit = output<RuleEdit>();

  protected readonly localName = localName;
  protected readonly uid = `sq-rule-inspector-${++instances}`;
  protected readonly listId = `${this.uid}-properties`;

  protected readonly tab = signal('trigger');
  /** The Side effect kind picked in the add form; null picks the first one offered. */
  private readonly picked = signal<ActionKind | null>(null);
  protected readonly addError = signal<string | null>(null);
  /** The kind of the last edit this inspector sent: a refused rename also shows under the Name field. */
  private readonly lastEdit = signal<RuleEdit['type'] | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The guard as typed. It follows the saved guard whenever the rule changes. */
  protected readonly expression = linkedSignal(() => this.rule().guard ?? '');
  protected readonly message = linkedSignal(() => this.rule().guardMessage ?? '');
  /** The saved timer duration, as a string. */
  private readonly savedAfter = computed(() => {
    const trigger = this.rule().trigger;
    return trigger.kind === 'TIMER' ? trigger.after : '';
  });
  /**
   * Identifies the draft's owner: the rule's name and its saved duration. A new rule object with the same key keeps a
   * half-typed draft; a different rule (or a changed duration) starts again from the saved value.
   */
  private readonly draftKey = computed(() => `${this.rule().name ?? ''}\u0000${this.savedAfter()}`);
  /** The timer as typed. It is saved on focus out, not on each keystroke. */
  protected readonly timerDraft = linkedSignal({
    source: this.draftKey,
    computation: () => this.savedAfter(),
  });
  protected readonly nameError = computed(() => (this.lastEdit() === 'rename' ? (this.editError() ?? '') : ''));

  protected readonly tabs = computed(() => [
    { id: 'trigger', label: 'Trigger' },
    { id: 'condition', label: 'Condition' },
    { id: 'actions', label: 'Actions' },
    ...this.extraTabs().map((t) => ({ id: t.id, label: t.label })),
  ]);
  protected readonly extraTab = computed(() => this.extraTabs().find((t) => t.id === this.tab()) ?? null);
  protected readonly extraInputs = computed(() => ({
    rule: this.rule(),
    typeName: this.typeName(),
    descriptor: this.descriptor(),
  }));
  protected readonly guardInputs = computed(() => ({ expression: this.expression(), typeName: this.typeName() }));

  protected readonly collisions = computed<string[]>(() => {
    const trigger = this.rule().trigger;
    return trigger.kind === 'EXTERNAL_SIGNAL'
      ? signalCollisions(trigger.signalName, this.rules(), this.rule().name)
      : [];
  });

  /**
   * The four kinds, always, in fixed order. The label and help come from the vocabulary entry of the same kind; without
   * one, the fixed phrase shows with no help.
   */
  protected readonly kinds = computed<readonly KindChoice[]>(() => {
    const loaded = this.vocabulary()?.triggerKinds ?? [];
    return TRIGGER_KINDS.map((kind) => {
      const entry = loaded.find((k) => k.kind === kind);
      return entry
        ? { kind, label: entry.label, description: entry.description }
        : { kind, label: TRIGGER_PHRASES[kind], description: '' };
    });
  });

  protected readonly watchLabel = computed(() => this.parameter('ON_CHANGE', 'watch')?.label ?? 'Watch');
  protected readonly watchHint = computed(() =>
    words(this.parameter('ON_CHANGE', 'watch')?.description, 'Empty means the object itself.'),
  );
  protected readonly afterLabel = computed(() => this.parameter('TIMER', 'after')?.label ?? 'After');
  protected readonly afterHint = computed(() => this.parameter('TIMER', 'after')?.description ?? '');
  protected readonly signalLabel = computed(
    () => this.parameter('EXTERNAL_SIGNAL', 'signalName')?.label ?? 'Signal name',
  );
  protected readonly signalHint = computed(() => this.parameter('EXTERNAL_SIGNAL', 'signalName')?.description ?? '');

  /** Editable kinds the add form offers: in the list of offered kinds, with every required parameter drawable. */
  protected readonly offered = computed<readonly VocabularyKindResponse<ActionKind>[]>(() =>
    (this.vocabulary()?.actionKinds ?? []).filter(
      (k) =>
        OFFERED_ACTION_KINDS.includes(k.kind) &&
        k.parameters.every((p) => !p.required || FORM_VALUE_TYPES.has(p.valueType)),
    ),
  );
  protected readonly chosenKind = computed(() => {
    const list = this.offered();
    return list.find((k) => k.kind === this.picked()) ?? list[0] ?? null;
  });
  protected readonly formParameters = computed(() =>
    (this.chosenKind()?.parameters ?? []).filter((p) => FORM_VALUE_TYPES.has(p.valueType)),
  );

  protected send(change: RuleEdit): void {
    this.lastEdit.set(change.type);
    this.edit.emit(change);
  }

  /** Arrow keys wrap, Home and End go to the ends. The tab moved to is selected and focused. */
  protected moveTab(event: KeyboardEvent, index: number): void {
    const last = this.tabs().length - 1;
    let to: number;
    switch (event.key) {
      case 'ArrowLeft':
        to = index === 0 ? last : index - 1;
        break;
      case 'ArrowRight':
        to = index === last ? 0 : index + 1;
        break;
      case 'Home':
        to = 0;
        break;
      case 'End':
        to = last;
        break;
      default:
        return;
    }
    const id = this.tabs().at(to)?.id;
    if (id === undefined) {
      return;
    }
    event.preventDefault();
    this.tab.set(id);
    this.host.querySelectorAll<HTMLElement>('[role="tab"]').item(to)?.focus();
  }

  protected chooseKind(kind: TriggerKind): void {
    if (kind !== this.rule().trigger.kind) {
      this.send({ type: 'trigger', trigger: defaultTrigger(kind, this.rule().name) });
    }
  }

  /**
   * Saves the typed timer when focus leaves the field. Moving between its boxes is not a save, and an unchanged value is
   * not sent. A zero or invalid duration is refused by the host, which reports it as the edit error.
   */
  protected commitTimer(event: Event): void {
    const wrapper = event.currentTarget;
    const next = event instanceof FocusEvent ? event.relatedTarget : null;
    if (wrapper instanceof Node && next instanceof Node && wrapper.contains(next)) {
      return;
    }
    const trigger = this.rule().trigger;
    if (trigger.kind === 'TIMER' && this.timerDraft() !== trigger.after) {
      this.send({ type: 'trigger', trigger: { kind: 'TIMER', after: this.timerDraft() } });
    }
  }

  protected setSignal(signalName: string): void {
    this.send({ type: 'trigger', trigger: { kind: 'EXTERNAL_SIGNAL', signalName } });
  }

  protected toggleWatch(iri: string, watched: boolean): void {
    const trigger = this.rule().trigger;
    const current = trigger.kind === 'ON_CHANGE' ? trigger.watchIris : [];
    const others = current.filter((other) => other !== iri);
    this.send({ type: 'trigger', trigger: { kind: 'ON_CHANGE', watchIris: watched ? [...others, iri] : others } });
  }

  /** Saves the guard and its message when either differs from the rule. A blank guard saves as no guard. */
  protected saveGuard(): void {
    const rule = this.rule();
    const guard = this.expression().trim();
    const message = this.message().trim();
    if (guard !== (rule.guard ?? '') || message !== (rule.guardMessage ?? '')) {
      this.send({ type: 'guard', guard, message });
    }
  }

  /**
   * Appends `self.<name>` to the guard and saves it at once: text added by a click is not a change event, so waiting
   * for one would lose it.
   */
  protected append(property: PropertyView, box: HTMLTextAreaElement): void {
    this.expression.update((text) => `${text}self.${localName(property.iri)}`);
    this.saveGuard();
    box.focus();
  }

  protected pickKind(value: string): void {
    this.picked.set(this.offered().find((k) => k.kind === value)?.kind ?? null);
    this.addError.set(null);
  }

  protected addAction(form: HTMLFormElement): void {
    const kind = this.chosenKind();
    if (!kind) {
      return;
    }
    const data = new FormData(form);
    const values: ActionValue[] = [];
    for (const p of this.formParameters()) {
      const value = String(data.get(p.name) ?? '').trim();
      if (!value) {
        if (p.required) {
          this.addError.set(`Enter a value for ${p.label}.`);
          return;
        }
        continue;
      }
      values.push({ predicate: p.iri, kind: p.valueType === 'property' ? 'property' : 'literal', value });
    }
    this.addError.set(null);
    this.send({ type: 'addAction', kind: kind.kind, values });
  }

  private parameter(kind: TriggerKind, name: string): VocabularyParameterResponse | undefined {
    return this.vocabulary()
      ?.triggerKinds.find((k) => k.kind === kind)
      ?.parameters.find((p) => p.name === name);
  }
}
