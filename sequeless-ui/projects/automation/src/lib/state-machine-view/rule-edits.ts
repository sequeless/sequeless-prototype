import type { Quad, Term } from '@rdfjs/types';
import type { ActionKind, TriggerKind } from '@sequeless/core-api';
import {
  RDF,
  SQ,
  readClasses,
  readProperties,
  setGuard,
  setTransitionTrigger,
} from '@sequeless/rdf';
import type {
  PropertyView,
  QuadDelta,
  RdfStore,
  StateMachineView,
  TriggerView,
} from '@sequeless/rdf';
import { parseIsoDuration } from '@sequeless/ui-kit';
import { DataFactory } from 'n3';
import type { Quad_Object, Quad_Subject } from 'n3';

import { addActionDelta, removeActionDelta } from './rule-actions';
import type { ActionValue, Outcome, Rule } from './rule-model';

const { namedNode, literal, quad, blankNode } = DataFactory;

/**
 * One edit of a rule. `addTransition` creates a rule, so it needs no rule;
 * every other edit needs one.
 */
export type RuleEdit =
  | { type: 'rename'; name: string }
  | { type: 'label'; label: string }
  | { type: 'trigger'; trigger: TriggerView }
  | { type: 'guard'; guard: string; message: string }
  | { type: 'from'; stateIri: string }
  | { type: 'to'; stateIri: string }
  | { type: 'addAction'; kind: ActionKind; values: readonly ActionValue[] }
  | { type: 'removeAction'; index: number }
  | { type: 'addTransition' }
  | { type: 'removeTransition' };

/**
 * What an edit may read besides the store: the machine it belongs to, its
 * rules, and how a property name resolves to an IRI.
 */
export interface EditContext {
  machine: StateMachineView;
  rules: readonly Rule[];
  resolveProperty: (name: string) => string | null;
}

/**
 * Plans one edit as the quads to apply. The store is read, never changed; the
 * host applies the delta. Refusals come back as `{ error }` with no delta.
 */
export function planEdit(
  store: RdfStore,
  rule: Rule | null,
  edit: RuleEdit,
  ctx: EditContext,
): Outcome {
  if (edit.type === 'addTransition') {
    return addTransition(ctx);
  }
  if (rule === null) {
    return { error: 'Select a transition first.' };
  }
  switch (edit.type) {
    case 'rename':
      return rename(store, rule, edit.name, ctx.rules);
    case 'label':
      return {
        delta: replaceObjects(store, rule.node, SQ.label, labelObjects(edit.label)),
      };
    case 'trigger':
      return setTrigger(store, rule, edit.trigger);
    case 'guard':
      return {
        delta: setGuard(
          store,
          rule.node,
          edit.guard.trim() || null,
          edit.message.trim() || null,
        ),
      };
    case 'from':
      return {
        delta: replaceObjects(store, rule.node, SQ.from, [namedNode(edit.stateIri)]),
      };
    case 'to':
      return {
        delta: replaceObjects(store, rule.node, SQ.to, [namedNode(edit.stateIri)]),
      };
    case 'addAction':
      return addActionDelta(store, rule.node, edit.kind, edit.values, ctx.resolveProperty);
    case 'removeAction':
      return removeActionDelta(store, rule.node, edit.index);
    case 'removeTransition':
      return { delta: removeTransition(store, ctx.machine.iri, rule.node) };
  }
}

/**
 * The trigger a kind starts with when it is chosen: a timer of a day, and a
 * signal named after the rule.
 */
export function defaultTrigger(kind: TriggerKind, ruleName: string | null): TriggerView {
  switch (kind) {
    case 'USER_ACTION':
      return { kind };
    case 'ON_CHANGE':
      return { kind, watchIris: [] };
    case 'TIMER':
      return { kind, after: 'PT24H' };
    case 'EXTERNAL_SIGNAL':
      return { kind, signalName: ruleName?.trim() || 'signal' };
  }
}

/**
 * True for an ISO-8601 duration that parses and is above zero. A value that
 * does not parse is not positive.
 */
export function isPositiveDuration(iso: string): boolean {
  try {
    const { days, hours, minutes, seconds } = parseIsoDuration(iso);
    return days + hours + minutes + seconds > 0;
  } catch {
    return false;
  }
}

/**
 * The properties a guard can read through `self.`: the type's own and those of
 * its superclasses, followed through `rdfs:subClassOf` as readClasses reports it.
 */
export function readableProperties(store: RdfStore, typeIri: string): PropertyView[] {
  const superClasses = new Map(
    readClasses(store).map((c): [string, string[]] => [c.iri, c.superClassIris]),
  );
  const domains = new Set<string>();
  const walk = (iri: string): void => {
    if (domains.has(iri)) {
      return;
    }
    domains.add(iri);
    for (const parent of superClasses.get(iri) ?? []) {
      walk(parent);
    }
  };
  walk(typeIri);
  return readProperties(store).filter((p) => domains.has(p.domainIri));
}

/**
 * The relationships a change can be watched through: relationships on another type that point at this type
 * (behaviour 18). A self-relationship is not offered.
 */
export function watchableProperties(store: RdfStore, typeIri: string): PropertyView[] {
  return readProperties(store).filter(
    (p) => p.kind === 'relationship' && p.targetTypeIri === typeIri && p.domainIri !== typeIri,
  );
}

/**
 * The names of the other EXTERNAL_SIGNAL rules that use `name`. `self` is the
 * name of the rule being edited and is left out; null leaves nothing out. A
 * blank name collides with nothing.
 */
export function signalCollisions(
  name: string,
  rules: readonly Rule[],
  self: string | null,
): string[] {
  const wanted = name.trim();
  if (!wanted) {
    return [];
  }
  return rules
    .filter(
      (r) =>
        r.trigger.kind === 'EXTERNAL_SIGNAL' &&
        r.trigger.signalName === wanted &&
        !(self !== null && r.name === self),
    )
    .map((r) => r.name ?? r.label);
}

function rename(store: RdfStore, rule: Rule, name: string, rules: readonly Rule[]): Outcome {
  const trimmed = name.trim();
  if (!trimmed) {
    return { error: 'A rule needs a name.' };
  }
  if (rules.some((other) => other.name === trimmed && !other.node.equals(rule.node))) {
    return { error: `Another rule already has the name "${trimmed}".` };
  }
  return { delta: replaceObjects(store, rule.node, SQ.name, [literal(trimmed)]) };
}

function labelObjects(label: string): Term[] {
  const trimmed = label.trim();
  return trimmed ? [literal(trimmed)] : [];
}

function setTrigger(store: RdfStore, rule: Rule, trigger: TriggerView): Outcome {
  switch (trigger.kind) {
    case 'USER_ACTION':
    case 'ON_CHANGE':
      return { delta: setTransitionTrigger(store, rule.node, trigger) };
    case 'TIMER': {
      const after = trigger.after.trim();
      return isPositiveDuration(after)
        ? { delta: setTransitionTrigger(store, rule.node, { kind: 'TIMER', after }) }
        : { error: 'A timer needs a positive duration.' };
    }
    case 'EXTERNAL_SIGNAL': {
      const signalName = trigger.signalName.trim();
      return signalName
        ? { delta: setTransitionTrigger(store, rule.node, { kind: 'EXTERNAL_SIGNAL', signalName }) }
        : { error: 'A signal needs a name.' };
    }
  }
}

/**
 * A new user-action transition from the first state to the second (or to the
 * first, when there is only one), named `rule<N>` with the lowest N that no
 * rule uses yet.
 */
function addTransition(ctx: EditContext): Outcome {
  const { machine, rules } = ctx;
  if (machine.states.length === 0) {
    return { error: 'This type has no states yet.' };
  }
  const from = machine.states[0].iri;
  const to = (machine.states[1] ?? machine.states[0]).iri;
  const taken = new Set(rules.map((r) => r.name));
  let n = 1;
  while (taken.has(`rule${n}`)) {
    n++;
  }
  const node = blankNode();
  return {
    delta: {
      removed: [],
      added: [
        quadOf(namedNode(machine.iri), SQ.transition, node),
        quadOf(node, RDF.type, namedNode(SQ.Transition)),
        quadOf(node, SQ.name, literal(`rule${n}`)),
        quadOf(node, SQ.from, namedNode(from)),
        quadOf(node, SQ.to, namedNode(to)),
        quadOf(node, SQ.trigger, namedNode(SQ.UserAction)),
      ],
    },
  };
}

/** Unlinks the transition from the machine and removes every quad of its closure. */
function removeTransition(store: RdfStore, machineIri: string, node: Term): QuadDelta {
  const link = store.match(namedNode(machineIri), namedNode(SQ.transition), node);
  return { removed: [...link, ...closureOf(store, node)], added: [] };
}

/**
 * The quads of `root` and of every blank node reachable from it through
 * objects: the transition, its Side effect list cells and each Side effect.
 * Named nodes are not followed.
 */
function closureOf(store: RdfStore, root: Term, seen = new Set<string>()): Quad[] {
  if (seen.has(root.value)) {
    return [];
  }
  seen.add(root.value);
  const own = store.match(root, null, null);
  return [
    ...own,
    ...own.flatMap((q) =>
      q.object.termType === 'BlankNode' ? closureOf(store, q.object, seen) : [],
    ),
  ];
}

/**
 * The delta that leaves `subject predicate` holding exactly `objects`. A quad
 * that is already right is in neither set, so applying the delta and then its
 * inverse restores the store.
 */
function replaceObjects(
  store: RdfStore,
  subject: Term,
  predicate: string,
  objects: readonly Term[],
): QuadDelta {
  const existing = store.match(subject, namedNode(predicate), null);
  const wanted = objects.map((object) => quadOf(subject, predicate, object));
  return {
    removed: existing.filter((old) => !wanted.some((next) => next.equals(old))),
    added: wanted.filter((next) => !existing.some((old) => old.equals(next))),
  };
}

function quadOf(subject: Term, predicate: string, object: Term): Quad {
  return quad(subject as Quad_Subject, namedNode(predicate), object as Quad_Object);
}
