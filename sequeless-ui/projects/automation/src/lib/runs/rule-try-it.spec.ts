/**
 * Contract (runs/rule-try-it.ts): the Try it tab lists the type's objects, from-state first. A pick sends one dry run for
 * the selected transition and one for each other imported transition leaving the object's state. The draft condition is
 * sent only when it differs. Over-long text sends nothing. Errors show a banner, except a missing transition, which shows
 * the import hint.
 */
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { ObjectsClient, TypesClient } from '@sequeless/core-api';
import type {
  ApiError,
  BusinessObjectResponse,
  DryRunRequest,
  DryRunResponse,
  QueryResultResponse,
  TransitionSummaryResponse,
  TriggerKind,
  TypeDetailResponse,
} from '@sequeless/core-api';
import type { BrowseQueryState } from '@sequeless/core-api';
import { readStateMachine } from '@sequeless/rdf';
import type { Observable } from 'rxjs';
import { of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { EX, ruleStore, TASK } from '../testing/rules-fixture';
import { localName, readRules } from '../state-machine-view/rule-model';
import type { Rule, RuleReadOptions } from '../state-machine-view/rule-model';
import { SqRuleTryIt } from './rule-try-it';

const DRAFT = `${EX}Draft`;
const REVIEW = `${EX}Review`;
const DONE = `${EX}Done`;
const ACTIVATE_GUARD = 'self.title != null';
const WRITE_REPORT = { title: 'Write report' };

type Browse = (type: string, state: BrowseQueryState) => Observable<QueryResultResponse>;
type DryRun = (type: string, transition: string, request: DryRunRequest) => Observable<DryRunResponse>;
type Transitions = (type: string, id: string) => Observable<never>;

const OPTIONS: RuleReadOptions = {
  labelOf: localName,
  kindLabel: (kind) => kind,
};

let browse: Mock<Browse>;
let dryRun: Mock<DryRun>;
let transitions: Mock<Transitions>;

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

function summary(
  name: string,
  from: string,
  to: string,
  trigger: TriggerKind = 'USER_ACTION',
  guard: string | null = null,
): TransitionSummaryResponse {
  return {
    name,
    from,
    to,
    hasGuard: guard !== null,
    trigger,
    after: null,
    signalName: null,
    watch: [],
    guard,
    guardMessage: null,
    actions: [],
  };
}

/** The type as the server imports it: `activate` has the same condition as the fixture rule. */
const DESCRIPTOR: TypeDetailResponse = {
  iri: TASK,
  name: 'Task',
  label: 'Task',
  abstract: false,
  superTypes: [],
  group: null,
  hidden: false,
  properties: [],
  stateMachine: {
    iri: `${EX}TaskLifecycle`,
    initialState: 'Draft',
    states: [
      { iri: DRAFT, name: 'Draft', label: 'Draft', displayOrder: 1 },
      { iri: REVIEW, name: 'Review', label: 'In review', displayOrder: 2 },
      { iri: DONE, name: 'Done', label: 'Done', displayOrder: 3 },
    ],
    transitions: [
      summary('activate', 'Draft', 'Review', 'USER_ACTION', ACTIVATE_GUARD),
      summary('discard', 'Draft', 'Done'),
      summary('autoClose', 'Review', 'Done', 'ON_CHANGE'),
      summary('expire_hold', 'Review', 'Done', 'TIMER'),
      summary('reopen', 'Done', 'Draft', 'EXTERNAL_SIGNAL'),
    ],
  },
};

function task(id: string, state: string | null): BusinessObjectResponse {
  return {
    id,
    type: 'Task',
    typeIri: TASK,
    version: 1,
    state,
    properties: WRITE_REPORT,
    audit: {
      createdAt: '2026-12-01T09:00:00Z',
      createdBy: 'system',
      updatedAt: '2026-12-01T09:00:00Z',
      updatedBy: 'system',
    },
  };
}

const OBJECTS: readonly BusinessObjectResponse[] = [
  task('t-review', 'Review'),
  task('t-draft-1', 'Draft'),
  task('t-done', 'Done'),
  task('t-draft-2', 'Draft'),
];

function page(items: readonly BusinessObjectResponse[], totalItems = items.length): QueryResultResponse {
  return { items, page: 0, size: 50, totalItems, totalPages: 1, facets: {} };
}

function verdict(name: string, overrides: Partial<DryRunResponse> = {}): DryRunResponse {
  return {
    transition: name,
    label: name,
    trigger: 'USER_ACTION',
    fromState: 'Draft',
    toState: 'Review',
    available: true,
    reason: null,
    guard: null,
    actions: [],
    ...overrides,
  };
}

function apiError(status: number, slug: string | null = null): ApiError {
  return {
    status,
    kind: 'problem',
    title: 'Request failed',
    detail: null,
    slug,
    violations: [],
    issues: [],
    expectedVersion: null,
    transitionName: null,
    typeIri: null,
    signalName: null,
    raw: null,
  };
}

function mount(options: { rule?: Rule; descriptor?: TypeDetailResponse | null } = {}): ComponentFixture<SqRuleTryIt> {
  TestBed.configureTestingModule({
    imports: [SqRuleTryIt],
    providers: [
      { provide: ObjectsClient, useValue: { browse, transitions } },
      { provide: TypesClient, useValue: { dryRun } },
    ],
  });
  const fixture = TestBed.createComponent(SqRuleTryIt);
  fixture.componentRef.setInput('rule', options.rule ?? activateRule());
  fixture.componentRef.setInput('typeName', 'Task');
  fixture.componentRef.setInput('descriptor', options.descriptor === undefined ? DESCRIPTOR : options.descriptor);
  fixture.detectChanges();
  return fixture;
}

function hostOf(fixture: ComponentFixture<SqRuleTryIt>): HTMLElement {
  const host: HTMLElement = fixture.nativeElement;
  return host;
}

function picker(fixture: ComponentFixture<SqRuleTryIt>): HTMLSelectElement {
  const select = hostOf(fixture).querySelector<HTMLSelectElement>('select');
  if (select === null) {
    throw new Error('the pane has no picker');
  }
  return select;
}

function pick(fixture: ComponentFixture<SqRuleTryIt>, id: string): void {
  const select = picker(fixture);
  select.value = id;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function shownText(fixture: ComponentFixture<SqRuleTryIt>): string {
  return hostOf(fixture).textContent ?? '';
}

function optionValues(group: HTMLOptGroupElement): string[] {
  return Array.from(group.querySelectorAll('option'), (option) => option.value);
}

beforeEach(() => {
  browse = vi.fn<Browse>(() => of(page(OBJECTS)));
  dryRun = vi.fn<DryRun>((_type, name) => of(verdict(name)));
  transitions = vi.fn<Transitions>();
});

it('lists from-state objects first', () => {
  const fixture = mount();

  const groups = Array.from(picker(fixture).querySelectorAll('optgroup'));
  expect(groups.map((group) => group.label)).toEqual(['Draft', 'Other state']);
  expect(optionValues(groups[0])).toEqual(['t-draft-1', 't-draft-2']);
  expect(optionValues(groups[1])).toEqual(['t-review', 't-done']);
  expect(browse).toHaveBeenCalledWith('Task', { page: 0, size: 50, sort: [], facets: [], filters: [] });
});

it('picking an object calls dryRun for the selected transition and for each other transition leaving the state', () => {
  const fixture = mount();

  pick(fixture, 't-draft-1');
  expect(dryRun).toHaveBeenCalledTimes(2);
  expect(dryRun).toHaveBeenCalledWith('Task', 'activate', { state: 'Draft', properties: WRITE_REPORT });
  expect(dryRun).toHaveBeenCalledWith('Task', 'discard', { state: 'Draft', properties: WRITE_REPORT });

  dryRun.mockClear();
  pick(fixture, 't-review');
  expect(dryRun).toHaveBeenCalledTimes(3);
  expect(dryRun).toHaveBeenCalledWith('Task', 'activate', { state: 'Review', properties: WRITE_REPORT });
  expect(dryRun).toHaveBeenCalledWith('Task', 'autoClose', { state: 'Review', properties: WRITE_REPORT });
  expect(dryRun).toHaveBeenCalledWith('Task', 'expire_hold', { state: 'Review', properties: WRITE_REPORT });
  expect(transitions).not.toHaveBeenCalled();
});

it('the draft guard is sent only when it differs', () => {
  const differs = { ...activateRule(), guard: 'self.title != ""' };
  const fixture = mount({ rule: differs });

  pick(fixture, 't-draft-1');
  expect(dryRun).toHaveBeenCalledWith('Task', 'activate', {
    state: 'Draft',
    properties: WRITE_REPORT,
    guard: 'self.title != ""',
  });
  expect(dryRun).toHaveBeenCalledWith('Task', 'discard', { state: 'Draft', properties: WRITE_REPORT });

  dryRun.mockClear();
  fixture.componentRef.setInput('rule', activateRule());
  fixture.detectChanges();
  expect(dryRun).toHaveBeenCalledWith('Task', 'activate', { state: 'Draft', properties: WRITE_REPORT });
  expect(dryRun).not.toHaveBeenCalledWith('Task', 'activate', expect.objectContaining({ guard: expect.anything() }));
});

it('the blank-draft note is shown when the working condition is empty and the imported one is not', () => {
  const fixture = mount({ rule: { ...activateRule(), guard: '' } });

  pick(fixture, 't-draft-1');

  expect(shownText(fixture)).toContain('Your unsaved condition is empty, so this verdict uses the imported condition.');
  expect(dryRun).toHaveBeenCalledWith('Task', 'activate', { state: 'Draft', properties: WRITE_REPORT });
  for (const [, , request] of dryRun.mock.calls) {
    expect(request).not.toHaveProperty('guard');
  }
});

it('an allowed and a refused verdict show their text', () => {
  dryRun.mockImplementation((_type, name) =>
    of(name === 'activate' ? verdict(name) : verdict(name, { available: false, reason: 'Discard is closed for this task' })),
  );
  const fixture = mount();

  pick(fixture, 't-draft-1');

  expect(shownText(fixture)).toContain('Allowed');
  expect(shownText(fixture)).toContain('Discard is closed for this task');
});

it('an over-long guard sends nothing and says so', () => {
  const fixture = mount({ rule: { ...activateRule(), guard: 'x'.repeat(2001) } });

  pick(fixture, 't-draft-1');

  expect(dryRun).not.toHaveBeenCalled();
  expect(shownText(fixture)).toContain('The condition is longer than 2000 characters, so it is not tried here.');
});

it('a guard error shows the message, line and column', () => {
  dryRun.mockImplementation((_type, name) =>
    of(
      name === 'activate'
        ? verdict(name, {
            available: false,
            reason: 'The condition is not valid',
            guard: {
              expression: ACTIVATE_GUARD,
              result: null,
              error: { message: 'Unexpected token', line: 2, column: 5 },
            },
          })
        : verdict(name),
    ),
  );
  const fixture = mount();

  pick(fixture, 't-draft-1');

  expect(shownText(fixture)).toContain('Line 2, column 5: Unexpected token');
});

it('Side effects are worded', () => {
  dryRun.mockImplementation((_type, name) =>
    of(
      name === 'activate'
        ? verdict(name, {
            actions: [
              { kind: 'SET_PROPERTY', property: 'status', value: null, expression: "'review'" },
              { kind: 'LOG', message: 'Task started' },
            ],
          })
        : verdict(name),
    ),
  );
  const fixture = mount();

  pick(fixture, 't-draft-1');

  expect(shownText(fixture)).toContain("status = 'review'");
  expect(shownText(fixture)).toContain('Write a log line: "Task started"');
});

it('a not-imported rule shows the import hint and no picker', () => {
  const fixture = mount({ rule: { ...activateRule(), name: 'renamed' } });

  expect(shownText(fixture)).toContain('This transition is not on the server yet. Import it to try it and to see its runs.');
  expect(hostOf(fixture).querySelector('select')).toBeNull();
  expect(browse).not.toHaveBeenCalled();
  expect(dryRun).not.toHaveBeenCalled();
});

it('an ApiError shows a banner', () => {
  dryRun.mockImplementation(() => throwError(() => apiError(500)));
  const fixture = mount();

  pick(fixture, 't-draft-1');

  expect(hostOf(fixture).querySelector('sq-problem-banner')).not.toBeNull();
});

it('a failed browse shows a banner', () => {
  browse.mockReturnValue(throwError(() => apiError(500)));
  const fixture = mount();

  expect(hostOf(fixture).querySelector('sq-problem-banner')).not.toBeNull();
});

it('a transition the server does not have shows the import hint, not a banner', () => {
  dryRun.mockImplementation(() => throwError(() => apiError(404, 'transition-not-found')));
  const fixture = mount();

  pick(fixture, 't-draft-1');

  expect(shownText(fixture)).toContain('This transition is not on the server yet.');
  expect(hostOf(fixture).querySelector('sq-problem-banner')).toBeNull();
});

it('ObjectsClient.transitions is never called', () => {
  const fixture = mount();

  pick(fixture, 't-draft-1');
  pick(fixture, 't-review');

  expect(transitions).not.toHaveBeenCalled();
});

it('says when the list is cut short at 50 objects', () => {
  browse.mockReturnValue(of(page(OBJECTS, 120)));
  const fixture = mount();

  expect(shownText(fixture)).toContain('Showing the first 50 objects.');
});
