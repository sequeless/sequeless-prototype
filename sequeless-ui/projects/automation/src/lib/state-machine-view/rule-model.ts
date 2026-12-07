import type { Term } from '@rdfjs/types';
import type { ActionKind, TransitionSummaryResponse, TriggerKind } from '@sequeless/core-api';
import { RDFS, SQ } from '@sequeless/rdf';
import type { QuadDelta, RdfStore, StateMachineView, StateView, TransitionView, TriggerView } from '@sequeless/rdf';

import { readActions } from './rule-actions';
import { compactDuration } from './transition-format';

/** The rdf class local name of each Side effect kind. CREATE_OBJECT is read, never offered as a new kind. */
export const ACTION_CLASS: Readonly<Record<ActionKind, string>> = {
  SET_PROPERTY: 'SetProperty',
  CREATE_OBJECT: 'CreateObject',
  WEBHOOK: 'Webhook',
  LOG: 'Log',
};

/** The fixed phrase for each trigger kind, shown in the table and the sentences. */
export const TRIGGER_PHRASES: Readonly<Record<TriggerKind, string>> = {
  USER_ACTION: 'someone presses the button',
  ON_CHANGE: 'the object or a linked object changes',
  TIMER: 'time has passed in this state',
  EXTERNAL_SIGNAL: 'another system sends a signal',
};

/** One line of a Side effect: a field name and its value, both already in words. */
export interface ActionField {
  readonly name: string;
  readonly label: string;
  readonly value: string;
}

/** One Side effect (an `sq:action` cell) of a rule. */
export interface ActionView {
  /** The blank node of the action, for targeted edits. */
  readonly node: Term;
  /** The API kind, e.g. `SET_PROPERTY`. A class with no known kind keeps its local name. */
  readonly kind: string;
  /** The kind in words, from the vocabulary when it is loaded, else humanised. */
  readonly label: string;
  /** One line, e.g. `POST https://…`, `“message”`, `status = done`, or `a new Task`. */
  readonly summary: string;
  readonly fields: readonly ActionField[];
  /** False for CREATE_OBJECT: its assignments are shown but not edited here (decision 34). */
  readonly editable: boolean;
}

/** A transition of the type's state machine, read from the working store, with its display words. */
export interface Rule extends TransitionView {
  /** Own `sq:label`, then `rdfs:label`, then the imported label, then `humanise(name)`. */
  readonly label: string;
  readonly fromLabel: string;
  readonly toLabel: string;
  readonly actions: readonly ActionView[];
}

export type RuleChange = 'same' | 'changed' | 'new';

/** A value for one parameter of a Side effect. `property` values are resolved to an IRI before they are written. */
export interface ActionValue {
  /** The parameter's IRI from the vocabulary; it becomes the predicate. */
  readonly predicate: string;
  readonly kind: 'property' | 'literal';
  readonly value: string;
}

/** The result of an edit planned against the store: the quads to apply, or the message to show inline. */
export type Outcome = { readonly delta: QuadDelta } | { readonly error: string };

export interface RuleReadOptions {
  /** The display label of a type or property IRI. */
  readonly labelOf: (iri: string) => string;
  /** The label of an action kind (API kind), from the vocabulary. */
  readonly kindLabel: (kind: string) => string;
  /** Labels from the imported descriptor, keyed by transition name (A-TLABEL). */
  readonly importedLabels?: ReadonlyMap<string, string>;
}

/** The text after the last `#` when there is one, else after the last `/` (the server's shortName rule). */
export function localName(iri: string): string {
  const hash = iri.lastIndexOf('#');
  return iri.slice((hash >= 0 ? hash : iri.lastIndexOf('/')) + 1);
}

/**
 * The display name of a rule, written the way the server writes it (A-TLABEL): runs of `_`, `-` and white space
 * become one space; a space goes between a lower-case letter or digit and an upper-case one, and between two
 * upper-case letters when a lower-case one follows; the first letter of each word is upper-cased.
 */
export function humanise(name: string): string {
  return name
    .replace(/[_\-\s]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .trim()
    .replace(/(^|\s)(\S)/g, (_, sep: string, c: string) => sep + c.toUpperCase());
}

export function triggerPhrase(trigger: TriggerView): string {
  return trigger.kind === 'TIMER'
    ? `${TRIGGER_PHRASES.TIMER} (${compactDuration(trigger.after)})`
    : TRIGGER_PHRASES[trigger.kind];
}

/** The states in their display order; a state without an order goes last. */
export function orderedStates(machine: StateMachineView): readonly StateView[] {
  const last = Number.MAX_SAFE_INTEGER;
  return [...machine.states].sort((a, b) => (a.order ?? last) - (b.order ?? last));
}

/** Every transition of the machine with its display label, state labels and Side effects. */
export function readRules(store: RdfStore, machine: StateMachineView, options: RuleReadOptions): readonly Rule[] {
  const stateLabel = (iri: string): string => machine.states.find((s) => s.iri === iri)?.label || localName(iri);
  return machine.transitions.map((t, index) => ({
    ...t,
    label: transitionLabel(store, t, index, options.importedLabels),
    fromLabel: stateLabel(t.fromIri),
    toLabel: stateLabel(t.toIri),
    actions: readActions(store, t.node, options),
  }));
}

function transitionLabel(
  store: RdfStore,
  t: TransitionView,
  index: number,
  imported: ReadonlyMap<string, string> | undefined,
): string {
  const written = (predicate: string): string | null => {
    const text = store
      .match(t.node, null, null)
      .find((q) => q.predicate.value === predicate)
      ?.object.value.trim();
    return text ? text : null;
  };
  const importedLabel = t.name ? (imported?.get(t.name)?.trim() || null) : null;
  return (
    written(SQ.label) ??
    written(RDFS.label) ??
    importedLabel ??
    humanise(t.name ?? `Transition ${index + 1}`)
  );
}

/**
 * Compares a rule with the transition the server reports for the same name. A descriptor field that is missing
 * (undefined) is skipped; `new` means the descriptor has no transition of that name. The timer, the signal name and
 * the watch list are compared with the matching trigger kind only (null or empty for the others). The server writes
 * watch as short names, so the rule's watch IRIs are reduced to local names first; the list compares as a set.
 */
export function ruleChange(rule: Rule, imported: TransitionSummaryResponse | undefined): RuleChange {
  if (!imported) {
    return 'new';
  }
  const { trigger } = rule;
  const same =
    rule.fromIri === imported.from &&
    rule.toIri === imported.to &&
    trigger.kind === imported.trigger &&
    (imported.after === undefined || (trigger.kind === 'TIMER' ? trigger.after : null) === imported.after) &&
    (imported.signalName === undefined ||
      (trigger.kind === 'EXTERNAL_SIGNAL' ? trigger.signalName : null) === imported.signalName) &&
    (imported.watch === undefined ||
      sameSet(trigger.kind === 'ON_CHANGE' ? trigger.watchIris.map(localName) : [], imported.watch)) &&
    (imported.guard === undefined || (rule.guard ?? null) === imported.guard) &&
    (imported.guardMessage === undefined || (rule.guardMessage ?? null) === imported.guardMessage) &&
    (imported.label === undefined || rule.label === imported.label) &&
    (imported.actions === undefined ||
      (rule.actions.length === imported.actions.length &&
        rule.actions.every((a, i) => a.kind === imported.actions?.[i].kind)));
  return same ? 'same' : 'changed';
}

/** Whether two lists hold the same IRIs, in any order. */
function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((iri) => right.has(iri));
}
