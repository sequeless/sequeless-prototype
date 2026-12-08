/**
 * The route host of the automation editor (`sq-state-machine-view`, on `/automation/:type`). It reads the type with
 * TypesClient.describe and never with ObjectsClient.transitions. It shows a problem banner when the type cannot be
 * read, a message and a Turtle link when the type has no state machine, the reading view for `?view=rules` (keeping
 * `transition`), the transition named by `?transition=`, the automation notice from the settings, a reload of the type
 * after an import, and a warning before leaving with unsaved edits.
 */
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AutomationRunsClient,
  ObjectsClient,
  OntologyClient,
  SettingsClient,
  TypesClient,
  VocabularyClient,
} from '@sequeless/core-api';
import type {
  AutomationSummaryResponse,
  OntologyImportResponse,
  SettingsResponse,
  StateMachineResponse,
  TypeDetailResponse,
  VocabularyResponse,
} from '@sequeless/core-api';
import { OntologySession } from '@sequeless/ontology';
import type { Observable } from 'rxjs';
import { of, throwError } from 'rxjs';

import { EX, RULES_TURTLE, SUBTASK, TASK } from '../testing/rules-fixture';
import { SqStateMachineView } from './state-machine-view';

const TASK_MACHINE: StateMachineResponse = {
  iri: `${EX}TaskLifecycle`,
  initialState: 'Draft',
  states: [
    { iri: `${EX}Draft`, name: 'Draft', label: 'Draft', displayOrder: 1 },
    { iri: `${EX}Review`, name: 'Review', label: 'Review', displayOrder: 2 },
    { iri: `${EX}Done`, name: 'Done', label: 'Done', displayOrder: 3 },
  ],
  transitions: [
    {
      name: 'activate',
      from: `${EX}Draft`,
      to: `${EX}Review`,
      hasGuard: true,
      trigger: 'USER_ACTION',
      after: null,
      signalName: null,
      watch: [],
      label: 'Start the task',
    },
    {
      name: 'autoClose',
      from: `${EX}Review`,
      to: `${EX}Done`,
      hasGuard: false,
      trigger: 'ON_CHANGE',
      after: null,
      signalName: null,
      watch: ['parent'],
    },
    {
      name: 'expire_hold',
      from: `${EX}Review`,
      to: `${EX}Done`,
      hasGuard: false,
      trigger: 'TIMER',
      after: 'PT72H',
      signalName: null,
      watch: [],
    },
    {
      name: 'reopen',
      from: `${EX}Done`,
      to: `${EX}Draft`,
      hasGuard: false,
      trigger: 'EXTERNAL_SIGNAL',
      after: null,
      signalName: 'reopen',
      watch: [],
    },
  ],
};

const VOCABULARY: VocabularyResponse = {
  datatypes: [],
  propertyFlags: [],
  triggerKinds: [],
  actionKinds: [],
  derivations: [],
  criterionOperators: [],
};

function detail(
  iri: string,
  name: string,
  stateMachine: StateMachineResponse | null,
): TypeDetailResponse {
  return {
    iri,
    name,
    label: name,
    abstract: false,
    superTypes: [],
    group: null,
    hidden: false,
    properties: [],
    stateMachine,
  };
}

function settings(running: boolean): SettingsResponse {
  return {
    apiBasePath: '/api',
    authorization: { adapter: null },
    ontology: { reasoner: 'none' },
    validation: { adapter: null },
    expression: { adapter: null },
    persistence: { adapter: null },
    automation: { adapter: running ? 'inprocess' : 'none', running },
    jsonLd: { enabled: false },
  };
}

const EMPTY_SUMMARY: AutomationSummaryResponse = {
  running: false,
  states: [],
  transitions: [],
  waitingDerived: true,
};

interface Stubs {
  describe: () => Observable<TypeDetailResponse>;
  settings: () => Observable<SettingsResponse>;
  summary: () => Observable<AutomationSummaryResponse>;
}

const DEFAULTS: Stubs = {
  describe: () => of(detail(TASK, 'Task', TASK_MACHINE)),
  settings: () => of(settings(false)),
  summary: () => of(EMPTY_SUMMARY),
};

async function settle(harness: RouterTestingHarness): Promise<void> {
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
  await harness.fixture.whenStable();
  harness.fixture.detectChanges();
}

async function setup(url: string, stubs: Partial<Stubs> = {}) {
  const describeType = vi.fn(stubs.describe ?? DEFAULTS.describe);
  const transitions = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([{ path: ':type', component: SqStateMachineView }]),
      {
        provide: TypesClient,
        useValue: {
          list: () => of([]),
          describe: describeType,
          validateExpression: () => of({ valid: true, diagnostics: [], unknownProperties: [] }),
          dryRun: vi.fn(),
        },
      },
      {
        provide: ObjectsClient,
        useValue: { transitions, browse: () => of({ items: [], page: 0, size: 50, totalItems: 0, totalPages: 0, facets: {} }) },
      },
      {
        provide: AutomationRunsClient,
        useValue: {
          summary: stubs.summary ?? DEFAULTS.summary,
          runs: () => of({ items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }),
        },
      },
      {
        provide: OntologyClient,
        useValue: {
          load: () => of(RULES_TURTLE),
          getWithEtag: () => of({ turtle: RULES_TURTLE, etag: '"1"' }),
        },
      },
      { provide: VocabularyClient, useValue: { get: () => of(VOCABULARY) } },
      { provide: SettingsClient, useValue: { get: stubs.settings ?? DEFAULTS.settings } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, SqStateMachineView);
  await settle(harness);
  return {
    harness,
    host: harness.fixture.nativeElement as HTMLElement,
    describe: describeType,
    transitions,
    router: TestBed.inject(Router),
  };
}

function byText<T extends HTMLElement>(host: HTMLElement, selector: string, text: string): T {
  const found = [...host.querySelectorAll<T>(selector)].find(
    (el) => el.textContent?.trim() === text,
  );
  if (!found) {
    throw new Error(`No ${selector} reads "${text}"`);
  }
  return found;
}

/** The names of the chosen rows in the transitions table. */
function selectedTransitions(host: HTMLElement): string[] {
  return [...host.querySelectorAll('tr[aria-current="true"] strong')].map(
    (name) => name.textContent?.trim() ?? '',
  );
}

/** The Changed or New badge in the row of the transition with this label, or null when it has none. */
function markOf(host: HTMLElement, label: string): string | null {
  const row = byText<HTMLElement>(host, 'strong', label).closest('tr');
  return row?.querySelector('.sq-badge')?.textContent?.trim() ?? null;
}

describe('SqStateMachineView', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('calls describe and never ObjectsClient.transitions', async () => {
    const { describe: describeType, transitions, host } = await setup('/Task');
    expect(describeType).toHaveBeenCalledWith('Task');
    expect(transitions).not.toHaveBeenCalled();
    expect(host.querySelector('sq-rule-diagram')).not.toBeNull();
  });

  it('shows a problem banner when the type cannot be read', async () => {
    const { host } = await setup('/Task', {
      describe: () => throwError(() => ({ status: 500, title: 'boom', violations: [], issues: [] })),
    });
    expect(host.querySelector('sq-problem-banner')).not.toBeNull();
    expect(host.querySelector('sq-rule-diagram')).toBeNull();
  });

  it('says the type has no state machine yet, with a link to edit it as Turtle', async () => {
    const { host } = await setup('/Subtask', {
      describe: () => of(detail(SUBTASK, 'Subtask', null)),
    });
    expect(host.textContent).toContain('This type has no state machine yet.');
    expect(host.querySelector('a[href="/ontology/raw?view=code"]')?.textContent).toContain(
      'Edit as Turtle',
    );
    expect(host.querySelector('sq-rule-diagram')).toBeNull();
  });

  it('?view=rules shows the reading view and keeps the chosen transition', async () => {
    const { harness, host, router } = await setup('/Task?transition=autoClose');
    expect(host.querySelector('sq-rule-sentences')).toBeNull();

    byText<HTMLAnchorElement>(host, 'a', 'Read all rules').click();
    await settle(harness);
    expect(host.querySelector('sq-rule-sentences')).not.toBeNull();
    expect(host.querySelector('sq-rule-diagram')).toBeNull();
    expect(router.url).toContain('view=rules');
    expect(router.url).toContain('transition=autoClose');

    byText<HTMLAnchorElement>(host, 'a', 'Editor').click();
    await settle(harness);
    expect(host.querySelector('sq-rule-diagram')).not.toBeNull();
    expect(router.url).not.toContain('view=');
    expect(router.url).toContain('transition=autoClose');
  });

  it('?transition= chooses that transition; otherwise the first one is chosen', async () => {
    const first = await setup('/Task');
    expect(selectedTransitions(first.host)).toEqual(['Start the task']);

    TestBed.resetTestingModule();
    const named = await setup('/Task?transition=autoClose');
    expect(selectedTransitions(named.host)).toEqual(['Auto Close']);
  });

  it('a pick is written to the transition parameter, so a later link to another one still selects it', async () => {
    const { harness, host, router } = await setup('/Task?transition=activate');
    byText<HTMLElement>(host, 'strong', 'Reopen').click();
    await settle(harness);
    expect(router.url).toContain('transition=reopen');
    expect(selectedTransitions(host)).toEqual(['Reopen']);

    byText<HTMLAnchorElement>(host, 'a', 'Read all rules').click();
    await settle(harness);
    host.querySelector<HTMLAnchorElement>('a[aria-label="Edit Start the task"]')?.click();
    await settle(harness);
    expect(router.url).toContain('transition=activate');
    expect(selectedTransitions(host)).toEqual(['Start the task']);
  });

  it('marks the rows the descriptor changed or does not have', async () => {
    const machine: StateMachineResponse = {
      ...TASK_MACHINE,
      transitions: TASK_MACHINE.transitions
        .filter((t) => t.name !== 'reopen')
        .map((t) => (t.name === 'expire_hold' ? { ...t, after: 'PT1H' } : t)),
    };
    const { host } = await setup('/Task', { describe: () => of(detail(TASK, 'Task', machine)) });
    expect(markOf(host, 'Expire Hold')).toBe('Changed');
    expect(markOf(host, 'Reopen')).toBe('New');
    expect(markOf(host, 'Auto Close')).toBeNull();
    expect(markOf(host, 'Start the task')).toBeNull();
  });

  it('shows the automation notice when the server runs no automation', async () => {
    const { host } = await setup('/Task', { settings: () => of(settings(false)) });
    expect(host.textContent).toContain('Automatic transitions do not run on this server.');
  });

  it('names the adapter, and shows no notice, when automation runs', async () => {
    const { host } = await setup('/Task', { settings: () => of(settings(true)) });
    expect(host.textContent).toContain('inprocess adapter');
    expect(host.textContent).not.toContain('do not run');
  });

  it('shows no automation notice when the settings cannot be read', async () => {
    const { host } = await setup('/Task', {
      settings: () => throwError(() => ({ status: 500, title: 'boom', violations: [], issues: [] })),
    });
    expect(host.textContent).not.toContain('do not run');
    expect(host.textContent).not.toContain('adapter');
  });

  it('reloads the type after an import', async () => {
    const { harness, describe: describeType } = await setup('/Task');
    expect(describeType).toHaveBeenCalledTimes(1);

    const session = harness.routeDebugElement!.injector.get(OntologySession);
    session.importSucceeded({} as OntologyImportResponse);
    await settle(harness);
    expect(describeType).toHaveBeenCalledTimes(2);
  });

  it('warns before leaving only while there are unsaved edits', async () => {
    const { harness, host } = await setup('/Task');
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    byText<HTMLButtonElement>(host, 'button', '+ New transition').click();
    await settle(harness);

    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it('the inspector shows the Try it and Runs tabs after the three editing tabs', async () => {
    const { host } = await setup('/Task');
    const tabs = [...host.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim());
    expect(tabs).toEqual(['Trigger', 'Condition', 'Actions', 'Try it', 'Runs']);
  });

  it('the condition tab shows the guard check, and the static hint is gone', async () => {
    const { harness, host } = await setup('/Task');
    byText<HTMLButtonElement>(host, '[role="tab"]', 'Condition').click();
    await settle(harness);
    expect(host.querySelector('sq-guard-check')).not.toBeNull();
    expect(host.textContent).not.toContain('Checked by the server when the transition runs.');
  });

  it('object counts reach the diagram, keyed by state IRI', async () => {
    const { host } = await setup('/Task', {
      summary: () => of({ ...EMPTY_SUMMARY, states: [{ state: 'Draft', objects: 3 }] }),
    });
    expect(host.querySelector('sq-rule-diagram')?.textContent).toContain('3 objects');
  });

  it('shows the automation notice once, also with the Runs tab open', async () => {
    const { harness, host } = await setup('/Task', { settings: () => of(settings(false)) });
    byText<HTMLButtonElement>(host, '[role="tab"]', 'Runs').click();
    await settle(harness);
    const notices = [...host.querySelectorAll('sq-notice')].filter((notice) =>
      notice.textContent?.includes('do not run'),
    );
    expect(notices).toHaveLength(1);
  });
});
