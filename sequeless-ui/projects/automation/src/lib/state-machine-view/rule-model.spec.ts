/**
 * Contract under test (state-machine-view/rule-model.ts): `readRules` gives each transition its display words and
 * Side effects; `humanise` writes a name the way the server does; `orderedStates` sorts states by `order`;
 * `ruleChange` compares a rule with the descriptor's transition of the same name.
 */
import type { TransitionSummaryResponse } from '@sequeless/core-api';
import { readStateMachine } from '@sequeless/rdf';
import type { RdfStore, StateMachineView } from '@sequeless/rdf';

import { EX, ruleStore, TASK } from '../testing/rules-fixture';
import { humanise, orderedStates, readRules, ruleChange } from './rule-model';
import type { Rule, RuleReadOptions } from './rule-model';

const LABELS: Readonly<Record<string, string>> = {
  [`${EX}status`]: 'Status',
  [`${EX}title`]: 'Title',
  [`${EX}Subtask`]: 'Subtask',
};

const options: RuleReadOptions = {
  labelOf: (iri) => LABELS[iri] ?? iri,
  kindLabel: (kind) => kind,
};

function machineOf(store: RdfStore): StateMachineView {
  const machine = readStateMachine(store, TASK);
  if (!machine) {
    throw new Error('Task has no state machine');
  }
  return machine;
}

function rulesOf(store: RdfStore, readOptions: RuleReadOptions = options): readonly Rule[] {
  return readRules(store, machineOf(store), readOptions);
}

function ruleNamed(rules: readonly Rule[], name: string): Rule {
  const rule = rules.find((r) => r.name === name);
  if (!rule) {
    throw new Error(`No rule named ${name}`);
  }
  return rule;
}

/** What the descriptor reports for `activate`, matching the fixture. */
const ACTIVATE: TransitionSummaryResponse = {
  name: 'activate',
  from: `${EX}Draft`,
  to: `${EX}Review`,
  hasGuard: true,
  trigger: 'USER_ACTION',
  after: null,
  signalName: null,
  watch: [],
  label: 'Start the task',
  guard: 'self.title != null',
  guardMessage: 'A task needs a title',
  actions: [
    { kind: 'SET_PROPERTY', property: `${EX}status`, value: null, expression: "'review'" },
    { kind: 'LOG', message: 'Task started' },
  ],
};

describe('readRules', () => {
  it('reads all four trigger kinds', () => {
    const rules = rulesOf(ruleStore());
    expect(rules.map((r) => r.trigger.kind).sort()).toEqual([
      'EXTERNAL_SIGNAL',
      'ON_CHANGE',
      'TIMER',
      'USER_ACTION',
    ]);
    expect(ruleNamed(rules, 'activate').trigger).toEqual({ kind: 'USER_ACTION' });
    expect(ruleNamed(rules, 'autoClose').trigger).toEqual({
      kind: 'ON_CHANGE',
      watchIris: [`${EX}parent`],
    });
    expect(ruleNamed(rules, 'expire_hold').trigger).toEqual({ kind: 'TIMER', after: 'PT72H' });
    expect(ruleNamed(rules, 'reopen').trigger).toEqual({
      kind: 'EXTERNAL_SIGNAL',
      signalName: 'reopen',
    });
  });

  it('reads the guard, its message and the state labels of a transition', () => {
    const activate = ruleNamed(rulesOf(ruleStore()), 'activate');
    expect(activate.guard).toBe('self.title != null');
    expect(activate.guardMessage).toBe('A task needs a title');
    expect(activate.fromLabel).toBe('Draft');
    expect(activate.toLabel).toBe('Review');
  });

  it('label prefers the transition’s own sq:label', () => {
    const rules = rulesOf(ruleStore(), {
      ...options,
      importedLabels: new Map([['activate', 'From the descriptor']]),
    });
    expect(ruleNamed(rules, 'activate').label).toBe('Start the task');
  });

  it('label falls back to the descriptor label when the transition has no label of its own', () => {
    const rules = rulesOf(ruleStore(), {
      ...options,
      importedLabels: new Map([['expire_hold', 'Expire on hold']]),
    });
    expect(ruleNamed(rules, 'expire_hold').label).toBe('Expire on hold');
  });

  it('label falls back to humanise of the name when nothing else gives one', () => {
    const rules = rulesOf(ruleStore());
    expect(ruleNamed(rules, 'autoClose').label).toBe('Auto Close');
    expect(ruleNamed(rules, 'expire_hold').label).toBe('Expire Hold');
    expect(ruleNamed(rules, 'reopen').label).toBe('Reopen');
  });

  it('shows CreateObject assignments as lines that are not editable', () => {
    const rules = rulesOf(ruleStore());
    const [create] = ruleNamed(rules, 'expire_hold').actions;
    expect(create.kind).toBe('CREATE_OBJECT');
    expect(create.editable).toBe(false);
    expect(create.summary).toBe('a new Subtask');
    expect(create.fields.map((f) => f.label).sort()).toEqual(['Status', 'Title']);
    expect(ruleNamed(rules, 'activate').actions.every((a) => a.editable)).toBe(true);
  });
});

describe('orderedStates', () => {
  it('lists the states of the fixture in order', () => {
    expect(orderedStates(machineOf(ruleStore())).map((s) => s.iri)).toEqual([
      `${EX}Draft`,
      `${EX}Review`,
      `${EX}Done`,
    ]);
  });

  it('puts a state without an order last', () => {
    const machine: StateMachineView = {
      iri: `${EX}TaskLifecycle`,
      appliesToIri: TASK,
      initialStateIri: null,
      states: [
        { iri: `${EX}Late`, label: 'Late', order: null },
        { iri: `${EX}Second`, label: 'Second', order: 2 },
        { iri: `${EX}First`, label: 'First', order: 1 },
      ],
      transitions: [],
    };
    expect(orderedStates(machine).map((s) => s.label)).toEqual(['First', 'Second', 'Late']);
  });
});

describe('humanise', () => {
  it('writes the five examples the way the server does', () => {
    expect(humanise('activate')).toBe('Activate');
    expect(humanise('autoClose')).toBe('Auto Close');
    expect(humanise('expire_hold')).toBe('Expire Hold');
    expect(humanise('SLAReview')).toBe('SLA Review');
    expect(humanise('mark2Done')).toBe('Mark2 Done');
  });
});

describe('ruleChange', () => {
  const activate = (): Rule => ruleNamed(rulesOf(ruleStore()), 'activate');

  it('returns same when the descriptor agrees with the rule', () => {
    expect(ruleChange(activate(), ACTIVATE)).toBe('same');
  });

  it('returns changed when the guard differs', () => {
    expect(ruleChange(activate(), { ...ACTIVATE, guard: 'self.title != ""' })).toBe('changed');
  });

  it('returns changed when the Side effect kinds differ', () => {
    const changed: TransitionSummaryResponse = {
      ...ACTIVATE,
      actions: [{ kind: 'LOG', message: 'Task started' }],
    };
    expect(ruleChange(activate(), changed)).toBe('changed');
  });

  it('skips a descriptor field that is missing', () => {
    const older: TransitionSummaryResponse = {
      name: ACTIVATE.name,
      from: ACTIVATE.from,
      to: ACTIVATE.to,
      hasGuard: ACTIVATE.hasGuard,
      trigger: ACTIVATE.trigger,
      after: ACTIVATE.after,
      signalName: ACTIVATE.signalName,
      watch: ACTIVATE.watch,
    };
    expect(ruleChange(activate(), older)).toBe('same');
  });

  it('returns new when the descriptor has no transition of that name', () => {
    expect(ruleChange(activate(), undefined)).toBe('new');
  });

  it('returns changed when the timer differs', () => {
    const expire = ruleNamed(rulesOf(ruleStore()), 'expire_hold');
    const imported: TransitionSummaryResponse = {
      name: 'expire_hold',
      from: `${EX}Review`,
      to: `${EX}Done`,
      hasGuard: false,
      trigger: 'TIMER',
      after: 'PT72H',
      signalName: null,
      watch: [],
    };
    expect(ruleChange(expire, imported)).toBe('same');
    expect(ruleChange(expire, { ...imported, after: 'PT1H' })).toBe('changed');
  });

  it('returns changed when the signal name differs', () => {
    const reopen = ruleNamed(rulesOf(ruleStore()), 'reopen');
    const imported: TransitionSummaryResponse = {
      name: 'reopen',
      from: `${EX}Done`,
      to: `${EX}Draft`,
      hasGuard: false,
      trigger: 'EXTERNAL_SIGNAL',
      after: null,
      signalName: 'reopen',
      watch: [],
    };
    expect(ruleChange(reopen, imported)).toBe('same');
    expect(ruleChange(reopen, { ...imported, signalName: 'paid' })).toBe('changed');
  });

  it('returns changed when the watch set differs', () => {
    const autoClose = ruleNamed(rulesOf(ruleStore()), 'autoClose');
    const imported: TransitionSummaryResponse = {
      name: 'autoClose',
      from: `${EX}Review`,
      to: `${EX}Done`,
      hasGuard: false,
      trigger: 'ON_CHANGE',
      after: null,
      signalName: null,
      watch: ['parent'],
    };
    expect(ruleChange(autoClose, imported)).toBe('same');
    expect(ruleChange(autoClose, { ...imported, watch: ['parent', 'title'] })).toBe('changed');
  });

  it('returns same when the watch set has the same IRIs in another order', () => {
    const autoClose = ruleNamed(rulesOf(ruleStore()), 'autoClose');
    const watching: Rule = {
      ...autoClose,
      trigger: { kind: 'ON_CHANGE', watchIris: [`${EX}parent`, `${EX}title`] },
    };
    const imported: TransitionSummaryResponse = {
      name: 'autoClose',
      from: `${EX}Review`,
      to: `${EX}Done`,
      hasGuard: false,
      trigger: 'ON_CHANGE',
      after: null,
      signalName: null,
      watch: ['title', 'parent'],
    };
    expect(ruleChange(watching, imported)).toBe('same');
  });
});
