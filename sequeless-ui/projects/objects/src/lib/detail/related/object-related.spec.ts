/*
 * Contract [U-OBJ-2] (detail/related/object-related.ts, `SqObjectRelated`): one neighbourhood call per object id, a list
 * and a graph of the same content, derived values written to the store, and a failure that never blocks the page.
 */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import type {
  IncomingNeighbourhoodResponse,
  NeighbourhoodResponse,
  NeighbourObjectResponse,
  OutgoingNeighbourhoodResponse,
  PropertyResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { ObjectsClient, TypesClient } from '@sequeless/core-api';
import { provideUiKit } from '@sequeless/ui-kit';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ObjectDetailStore } from '../object-detail.store';
import { SqObjectRelatedGraph } from './object-related-graph';
import { SqObjectRelated } from './object-related';

const OBJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';
const OTHER_ID = '7c1d2e3f-0000-4000-8000-000000000002';
const DERIVED_SENTENCE = 'Empty on this object; found from the other side of the relationship.';

interface RelationshipFields {
  readonly name: string;
  readonly iri: string;
  readonly targetTypeIri?: string;
  readonly inverseIri?: string;
  readonly cardinalityMax?: number | null;
}

function relationship(fields: RelationshipFields): RelationshipPropertyResponse {
  return {
    kind: 'relationship',
    iri: fields.iri,
    name: fields.name,
    label: fields.name,
    order: 0,
    group: null,
    hidden: false,
    facet: false,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: fields.cardinalityMax ?? null,
    targetTypeIri: fields.targetTypeIri ?? '',
    inverseIri: fields.inverseIri ?? null,
    transitive: false,
    derivation: null,
  };
}

function typeDetail(name: string, properties: PropertyResponse[]): TypeDetailResponse {
  return {
    iri: `iri:${name}`,
    name,
    label: name,
    abstract: false,
    superTypes: [],
    group: null,
    hidden: false,
    properties,
    stateMachine: null,
  };
}

/** Project owned by one Person; its `owner` is single-valued. */
const PROJECT = typeDetail('Project', [
  relationship({ name: 'owner', iri: 'iri:Project/owner', targetTypeIri: 'iri:Person', cardinalityMax: 1 }),
]);
/** The same Project with a `tasks` relationship whose inverse is Task.project. */
const PROJECT_WITH_TASKS = typeDetail('Project', [
  ...PROJECT.properties,
  relationship({ name: 'tasks', iri: 'iri:Project/tasks', targetTypeIri: 'iri:Task', inverseIri: 'iri:Task/project' }),
]);
const PERSON = typeDetail('Person', []);

/** Task whose `project` is single-valued (`cardinalityMax` 1) or multi-valued (null). */
function task(cardinalityMax: number | null): TypeDetailResponse {
  return typeDetail('Task', [
    relationship({
      name: 'project',
      iri: 'iri:Task/project',
      targetTypeIri: 'iri:Project',
      inverseIri: 'iri:Project/tasks',
      cardinalityMax,
    }),
  ]);
}

const APOLLO = { id: OBJECT_ID, type: 'Project', label: 'Apollo', state: 'Open' };
const OWNER: OutgoingNeighbourhoodResponse = {
  relationship: 'owner',
  relationshipIri: 'iri:Project/owner',
  label: 'Owner',
  targetType: 'Person',
  maxCardinality: 1,
  total: 1,
  items: [{ id: 'p-1', type: 'Person', label: 'Ada', state: null }],
};
const TASK_ITEMS: readonly NeighbourObjectResponse[] = [
  { id: 't-1', type: 'Task', label: 'Write spec', state: 'Done' },
  { id: 't-2', type: 'Task', label: 'Review', state: null },
];

function tasksIn(total: number, items: readonly NeighbourObjectResponse[]): IncomingNeighbourhoodResponse {
  return {
    relationship: 'project',
    relationshipIri: 'iri:Task/project',
    sourceType: 'Task',
    label: 'Tasks',
    total,
    complete: true,
    items,
  };
}

/** The object has an owner, and five tasks point to it of which two are shown. */
const ANSWER: NeighbourhoodResponse = {
  object: APOLLO,
  outgoing: [OWNER],
  incoming: [tasksIn(5, TASK_ITEMS)],
};

const TYPES: Record<string, TypeDetailResponse> = {
  Project: PROJECT,
  Task: task(1),
  Person: PERSON,
};

interface SetupOptions {
  readonly answer?: NeighbourhoodResponse;
  readonly types?: Record<string, TypeDetailResponse>;
}

function setup(options: SetupOptions = {}) {
  const described = options.types ?? TYPES;
  const objects = { neighbourhood: vi.fn(() => of(options.answer ?? ANSWER)) };
  const types = {
    describe: vi.fn((name: string) =>
      name in described ? of(described[name]) : throwError(() => new Error(`no type ${name}`)),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideUiKit(),
      { provide: ObjectsClient, useValue: objects },
      { provide: TypesClient, useValue: types },
      ObjectDetailStore,
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(SqObjectRelated);
  fixture.componentRef.setInput('typeName', 'Project');
  fixture.componentRef.setInput('objectId', OBJECT_ID);
  return { fixture, objects, types, navigate, store: TestBed.inject(ObjectDetailStore) };
}

/** Runs the effect, lets the answer and the type descriptions arrive, and renders the result. */
async function settle(fixture: ComponentFixture<SqObjectRelated>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

function host(ctx: ReturnType<typeof setup>): HTMLElement {
  return ctx.fixture.nativeElement as HTMLElement;
}

/** The decoded href, so the bracketed filter keys read as they are written in the query. */
function decodedHref(anchor: Element): string {
  return decodeURIComponent(anchor.getAttribute('href') ?? '');
}

describe('SqObjectRelated', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('calls neighbourhood once per object id', async () => {
    const ctx = setup();

    await settle(ctx.fixture);
    await settle(ctx.fixture);

    expect(ctx.objects.neighbourhood).toHaveBeenCalledTimes(1);
    expect(ctx.objects.neighbourhood).toHaveBeenCalledWith('Project', OBJECT_ID, { limit: 12 });
  });

  it('calls it again when the id changes', async () => {
    const ctx = setup();
    await settle(ctx.fixture);

    ctx.fixture.componentRef.setInput('objectId', OTHER_ID);
    await settle(ctx.fixture);

    expect(ctx.objects.neighbourhood).toHaveBeenCalledTimes(2);
    expect(ctx.objects.neighbourhood).toHaveBeenLastCalledWith('Project', OTHER_ID, { limit: 12 });
  });

  it('renders a list item per entry with its state', async () => {
    const ctx = setup();
    await settle(ctx.fixture);

    const first = host(ctx).querySelector('a[href="/objects/Task/t-1"]');
    expect(first?.textContent).toContain('Write spec');
    expect(first?.closest('li')?.querySelector('.sq-badge')?.textContent?.trim()).toBe('Done');
    expect(host(ctx).querySelectorAll('a[href^="/objects/Task/t-"]')).toHaveLength(2);
    expect(host(ctx).querySelector('a[href="/objects/Person/p-1"]')).not.toBeNull();
  });

  it('plus-more link for a single-valued incoming group', async () => {
    const ctx = setup();
    await settle(ctx.fixture);

    const more = host(ctx).querySelector('li.rest a') as HTMLAnchorElement;
    expect(more.textContent).toContain('+ 3 more');
    expect(decodedHref(more)).toBe(`/objects/Task?filter[project][eq]=${OBJECT_ID}`);
  });

  it('plain text for a multi-valued one', async () => {
    const ctx = setup({ types: { Project: PROJECT, Task: task(null), Person: PERSON } });
    await settle(ctx.fixture);

    const rest = host(ctx).querySelector('li.rest') as HTMLElement;
    expect(rest.textContent).toContain('+ 3 more');
    expect(rest.querySelector('a')).toBeNull();
  });

  it('writes derived values to the store', async () => {
    const ctx = setup({
      answer: { object: APOLLO, outgoing: [], incoming: [tasksIn(1, [TASK_ITEMS[0]])] },
      types: { Project: PROJECT_WITH_TASKS, Task: task(null), Person: PERSON },
    });
    await settle(ctx.fixture);

    expect(ctx.store.derived()).toEqual({
      tasks: [{ id: 't-1', type: 'Task', label: 'Write spec' }],
    });
    expect(host(ctx).textContent).toContain(DERIVED_SENTENCE);
  });

  it('shows the failure message and Retry', async () => {
    const ctx = setup();
    ctx.objects.neighbourhood.mockReturnValueOnce(throwError(() => new Error('offline')));
    await settle(ctx.fixture);

    expect(host(ctx).textContent).toContain('Related objects could not be read.');
    expect(ctx.store.derived()).toEqual({});

    const retry = host(ctx).querySelector('button[data-action="retry"]') as HTMLButtonElement;
    retry.click();
    await settle(ctx.fixture);

    expect(ctx.objects.neighbourhood).toHaveBeenCalledTimes(2);
    expect(host(ctx).textContent).not.toContain('Related objects could not be read.');
    expect(host(ctx).querySelector('a[href="/objects/Task/t-1"]')).not.toBeNull();
  });

  it('graph is closed on a narrow viewport', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    const ctx = setup();
    await settle(ctx.fixture);

    const graph = host(ctx).querySelector('details.graph') as HTMLDetailsElement;
    expect(graph.hasAttribute('open')).toBe(false);
  });

  it('graph is open on a wide viewport', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const ctx = setup();
    await settle(ctx.fixture);

    const graph = host(ctx).querySelector('details.graph') as HTMLDetailsElement;
    expect(graph.hasAttribute('open')).toBe(true);
  });

  it('a node opens the object', async () => {
    const ctx = setup();
    await settle(ctx.fixture);

    const graph = ctx.fixture.debugElement.query(By.directive(SqObjectRelatedGraph));
    graph.triggerEventHandler('pick', { kind: 'object', type: 'Task', id: 't-1' });

    expect(ctx.navigate).toHaveBeenCalledWith(['/objects', 'Task', 't-1']);
  });

  it('a more node opens the filtered list', async () => {
    const ctx = setup();
    await settle(ctx.fixture);
    const more = { typeName: 'Task', filterName: 'project', objectId: OBJECT_ID };

    const graph = ctx.fixture.debugElement.query(By.directive(SqObjectRelatedGraph));
    graph.triggerEventHandler('pick', { kind: 'more', more });

    expect(ctx.navigate).toHaveBeenCalledWith(['/objects', 'Task'], {
      queryParams: { 'filter[project][eq]': OBJECT_ID },
    });
  });
});
