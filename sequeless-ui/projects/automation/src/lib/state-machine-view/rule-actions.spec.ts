/**
 * Contract under test (state-machine-view/rule-actions.ts): `readActions` lists a transition's Side effects in list
 * order; `addActionDelta` appends one and `removeActionDelta` removes one, each as a quad delta over the store.
 */
import type { Term } from '@rdfjs/types';
import type { ActionKind } from '@sequeless/core-api';
import { readStateMachine, SQ } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';

import { EX, ruleStore, TASK } from '../testing/rules-fixture';
import {
  addActionDelta,
  OFFERED_ACTION_KINDS,
  readActions,
  removeActionDelta,
} from './rule-actions';
import type { ActionValue, Outcome, RuleReadOptions } from './rule-model';

const LABELS: Readonly<Record<string, string>> = {
  [`${EX}status`]: 'Status',
  [`${EX}title`]: 'Title',
  [`${EX}Subtask`]: 'Subtask',
};

const KIND_LABELS: Readonly<Record<string, string>> = {
  SET_PROPERTY: 'Set a property',
  WEBHOOK: 'Call a webhook',
  LOG: 'Write a log line',
  CREATE_OBJECT: 'Create an object',
};

const options: RuleReadOptions = {
  labelOf: (iri) => LABELS[iri] ?? iri,
  kindLabel: (kind) => KIND_LABELS[kind] ?? kind,
};

const resolveStatus = (name: string): string | null => (name === 'status' ? `${EX}status` : null);

function transitionNode(store: RdfStore, name: string): Term {
  const transition = readStateMachine(store, TASK)?.transitions.find((t) => t.name === name);
  if (!transition) {
    throw new Error(`No transition named ${name}`);
  }
  return transition.node;
}

function actionsOf(store: RdfStore, name: string) {
  return readActions(store, transitionNode(store, name), options);
}

function deltaOf(outcome: Outcome) {
  if (!('delta' in outcome)) {
    throw new Error(outcome.error);
  }
  return outcome.delta;
}

function applied(store: RdfStore, outcome: Outcome): RdfStore {
  const next = store.clone();
  next.apply(deltaOf(outcome));
  return next;
}

function add(
  store: RdfStore,
  name: string,
  kind: ActionKind,
  values: readonly ActionValue[],
): RdfStore {
  const outcome = addActionDelta(store, transitionNode(store, name), kind, values, resolveStatus);
  return applied(store, outcome);
}

const message = (value: string): ActionValue => ({ predicate: SQ.message, kind: 'literal', value });
const url = (value: string): ActionValue => ({ predicate: SQ.url, kind: 'literal', value });

describe('readActions', () => {
  it('lists each Side effect in list order with its kind, label and summary', () => {
    const actions = actionsOf(ruleStore(), 'activate');
    expect(actions.map((a) => a.kind)).toEqual(['SET_PROPERTY', 'LOG']);
    expect(actions.map((a) => a.label)).toEqual(['Set a property', 'Write a log line']);
    expect(actions.map((a) => a.summary)).toEqual(["Status = 'review'", '“Task started”']);
    expect(actions[0].fields).toHaveLength(2);
    expect(actions[0].fields).toEqual(
      expect.arrayContaining([
        { name: 'property', label: 'Property', value: 'Status' },
        { name: 'expression', label: 'Value', value: "'review'" },
      ]),
    );
  });

  it('shows a webhook as its method and URL, and it is editable', () => {
    const [webhook] = actionsOf(ruleStore(), 'autoClose');
    expect(webhook.summary).toBe('POST https://example.org/hooks/task-closed');
    expect(webhook.editable).toBe(true);
  });

  it('defaults a webhook method to POST when none is written', () => {
    const store = add(ruleStore(), 'reopen', 'WEBHOOK', [url('https://example.org/hook')]);
    expect(actionsOf(store, 'reopen')[0].summary).toBe('POST https://example.org/hook');
  });

  it('shows each CreateObject assignment as a label and value, and is not editable', () => {
    const [create] = actionsOf(ruleStore(), 'expire_hold');
    expect(create.kind).toBe('CREATE_OBJECT');
    expect(create.editable).toBe(false);
    expect(create.summary).toBe('a new Subtask');
    expect(create.fields).toHaveLength(2);
    expect(create.fields).toEqual(
      expect.arrayContaining([
        { name: 'Title', label: 'Title', value: "'Follow up: ' + self.title" },
        { name: 'Status', label: 'Status', value: 'open' },
      ]),
    );
  });

  it('reads a transition with no Side effects as an empty list', () => {
    expect(actionsOf(ruleStore(), 'reopen')).toEqual([]);
  });
});

describe('addActionDelta', () => {
  it('appends the Side effect after the last one', () => {
    const store = add(ruleStore(), 'activate', 'LOG', [message('Second')]);
    expect(actionsOf(store, 'activate').map((a) => a.summary)).toEqual([
      "Status = 'review'",
      '“Task started”',
      '“Second”',
    ]);
  });

  it('starts the list on a transition with no Side effects', () => {
    const store = add(ruleStore(), 'reopen', 'LOG', [message('Reopened')]);
    expect(actionsOf(store, 'reopen').map((a) => a.kind)).toEqual(['LOG']);
  });

  it('skips blank values and writes the others', () => {
    const store = ruleStore();
    const outcome = addActionDelta(
      store,
      transitionNode(store, 'reopen'),
      'WEBHOOK',
      [
        url('   '),
        { predicate: SQ.method, kind: 'literal', value: 'PUT' },
        url('https://example.org/x'),
      ],
      resolveStatus,
    );
    expect(deltaOf(outcome).added.filter((q) => q.predicate.value === SQ.url)).toHaveLength(1);
    const next = applied(store, outcome);
    expect(actionsOf(next, 'reopen')[0].summary).toBe('PUT https://example.org/x');
  });

  it('writes a property name as the IRI it resolves to', () => {
    const store = ruleStore();
    const outcome = addActionDelta(
      store,
      transitionNode(store, 'reopen'),
      'SET_PROPERTY',
      [
        { predicate: SQ.property, kind: 'property', value: 'status' },
        { predicate: SQ.expression, kind: 'literal', value: "'done'" },
      ],
      resolveStatus,
    );
    const added = deltaOf(outcome).added.filter((q) => q.predicate.value === SQ.property);
    expect(added.map((q) => q.object.value)).toEqual([`${EX}status`]);
    expect(actionsOf(applied(store, outcome), 'reopen')[0].summary).toBe("Status = 'done'");
  });

  it('refuses a property name it cannot resolve, with no delta', () => {
    const store = ruleStore();
    const outcome = addActionDelta(
      store,
      transitionNode(store, 'reopen'),
      'SET_PROPERTY',
      [{ predicate: SQ.property, kind: 'property', value: 'nope' }],
      resolveStatus,
    );
    expect(outcome).toEqual({ error: 'Unknown property "nope".' });
  });

  it('refuses CREATE_OBJECT, which is written in Turtle', () => {
    const store = ruleStore();
    const outcome = addActionDelta(
      store,
      transitionNode(store, 'reopen'),
      'CREATE_OBJECT',
      [],
      resolveStatus,
    );
    expect(outcome).toEqual({ error: 'A new object is written in Turtle, not here.' });
  });

  it('offers only the kinds that can be added here', () => {
    expect(OFFERED_ACTION_KINDS).toEqual(['SET_PROPERTY', 'WEBHOOK', 'LOG']);
  });
});

describe('removeActionDelta', () => {
  it('removes the first Side effect and the nodes it holds', () => {
    const store = ruleStore();
    const next = applied(store, removeActionDelta(store, transitionNode(store, 'activate'), 0));
    expect(actionsOf(next, 'activate').map((a) => a.kind)).toEqual(['LOG']);
    expect(next.quads().filter((q) => q.object.value === SQ.SetProperty)).toEqual([]);
  });

  it('removes the last Side effect and keeps the one before it', () => {
    const store = ruleStore();
    const next = applied(store, removeActionDelta(store, transitionNode(store, 'activate'), 1));
    expect(actionsOf(next, 'activate').map((a) => a.kind)).toEqual(['SET_PROPERTY']);
    expect(next.quads().filter((q) => q.object.value === SQ.Log)).toEqual([]);
  });

  it('removes a middle Side effect and keeps the order around it', () => {
    const first = add(ruleStore(), 'reopen', 'LOG', [message('a')]);
    const second = add(first, 'reopen', 'WEBHOOK', [url('https://example.org/b')]);
    const withThree = add(second, 'reopen', 'LOG', [message('c')]);
    expect(actionsOf(withThree, 'reopen').map((a) => a.summary)).toEqual([
      '“a”',
      'POST https://example.org/b',
      '“c”',
    ]);
    const outcome = removeActionDelta(withThree, transitionNode(withThree, 'reopen'), 1);
    const next = applied(withThree, outcome);
    expect(actionsOf(next, 'reopen').map((a) => a.summary)).toEqual(['“a”', '“c”']);
  });

  it('removes a CreateObject with its assignments', () => {
    const store = ruleStore();
    const next = applied(store, removeActionDelta(store, transitionNode(store, 'expire_hold'), 0));
    expect(actionsOf(next, 'expire_hold')).toEqual([]);
    expect(next.quads().filter((q) => q.object.value === SQ.CreateObject)).toEqual([]);
    expect(next.quads().filter((q) => q.object.value === SQ.PropertyAssignment)).toEqual([]);
  });

  it('gives an empty delta for an index outside the list', () => {
    const store = ruleStore();
    expect(removeActionDelta(store, transitionNode(store, 'activate'), 5)).toEqual({
      delta: { added: [], removed: [] },
    });
  });
});
