import type { Term } from '@rdfjs/types';
import { DataFactory, Parser } from 'n3';
import {
  N3RdfStore,
  RDF,
  SQ,
  SQ_NS,
  parseOntology,
  readProperties,
  readStateMachine,
} from '@sequeless/rdf';
import type { QuadDelta, RdfStore, StateMachineView } from '@sequeless/rdf';

import { EX, RULES_TURTLE, TASK, ruleStore } from '../testing/rules-fixture';
import {
  defaultTrigger,
  isPositiveDuration,
  planEdit,
  readableProperties,
  signalCollisions,
  watchableProperties,
} from './rule-edits';
import type { EditContext, RuleEdit } from './rule-edits';
import { localName, readRules } from './rule-model';
import type { ActionValue, Outcome, Rule, RuleReadOptions } from './rule-model';

const { namedNode } = DataFactory;

const OPTIONS: RuleReadOptions = { labelOf: localName, kindLabel: (kind) => kind };
const PROPERTY_BASE = 'http://example.org/props/';
const resolveProperty = (name: string): string | null =>
  name === 'nope' ? null : `${PROPERTY_BASE}${name}`;

const INHERITANCE_TTL = `@prefix ex: <http://example.org/model/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:Item a owl:Class .
ex:Task a owl:Class ; rdfs:subClassOf ex:Item .
ex:Other a owl:Class .
ex:title a owl:DatatypeProperty ; rdfs:domain ex:Item ; rdfs:range xsd:string .
ex:status a owl:DatatypeProperty ; rdfs:domain ex:Task ; rdfs:range xsd:string .
ex:size a owl:DatatypeProperty ; rdfs:domain ex:Other ; rdfs:range xsd:integer .
`;

const PLACES: [string, number][] = [
  ['first', 0],
  ['middle', 1],
  ['last', 2],
];

/** Throws when the fixture lacks what a test needs, so a missing row fails with a clear message. */
function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Fixture has no ${what}.`);
  }
  return value;
}

interface Snapshot {
  machine: StateMachineView;
  rules: readonly Rule[];
  ctx: EditContext;
}

/** The machine and rules of the fixture's type, read as the editor reads them. */
function snapshot(store: RdfStore): Snapshot {
  const typeIri = must(
    store.match(null, namedNode(SQ.appliesTo), null)[0],
    'sq:appliesTo',
  ).object.value;
  const machine = must(readStateMachine(store, typeIri), 'state machine');
  const rules = readRules(store, machine, OPTIONS);
  return { machine, rules, ctx: { machine, rules, resolveProperty } };
}

function pick(rules: readonly Rule[], test: (rule: Rule) => boolean = () => true): Rule {
  return must(rules.find(test), 'rule');
}

/** The rule at `node`, read again from the store, with the context its edits need. */
function ruleAt(store: RdfStore, node: Term): { rule: Rule; ctx: EditContext } {
  const { rules, ctx } = snapshot(store);
  return { rule: pick(rules, (r) => r.node.equals(node)), ctx };
}

function deltaOf(outcome: Outcome): QuadDelta {
  if (!('delta' in outcome)) {
    throw new Error(outcome.error);
  }
  return outcome.delta;
}

/** Applies the planned edit to the store and returns its delta. */
function apply(store: RdfStore, outcome: Outcome): QuadDelta {
  const delta = deltaOf(outcome);
  store.apply(delta);
  return delta;
}

function keysOf(store: RdfStore): string[] {
  const key = (term: Term) => `${term.termType}:${term.value}`;
  return store
    .quads()
    .map((q) => `${key(q.subject)} ${q.predicate.value} ${key(q.object)}`)
    .sort();
}

function labelsOf(store: RdfStore, node: Term): string[] {
  return store.match(node, namedNode(SQ.label), null).map((q) => q.object.value);
}

/** Removes Side effects from the end, or appends LOG ones, until the rule has exactly `count`. */
function setActionCount(store: RdfStore, node: Term, count: number): void {
  const MAX_STEPS = 10;
  for (let step = 0; step < MAX_STEPS; step++) {
    const { rule, ctx } = ruleAt(store, node);
    if (rule.actions.length === count) {
      return;
    }
    const message: ActionValue = {
      predicate: `${SQ_NS}message`,
      kind: 'literal',
      value: `step ${rule.actions.length}`,
    };
    const edit: RuleEdit =
      rule.actions.length > count
        ? { type: 'removeAction', index: rule.actions.length - 1 }
        : { type: 'addAction', kind: 'LOG', values: [message] };
    apply(store, planEdit(store, rule, edit, ctx));
  }
  throw new Error(`The rule did not reach ${count} Side effects.`);
}

describe('defaultTrigger', () => {
  it('starts each kind with its default, a signal named after the rule', () => {
    expect(defaultTrigger('USER_ACTION', 'rule1')).toEqual({ kind: 'USER_ACTION' });
    expect(defaultTrigger('ON_CHANGE', 'rule1')).toEqual({ kind: 'ON_CHANGE', watchIris: [] });
    expect(defaultTrigger('TIMER', 'rule1')).toEqual({ kind: 'TIMER', after: 'PT24H' });
    expect(defaultTrigger('EXTERNAL_SIGNAL', 'approve')).toEqual({
      kind: 'EXTERNAL_SIGNAL',
      signalName: 'approve',
    });
    expect(defaultTrigger('EXTERNAL_SIGNAL', null)).toEqual({
      kind: 'EXTERNAL_SIGNAL',
      signalName: 'signal',
    });
  });
});

describe('isPositiveDuration', () => {
  it('accepts durations above zero and refuses zero, blanks and values that do not parse', () => {
    expect(isPositiveDuration('PT1S')).toBe(true);
    expect(isPositiveDuration('P1DT2H')).toBe(true);
    expect(isPositiveDuration('PT0S')).toBe(false);
    expect(isPositiveDuration('')).toBe(false);
    expect(isPositiveDuration('P1M')).toBe(false);
  });
});

describe('planEdit', () => {
  it('refuses a timer that is zero', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const outcome = planEdit(
      store,
      pick(rules),
      { type: 'trigger', trigger: { kind: 'TIMER', after: 'PT0S' } },
      ctx,
    );
    expect(outcome).toEqual({ error: 'A timer needs a positive duration.' });
  });

  it('writes a timer with a positive duration as sq:after', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    const edit: RuleEdit = { type: 'trigger', trigger: { kind: 'TIMER', after: 'PT2H' } };
    const delta = apply(store, planEdit(store, target, edit, ctx));
    expect(
      delta.added.some((q) => q.predicate.value === SQ_NS + 'after' && q.object.value === 'PT2H'),
    ).toBe(true);
  });

  it('refuses a signal with a blank name', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const edit: RuleEdit = {
      type: 'trigger',
      trigger: { kind: 'EXTERNAL_SIGNAL', signalName: '   ' },
    };
    expect(planEdit(store, pick(rules), edit, ctx)).toEqual({ error: 'A signal needs a name.' });
  });

  it('saves a blank guard and message as null', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    apply(store, planEdit(store, target, { type: 'guard', guard: '  ', message: ' ' }, ctx));
    expect(store.match(target.node, namedNode(SQ.guard), null)).toHaveLength(0);
    expect(store.match(target.node, namedNode(SQ.guardMessage), null)).toHaveLength(0);
  });

  it('saves a guard and message trimmed', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    const edit: RuleEdit = {
      type: 'guard',
      guard: ' self.title != null ',
      message: ' Needs a title ',
    };
    apply(store, planEdit(store, target, edit, ctx));
    expect(store.match(target.node, namedNode(SQ.guard), null)[0]?.object.value).toBe(
      'self.title != null',
    );
    expect(store.match(target.node, namedNode(SQ.guardMessage), null)[0]?.object.value).toBe(
      'Needs a title',
    );
  });

  it('refuses a blank name and a name another rule has', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    const other = pick(rules, (r) => r.node.value !== target.node.value);
    expect(planEdit(store, target, { type: 'rename', name: '  ' }, ctx)).toEqual({
      error: 'A rule needs a name.',
    });
    expect(planEdit(store, target, { type: 'rename', name: other.name ?? '' }, ctx)).toEqual({
      error: `Another rule already has the name "${other.name}".`,
    });
  });

  it('keeps a rule its own name without a change', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    const outcome = planEdit(store, target, { type: 'rename', name: target.name ?? '' }, ctx);
    expect(deltaOf(outcome)).toEqual({ added: [], removed: [] });
  });

  it('renames a rule to a new name, trimmed', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    apply(store, planEdit(store, target, { type: 'rename', name: '  fresh name ' }, ctx));
    expect(store.match(target.node, namedNode(SQ.name), null).map((q) => q.object.value)).toEqual(
      ['fresh name'],
    );
  });

  it('sets a label and clears it', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules);
    apply(store, planEdit(store, target, { type: 'label', label: '  Shown name ' }, ctx));
    expect(labelsOf(store, target.node)).toEqual(['Shown name']);
    apply(store, planEdit(store, target, { type: 'label', label: ' ' }, ctx));
    expect(labelsOf(store, target.node)).toEqual([]);
  });

  it('adds a transition named with the first unused rule number', () => {
    const store = ruleStore();
    const { machine, rules, ctx } = snapshot(store);
    const base = pick(rules);
    const named = [
      { ...base, name: 'rule1' },
      { ...base, name: 'rule3' },
    ];
    const outcome = planEdit(store, null, { type: 'addTransition' }, { ...ctx, rules: named });
    const delta = deltaOf(outcome);
    const added = (predicate: string) =>
      delta.added.find((q) => q.predicate.value === predicate)?.object.value;
    expect(added(SQ_NS + 'name')).toBe('rule2');
    expect(added(SQ_NS + 'from')).toBe(machine.states[0].iri);
    expect(added(SQ_NS + 'to')).toBe(machine.states[1].iri);
    expect(added(SQ_NS + 'trigger')).toBe(SQ_NS + 'UserAction');
  });

  it('adds no transition when the type has no states', () => {
    const store = ruleStore();
    const { machine, ctx } = snapshot(store);
    const outcome = planEdit(
      store,
      null,
      { type: 'addTransition' },
      { ...ctx, machine: { ...machine, states: [] } },
    );
    expect(outcome).toEqual({ error: 'This type has no states yet.' });
    expect(outcome).not.toHaveProperty('delta');
  });

  it('remove transition removes Side effect nodes', () => {
    const store = ruleStore();
    const { machine, rules, ctx } = snapshot(store);
    const target = pick(rules, (r) => r.actions.length > 0);
    const delta = apply(store, planEdit(store, target, { type: 'removeTransition' }, ctx));
    expect(delta.removed.some((q) => q.subject.equals(target.node))).toBe(true);
    expect(
      store.match(namedNode(machine.iri), namedNode(SQ.transition), target.node),
    ).toHaveLength(0);
    expect(store.match(target.node, null, null)).toHaveLength(0);
    for (const action of target.actions) {
      expect(store.match(action.node, null, null)).toHaveLength(0);
    }
  });

  it('adds a Side effect to an empty list at the first place', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules, (r) => r.actions.length > 0);
    setActionCount(store, target.node, 0);
    const edit: RuleEdit = {
      type: 'addAction',
      kind: 'LOG',
      values: [{ predicate: `${SQ_NS}message`, kind: 'literal', value: 'hi' }],
    };
    const delta = apply(store, planEdit(store, target, edit, ctx));
    expect(
      delta.added.some((q) => q.predicate.value === RDF.type && q.object.value === SQ_NS + 'Log'),
    ).toBe(true);
    expect(ruleAt(store, target.node).rule.actions.map((a) => a.kind)).toEqual(['LOG']);
  });

  it('appends a Side effect after the existing ones at the last place', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules, (r) => r.actions.length > 0);
    const before = target.actions.map((a) => a.kind);
    const edit: RuleEdit = {
      type: 'addAction',
      kind: 'SET_PROPERTY',
      values: [
        { predicate: `${SQ_NS}property`, kind: 'property', value: 'status' },
        { predicate: `${SQ_NS}expression`, kind: 'literal', value: 'done' },
      ],
    };
    const delta = apply(store, planEdit(store, target, edit, ctx));
    expect(
      delta.added.some(
        (q) =>
          q.predicate.value === `${SQ_NS}property` &&
          q.object.value === `${PROPERTY_BASE}status`,
      ),
    ).toBe(true);
    expect(ruleAt(store, target.node).rule.actions.map((a) => a.kind)).toEqual([
      ...before,
      'SET_PROPERTY',
    ]);
  });

  it.each(PLACES)(
    'removes the Side effect at the %s place and keeps the others in order',
    (_place, index) => {
      const store = ruleStore();
      const { rules } = snapshot(store);
      const target = pick(rules, (r) => r.actions.length > 0);
      setActionCount(store, target.node, 3);
      const { rule, ctx } = ruleAt(store, target.node);
      const doomed = rule.actions[index];
      const expected = rule.actions.filter((_, i) => i !== index).map((a) => a.node.value);
      const delta = apply(store, planEdit(store, rule, { type: 'removeAction', index }, ctx));
      expect(delta.removed.some((q) => q.subject.equals(doomed.node))).toBe(true);
      expect(store.match(doomed.node, null, null)).toHaveLength(0);
      expect(ruleAt(store, target.node).rule.actions.map((a) => a.node.value)).toEqual(expected);
    },
  );

  it('refuses an unknown property and gives no delta', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules, (r) => r.actions.length > 0);
    const edit: RuleEdit = {
      type: 'addAction',
      kind: 'SET_PROPERTY',
      values: [{ predicate: `${SQ_NS}property`, kind: 'property', value: 'nope' }],
    };
    const outcome = planEdit(store, target, edit, ctx);
    expect(outcome).toEqual({ error: 'Unknown property "nope".' });
    expect(outcome).not.toHaveProperty('delta');
  });

  it('undo restores the store', () => {
    const store = ruleStore();
    const { rules, ctx } = snapshot(store);
    const target = pick(rules, (r) => r.actions.length > 0);
    const edits: RuleEdit[] = [
      { type: 'rename', name: 'renamed rule' },
      { type: 'label', label: 'Shown' },
      {
        type: 'addAction',
        kind: 'LOG',
        values: [{ predicate: `${SQ_NS}message`, kind: 'literal', value: 'hi' }],
      },
      { type: 'removeAction', index: 0 },
      { type: 'removeTransition' },
    ];
    for (const edit of edits) {
      const before = keysOf(store);
      const delta = apply(store, planEdit(store, target, edit, ctx));
      store.apply({ added: delta.removed, removed: delta.added });
      expect(keysOf(store)).toEqual(before);
    }
  });
});

describe('signalCollisions', () => {
  it('lists the other signal rules that use the name, leaving out the rule itself', () => {
    const store = ruleStore();
    const base = pick(snapshot(store).rules);
    const signal = (name: string, signalName: string): Rule => ({
      ...base,
      name,
      label: name,
      trigger: { kind: 'EXTERNAL_SIGNAL', signalName },
    });
    const rules = [
      signal('approve', 'approve'),
      signal('also', 'approve'),
      signal('close', 'close'),
    ];
    expect(signalCollisions('approve', rules, 'approve')).toEqual(['also']);
    expect(signalCollisions(' approve ', rules, null)).toEqual(['approve', 'also']);
    expect(signalCollisions('  ', rules, null)).toEqual([]);
  });
});

describe('readableProperties', () => {
  it('includes the properties of superclasses', () => {
    const store = new N3RdfStore(new Parser({ format: 'text/turtle' }).parse(INHERITANCE_TTL));
    const names = readableProperties(store, 'http://example.org/model/Task').map((p) =>
      localName(p.iri),
    );
    expect(names.sort()).toEqual(['status', 'title']);
  });
});

describe('watchableProperties', () => {
  it('lists only relationships that point at the type', () => {
    const store = ruleStore();
    const { machine } = snapshot(store);
    const watch = watchableProperties(store, machine.appliesToIri);
    expect(watch.length).toBeGreaterThan(0);
    for (const p of watch) {
      expect(p).toMatchObject({ kind: 'relationship', targetTypeIri: machine.appliesToIri });
    }
    const relationshipsToType = readProperties(store).filter(
      (p) => p.kind === 'relationship' && p.targetTypeIri === machine.appliesToIri,
    );
    expect(watch.map((p) => p.iri).sort()).toEqual(
      relationshipsToType.map((p) => p.iri).sort(),
    );
  });

  it('does not offer a self-relationship on the type itself', () => {
    const store = parseOntology(
      `${RULES_TURTLE}\nex:link a owl:ObjectProperty ; rdfs:domain ex:Task ; rdfs:range ex:Task .`,
    ).store;
    const names = watchableProperties(store, TASK).map((p) => p.iri);
    expect(names).toContain(`${EX}parent`);
    expect(names).not.toContain(`${EX}link`);
  });
});
