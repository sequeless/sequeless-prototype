/**
 * Contract (runs/rule-runs.ts): the Runs tab queries the transition by name, filters by outcome and scope, and pages by
 * 20. The gap note always shows. A transition not on the server makes no request. A late answer to an older query is
 * never shown.
 */
import type { WritableSignal } from '@angular/core';
import { signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AutomationRunsClient } from '@sequeless/core-api';
import type {
  ApiError,
  AutomationSummaryResponse,
  AutomationTransitionSummaryResponse,
  PageResponse,
  RunQuery,
  RunResponse,
  TransitionSummaryResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { readStateMachine } from '@sequeless/rdf';
import type { Mock } from 'vitest';
import { vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';

import { localName, readRules } from '../state-machine-view/rule-model';
import type { Rule, RuleReadOptions } from '../state-machine-view/rule-model';
import { ruleStore } from '../testing/rules-fixture';
import { AutomationSummary } from './automation-summary';
import { SqRuleRuns } from './rule-runs';

const EX = 'http://ex.org/';
const TASK = `${EX}Task`;
const TYPE = 'Task';
const DUE = '2026-12-09T08:30:00Z';
const GAP_NOTE =
  'Runs shows transitions that fired and automatic Side effects that failed. The server keeps no record of transitions refused by a condition, or of timers that found the object in another state.';
const DERIVED_NOTE = 'Worked out from the states of objects and the timer length. It is not read from the scheduler.';
const NOT_IMPORTED = 'This transition is not on the server yet. Import it to try it and to see its runs.';

const OPTIONS: RuleReadOptions = { labelOf: localName, kindLabel: (kind) => kind };

function activateRule(): Rule {
  const store = ruleStore();
  const machine = readStateMachine(store, TASK);
  if (!machine) {
    throw new Error('the fixture has no state machine');
  }
  const rule = readRules(store, machine, OPTIONS).find((r) => r.name === 'activate');
  if (!rule) {
    throw new Error('the fixture has no rule activate');
  }
  return rule;
}

function transition(name: string): TransitionSummaryResponse {
  return { name, from: 'Draft', to: 'Done', hasGuard: false, trigger: 'USER_ACTION', after: null, signalName: null, watch: [] };
}

/** A descriptor that lists the given transition names, with two states so that state labels can be checked. */
function descriptor(names: readonly string[] = ['activate']): TypeDetailResponse {
  return {
    iri: TASK,
    name: TYPE,
    label: 'Task',
    abstract: false,
    superTypes: [],
    group: null,
    hidden: false,
    properties: [],
    stateMachine: {
      iri: TASK,
      states: [
        { iri: `${EX}Draft`, name: 'Draft', label: 'Draft', displayOrder: 0 },
        { iri: `${EX}Done`, name: 'Done', label: 'Finished', displayOrder: 1 },
      ],
      initialState: 'Draft',
      transitions: names.map(transition),
    },
  };
}

function run(id: string, overrides: Partial<RunResponse> = {}): RunResponse {
  return {
    id,
    occurredAt: '2026-12-07T10:00:00Z',
    outcome: 'FIRED',
    transition: 'activate',
    transitionLabel: 'Start the task',
    trigger: 'USER_ACTION',
    objectId: `o-${id}`,
    objectLabel: `Task ${id}`,
    fromState: 'Draft',
    toState: 'Done',
    principal: null,
    cause: null,
    ...overrides,
  };
}

function page(items: readonly RunResponse[], totalPages = 1, pageNumber = 0): PageResponse<RunResponse> {
  return { items, page: pageNumber, size: 20, totalItems: items.length, totalPages };
}

function apiError(detail: string): ApiError {
  return {
    status: 500,
    kind: 'problem',
    title: 'Server error',
    detail,
    slug: 'server-error',
    violations: [],
    issues: [],
    expectedVersion: null,
    transitionName: null,
    typeIri: null,
    signalName: null,
    raw: null,
  };
}

function summaryOf(counts: Partial<AutomationTransitionSummaryResponse> = {}, waitingDerived = false): AutomationSummaryResponse {
  return {
    running: true,
    states: [],
    transitions: [
      { name: 'activate', trigger: 'USER_ACTION', fired: 0, failed: 0, waiting: 0, nextDueAt: null, ...counts },
    ],
    waitingDerived,
  };
}

interface Setup {
  readonly rule?: Rule;
  readonly descriptor?: TypeDetailResponse | null;
  readonly summary?: AutomationSummaryResponse;
}

let runs: Mock;
let summary: {
  summary: WritableSignal<AutomationSummaryResponse | null>;
  error: WritableSignal<ApiError | null>;
  loading: WritableSignal<boolean>;
  refresh: Mock;
};

function setup(options: Setup = {}): ComponentFixture<SqRuleRuns> {
  if (options.summary) {
    summary.summary.set(options.summary);
  }
  TestBed.configureTestingModule({
    imports: [SqRuleRuns],
    providers: [
      provideRouter([]),
      { provide: AutomationRunsClient, useValue: { runs, summary: vi.fn() } },
      { provide: AutomationSummary, useValue: summary },
    ],
  });
  const fixture = TestBed.createComponent(SqRuleRuns);
  fixture.componentRef.setInput('rule', options.rule ?? activateRule());
  fixture.componentRef.setInput('typeName', TYPE);
  fixture.componentRef.setInput('descriptor', options.descriptor === undefined ? descriptor() : options.descriptor);
  fixture.detectChanges();
  return fixture;
}

function textOf(fixture: ComponentFixture<SqRuleRuns>): string {
  return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
}

function buttons(fixture: ComponentFixture<SqRuleRuns>): HTMLButtonElement[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button')];
}

function buttonNamed(fixture: ComponentFixture<SqRuleRuns>, label: string): HTMLButtonElement {
  const button = buttons(fixture).find((b) => b.textContent?.trim() === label);
  if (!button) {
    throw new Error(`no button ${label}`);
  }
  return button;
}

/** Chooses one radio by the text of its label, as a user does: checked, then a change event. */
function choose(fixture: ComponentFixture<SqRuleRuns>, label: string): void {
  const labels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('label')];
  const input = labels.find((l) => l.textContent?.trim() === label)?.querySelector('input');
  if (!input) {
    throw new Error(`no choice ${label}`);
  }
  input.checked = true;
  input.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function banner(fixture: ComponentFixture<SqRuleRuns>): Element | null {
  return (fixture.nativeElement as HTMLElement).querySelector('sq-problem-banner');
}

/** The summary-line query: no outcome, the first page, one row. Every other query is the list's. */
function isLineQuery(query: RunQuery): boolean {
  return query.outcome === undefined && query.page === 0 && query.size === 1;
}

describe('SqRuleRuns', () => {
  beforeEach(() => {
    runs = vi.fn().mockReturnValue(of(page([run('1')])));
    summary = {
      summary: signal<AutomationSummaryResponse | null>(null),
      error: signal<ApiError | null>(null),
      loading: signal(false),
      refresh: vi.fn(),
    };
  });

  it('first page loads with the transition name', () => {
    const fixture = setup();

    expect(runs).toHaveBeenCalledWith(TYPE, { page: 0, size: 20, transition: 'activate' });
    expect(textOf(fixture)).toContain('Task 1');
  });

  it('outcome filter changes the query', () => {
    const fixture = setup();

    choose(fixture, 'Failed');

    expect(runs).toHaveBeenLastCalledWith(TYPE, { page: 0, size: 20, transition: 'activate', outcome: 'FAILED' });
  });

  it('the All transitions toggle drops transition', () => {
    const fixture = setup();

    choose(fixture, 'All transitions of this type');

    const query = runs.mock.lastCall?.[1] as RunQuery;
    expect(query).toEqual({ page: 0, size: 20 });
    expect(query).not.toHaveProperty('transition');
    expect(textOf(fixture)).toContain('Start the task');
  });

  it('Show more appends page 1', () => {
    runs.mockImplementation((_type: string, query: RunQuery) =>
      of(query.page === 1 ? page([run('2')], 2, 1) : page([run('1')], 2, 0)),
    );
    const fixture = setup();

    buttonNamed(fixture, 'Show more').click();
    fixture.detectChanges();

    expect(runs).toHaveBeenLastCalledWith(TYPE, { page: 1, size: 20, transition: 'activate' });
    expect(textOf(fixture)).toContain('Task 1');
    expect(textOf(fixture)).toContain('Task 2');
    expect(buttons(fixture).some((b) => b.textContent?.trim() === 'Show more')).toBe(false);
  });

  it('waiting and next-due text', () => {
    const fixture = setup({ summary: summaryOf({ waiting: 2, nextDueAt: DUE }) });

    expect(textOf(fixture)).toContain(`2 waiting on this timer, next due ${new Date(DUE).toLocaleString()}`);
  });

  it('derived note shown when waitingDerived', () => {
    const fixture = setup({ summary: summaryOf({ waiting: 2 }, true) });

    expect(textOf(fixture)).toContain(DERIVED_NOTE);
  });

  it('the derived note is absent when waitingDerived is false', () => {
    const fixture = setup({ summary: summaryOf({ waiting: 2 }, false) });

    expect(textOf(fixture)).toContain('2 waiting on this timer');
    expect(textOf(fixture)).not.toContain(DERIVED_NOTE);
  });

  it('the gap note is always present', () => {
    const fixture = setup();

    expect(textOf(fixture)).toContain(GAP_NOTE);
  });

  it('the gap note shows for a transition not on the server', () => {
    const fixture = setup({ descriptor: descriptor(['other']) });

    expect(textOf(fixture)).toContain(GAP_NOTE);
    expect(textOf(fixture)).toContain(NOT_IMPORTED);
  });

  it('not-imported hint makes no runs request', () => {
    const fixture = setup({ descriptor: descriptor(['other']) });

    expect(textOf(fixture)).toContain(NOT_IMPORTED);
    expect(runs).not.toHaveBeenCalled();
  });

  it('a rule with no name makes no runs request', () => {
    const fixture = setup({ rule: { ...activateRule(), name: null } });

    expect(textOf(fixture)).toContain(NOT_IMPORTED);
    expect(runs).not.toHaveBeenCalled();
  });

  it('summary failure still shows the list', () => {
    summary.error.set(apiError('The summary is down'));

    const fixture = setup();

    expect(textOf(fixture)).toContain('Task 1');
    expect(banner(fixture)).toBeNull();
  });

  it('an ApiError from runs shows a banner', () => {
    runs.mockReturnValue(throwError(() => apiError('The server is down')));

    const fixture = setup();

    expect(banner(fixture)).not.toBeNull();
  });

  it('a late answer to an older filter is not shown', () => {
    const pending = new Subject<PageResponse<RunResponse>>();
    runs.mockImplementation((_type: string, query: RunQuery) => {
      if (isLineQuery(query)) {
        return of(page([]));
      }
      // The unfiltered list waits; the Failed list answers at once, so the older answer arrives last.
      return query.outcome === 'FAILED' ? of(page([run('9', { outcome: 'FAILED', cause: 'Boom' })])) : pending;
    });
    const fixture = setup();

    choose(fixture, 'Failed');
    pending.next(page([run('1')]));
    fixture.detectChanges();

    expect(textOf(fixture)).not.toContain('Task 1');
    expect(textOf(fixture)).toContain('Boom');
  });

  it('rows show the state change of a fired run and the cause of a failed one', () => {
    runs.mockReturnValue(
      of(page([run('1'), run('2', { outcome: 'FAILED', cause: 'Timeout' }), run('3', { outcome: 'FAILED' })])),
    );
    const fixture = setup();
    const el = fixture.nativeElement as HTMLElement;

    expect(textOf(fixture)).toContain('Draft → Finished');
    expect(textOf(fixture)).toContain('Timeout');
    expect(textOf(fixture)).toContain('Failed');
    expect(el.querySelectorAll('li.failed').length).toBe(2);
  });

  it('summary line counts runs and failures with the newest run', () => {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60_000).toISOString();
    runs.mockImplementation((_type: string, query: RunQuery) =>
      of(
        isLineQuery(query)
          ? page([run('1', { occurredAt: thirtyMinutesAgo })])
          : page([run('2', { occurredAt: '2026-12-01T10:00:00Z' })]),
      ),
    );

    const fixture = setup({ summary: summaryOf({ fired: 2, failed: 1 }) });

    expect(runs).toHaveBeenCalledWith(TYPE, { page: 0, size: 1, transition: 'activate' });
    expect(textOf(fixture)).toContain('3 runs, last 30 min ago, failed 1');
  });

  it('summary line says there are no runs in the last 30 days', () => {
    const fixture = setup({ summary: summaryOf({ fired: 0, failed: 0 }) });

    expect(textOf(fixture)).toContain('No runs in the last 30 days.');
  });

  it('Refresh reloads and calls the summary refresh', () => {
    const fixture = setup();
    const before = runs.mock.calls.length;

    buttonNamed(fixture, 'Refresh').click();
    fixture.detectChanges();

    expect(runs.mock.calls.length).toBe(before + 2);
    expect(runs).toHaveBeenLastCalledWith(TYPE, { page: 0, size: 20, transition: 'activate' });
    expect(summary.refresh).toHaveBeenCalledTimes(1);
  });
});
