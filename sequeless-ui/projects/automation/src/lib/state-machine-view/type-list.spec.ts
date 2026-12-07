/**
 * Contract [AUT-TYPELIST] (lib/state-machine-view/type-list.ts, `SqAutomationTypeList`): the landing page of /automation.
 * One card per concrete type that has a state machine, sorted by label, with its states in order and its transition counts.
 * Concrete types without a state machine, or whose description cannot be read, sit under "Types without rules".
 * A failed type list shows the problem banner.
 */
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import type {
  StateMachineResponse,
  TransitionSummaryResponse,
  TypeDetailResponse,
  TypeSummaryResponse,
} from '@sequeless/core-api';
import { TypesClient } from '@sequeless/core-api';
import { NEVER, of, throwError, type Observable } from 'rxjs';

import { SqAutomationTypeList } from './type-list';

function summary(name: string, label: string, isAbstract = false): TypeSummaryResponse {
  return { iri: `urn:type:${name}`, name, label, abstract: isAbstract, superTypes: [] };
}

function detail(name: string, label: string, stateMachine: StateMachineResponse | null = null): TypeDetailResponse {
  return {
    iri: `urn:type:${name}`,
    name,
    label,
    abstract: false,
    superTypes: [],
    group: null,
    hidden: false,
    properties: [],
    stateMachine,
  };
}

function transition(
  name: string,
  trigger: TransitionSummaryResponse['trigger'],
  hasGuard = false,
): TransitionSummaryResponse {
  return { name, from: 'Draft', to: 'Open', hasGuard, trigger, after: null, signalName: null, watch: [] };
}

/** Three states, listed out of order; four transitions: two by a person, two automatic, one with a condition. */
const ORDER_MACHINE: StateMachineResponse = {
  iri: 'urn:sm:Order',
  states: [
    { iri: 'urn:state:Done', name: 'Done', label: 'Done', displayOrder: 3 },
    { iri: 'urn:state:Draft', name: 'Draft', label: 'Draft', displayOrder: 1 },
    { iri: 'urn:state:Open', name: 'Open', label: 'Open', displayOrder: 2 },
  ],
  initialState: 'Draft',
  transitions: [
    transition('submit', 'USER_ACTION', true),
    transition('approve', 'USER_ACTION'),
    transition('expire', 'TIMER'),
    transition('settle', 'ON_CHANGE'),
  ],
};

const TYPES: TypeSummaryResponse[] = [
  summary('Task', 'Task'),
  summary('Thing', 'Thing', true),
  summary('Order', 'Order'),
];

interface Options {
  types?: TypeSummaryResponse[];
  list?: Observable<TypeSummaryResponse[]>;
  details?: Record<string, TypeDetailResponse>;
  failDescribe?: string[];
}

async function setup(options: Options = {}) {
  const listTypes = vi.fn(() => options.list ?? of(options.types ?? TYPES));
  const describeType = vi.fn((name: string) => {
    if (options.failDescribe?.includes(name)) {
      return throwError(() => ({ status: 500, title: 'boom', violations: [], issues: [] }));
    }
    return of(options.details?.[name] ?? detail(name, name));
  });

  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideNoopAnimations(),
      { provide: TypesClient, useValue: { list: listTypes, describe: describeType } },
    ],
  });
  const fixture = TestBed.createComponent(SqAutomationTypeList);
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r));
  fixture.detectChanges();
  return { host: fixture.nativeElement as HTMLElement, describeType };
}

/** The card whose title is `label`. */
function cardFor(host: HTMLElement, label: string): HTMLElement {
  const card = [...host.querySelectorAll<HTMLElement>('article')].find(
    (article) => article.querySelector('h3')?.textContent?.trim() === label,
  );
  if (!card) {
    throw new Error(`no card titled ${label}`);
  }
  return card;
}

function titles(host: HTMLElement): string[] {
  return [...host.querySelectorAll('article h3')].map((h) => h.textContent?.trim() ?? '');
}

describe('SqAutomationTypeList', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('lists types with a state machine as cards, sorted by label', async () => {
    const { host, describeType } = await setup({
      types: [summary('Task', 'Task'), summary('Thing', 'Thing', true), summary('Order', 'Order'), summary('Invoice', 'Invoice')],
      details: {
        Order: detail('Order', 'Order', ORDER_MACHINE),
        Invoice: detail('Invoice', 'Invoice', ORDER_MACHINE),
      },
    });

    const links = [...host.querySelectorAll('a[data-type]')];
    expect(links.map((a) => a.getAttribute('data-type'))).toEqual(['Invoice', 'Order']);
    expect(
      links.map((a) => a.getAttribute('href')?.endsWith(`/automation/${a.getAttribute('data-type')}`)),
    ).toEqual([true, true]);
    expect(titles(host)).not.toContain('Thing');
    expect(describeType).not.toHaveBeenCalledWith('Thing');
  });

  it('shows states, transition counts and the initial state', async () => {
    const { host } = await setup({ details: { Order: detail('Order', 'Order', ORDER_MACHINE) } });
    const card = cardFor(host, 'Order');

    const stats = [...card.querySelectorAll('dl.sq-stats dd')].map((dd) => dd.textContent?.trim());
    expect(stats).toEqual(['3', '4', '2', '2']);

    const strip = [...card.querySelectorAll('ol[aria-label="States in order"] li')].map((li) => li.textContent?.trim());
    expect(strip).toEqual(['Draft', '→', 'Open', '→', 'Done']);
    expect(card.querySelector('li.brand')?.textContent?.trim()).toBe('Draft');
    expect(card.querySelector('li.brand')?.getAttribute('title')).toBe('Where a new object starts');

    const line = card.querySelector('p.sq-line')?.textContent ?? '';
    expect(line).toContain('New objects start in Draft.');
    expect(line).toContain('1 of the 4 transitions has a condition.');
  });

  it('says when no transition has a condition', async () => {
    const plain: StateMachineResponse = {
      ...ORDER_MACHINE,
      transitions: [transition('approve', 'USER_ACTION'), transition('expire', 'TIMER')],
    };
    const { host } = await setup({ details: { Order: detail('Order', 'Order', plain) } });

    expect(cardFor(host, 'Order').querySelector('p.sq-line')?.textContent).toContain('No transition has a condition.');
  });

  it('counts conditions in the plural when more than one transition has one', async () => {
    const twoGuarded: StateMachineResponse = {
      ...ORDER_MACHINE,
      transitions: [
        transition('submit', 'USER_ACTION', true),
        transition('settle', 'ON_CHANGE', true),
        transition('approve', 'USER_ACTION'),
        transition('expire', 'TIMER'),
      ],
    };
    const { host } = await setup({ details: { Order: detail('Order', 'Order', twoGuarded) } });

    expect(cardFor(host, 'Order').querySelector('p.sq-line')?.textContent).toContain(
      '2 of the 4 transitions have a condition.',
    );
  });

  it('omits "Types without rules" when every type has a state machine', async () => {
    const { host } = await setup({
      types: [summary('Order', 'Order')],
      details: { Order: detail('Order', 'Order', ORDER_MACHINE) },
    });

    expect(host.textContent ?? '').not.toContain('Types without rules');
  });

  it('lists types without a state machine under "Types without rules"', async () => {
    const { host } = await setup({ types: [summary('Task', 'Task')], details: {} });

    const heading = [...host.querySelectorAll('h2')].find((h) => h.textContent?.trim() === 'Types without rules');
    expect(heading).toBeDefined();
    expect(cardFor(host, 'Task').querySelector('p.sq-line')?.textContent?.trim()).toBe('No state machine.');
    const turtle = [...host.querySelectorAll('a')].find((a) => a.textContent?.trim() === 'Edit as Turtle');
    expect(turtle?.getAttribute('href')).toMatch(/\/ontology\/raw\?view=code$/);
  });

  it('says so when no type has a state machine', async () => {
    const { host } = await setup({ types: [summary('Task', 'Task')], details: {} });

    expect(host.textContent ?? '').toContain('No type has a state machine yet.');
  });

  it('says when there are no types', async () => {
    const { host } = await setup({ types: [] });

    expect(host.querySelectorAll('article')).toHaveLength(0);
    expect(host.textContent ?? '').toContain('No types available.');
  });

  it('shows Loading… until the list arrives', async () => {
    const { host } = await setup({ list: NEVER });

    expect(host.textContent ?? '').toContain('Loading…');
  });

  it('shows a problem banner when the type list fails', async () => {
    const { host } = await setup({
      list: throwError(() => ({ status: 500, kind: 'problem', title: 'boom', detail: null, violations: [], issues: [] })),
    });

    expect(host.querySelector('sq-problem-banner')).not.toBeNull();
    expect(host.querySelector('[role="alert"]')?.textContent ?? '').toContain('boom');
    expect(host.querySelectorAll('article')).toHaveLength(0);
  });

  it('keeps the other cards when one describe fails', async () => {
    const { host } = await setup({
      types: [summary('Task', 'Task'), summary('Order', 'Order')],
      details: { Order: detail('Order', 'Order', ORDER_MACHINE) },
      failDescribe: ['Task'],
    });

    expect(cardFor(host, 'Order').querySelector('dl.sq-stats')).not.toBeNull();
    expect(cardFor(host, 'Task').querySelector('p.sq-line')?.textContent?.trim()).toBe('Could not be read.');
  });
});
