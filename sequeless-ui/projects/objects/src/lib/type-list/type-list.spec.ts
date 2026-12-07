/**
 * Contract [OBJ-TYPELIST] (lib/type-list/type-list.ts, `SqTypeList`): the landing page of /objects.
 * One card per concrete type, sorted by label.
 * Each card shows its object count from one size-1 browse.
 * With a facet that is not hidden and not a relationship, it also shows the top four buckets of that facet.
 * Abstract types are left out and named in a footnote.
 * A failed list shows the problem banner; a failed type says "not available" on its own card only.
 */
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import type {
  ApiError,
  AttributePropertyResponse,
  BrowseQueryState,
  FacetBucketResponse,
  PropertyResponse,
  QueryResultResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
  TypeSummaryResponse,
} from '@sequeless/core-api';
import { ObjectsClient, TypesClient } from '@sequeless/core-api';
import { provideUiKit } from '@sequeless/ui-kit';
import { NEVER, of, throwError, type Observable } from 'rxjs';

import { SqTypeList } from './type-list';

function summary(name: string, label: string, isAbstract = false): TypeSummaryResponse {
  return { iri: `urn:type:${name}`, name, label, abstract: isAbstract, superTypes: [] };
}

const TYPES: TypeSummaryResponse[] = [
  summary('Task', 'Task'),
  summary('Thing', 'Abstract Thing', true),
  summary('Project', 'Project'),
  summary('Milestone', 'Milestone'),
];

function detail(name: string, properties: PropertyResponse[] = []): TypeDetailResponse {
  return {
    iri: `urn:type:${name}`,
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

function attribute(name: string, overrides: Partial<AttributePropertyResponse> = {}): AttributePropertyResponse {
  return {
    kind: 'attribute',
    iri: `urn:prop:${name}`,
    name,
    label: name,
    order: 1,
    group: null,
    hidden: false,
    facet: true,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: 1,
    datatype: 'STRING',
    derivation: null,
    ...overrides,
  };
}

function relationship(name: string): RelationshipPropertyResponse {
  return {
    kind: 'relationship',
    iri: `urn:prop:${name}`,
    name,
    label: name,
    order: 2,
    group: null,
    hidden: false,
    facet: true,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: null,
    targetTypeIri: 'urn:type:Task',
    inverseIri: null,
    transitive: false,
    derivation: null,
  };
}

function page(totalItems: number, facets: Record<string, FacetBucketResponse[]> = {}): QueryResultResponse {
  return { items: [], page: 0, size: 1, totalItems, totalPages: totalItems, facets };
}

interface Overrides {
  types?: TypeSummaryResponse[];
  list?: Observable<TypeSummaryResponse[]>;
  describe?: (name: string) => Observable<TypeDetailResponse>;
  browse?: (name: string, state: BrowseQueryState) => Observable<QueryResultResponse>;
}

async function setup(overrides: Overrides = {}) {
  const listTypes = vi.fn(() => overrides.list ?? of(overrides.types ?? TYPES));
  const describeType = vi.fn((name: string) => (overrides.describe ?? ((n: string) => of(detail(n))))(name));
  const browseType = vi.fn((name: string, state: BrowseQueryState) =>
    (overrides.browse ?? (() => of(page(0))))(name, state),
  );

  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideUiKit(),
      provideNoopAnimations(),
      { provide: TypesClient, useValue: { list: listTypes, describe: describeType } },
      { provide: ObjectsClient, useValue: { browse: browseType } },
    ],
  });

  const fixture = TestBed.createComponent(SqTypeList);
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r));
  fixture.detectChanges();
  return { host: fixture.nativeElement as HTMLElement, browseType, describeType };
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

/** The text of the count cell of a card. */
function countOf(host: HTMLElement, label: string): string {
  return cardFor(host, label).querySelector('dd')?.textContent?.trim() ?? '';
}

function titles(host: HTMLElement): string[] {
  return [...host.querySelectorAll('article h3')].map((h) => h.textContent?.trim() ?? '');
}

describe('SqTypeList', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('lists non-abstract types sorted by label', async () => {
    const { host } = await setup();

    expect(titles(host)).toEqual(['Milestone', 'Project', 'Task']);
  });

  it('hides abstract types', async () => {
    const { host } = await setup();

    expect(titles(host)).not.toContain('Abstract Thing');
    expect(host.querySelector('p.foot')?.textContent ?? '').toContain('Abstract Thing');
  });

  it('links each title, Browse and New to the type', async () => {
    const { host } = await setup();

    for (const name of ['Milestone', 'Project', 'Task']) {
      const hrefs = [...cardFor(host, name).querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');

      expect(hrefs).toHaveLength(3);
      expect(hrefs[0].endsWith(`/objects/${name}`)).toBe(true);
      expect(hrefs[1].endsWith(`/objects/${name}`)).toBe(true);
      expect(hrefs[2].endsWith(`/objects/${name}/new`)).toBe(true);
    }
  });

  it('shows an empty-state message when there are no types', async () => {
    const { host } = await setup({ types: [] });

    expect(host.querySelectorAll('article')).toHaveLength(0);
    expect(host.textContent ?? '').toContain('No types available.');
    expect(host.querySelector('h1')?.textContent?.trim()).toBe('Objects');
  });

  it('shows Loading… until the list arrives', async () => {
    const { host } = await setup({ list: NEVER });

    expect(host.textContent ?? '').toContain('Loading…');
    expect(host.querySelectorAll('article')).toHaveLength(0);
  });

  it('shows the object count from totalItems', async () => {
    const { host } = await setup({
      browse: (name) => of(page(name === 'Project' ? 42 : 3)),
    });

    expect(countOf(host, 'Project')).toBe('42');
    expect(countOf(host, 'Task')).toBe('3');
  });

  it('shows the top four buckets of the first non-relationship facet and + N more', async () => {
    const buckets: FacetBucketResponse[] = [
      { value: 'Open', count: 2 },
      { value: 'Done', count: 9 },
      { value: 'Hold', count: 5 },
      { value: 'Idle', count: 1 },
      { value: 'Late', count: 4 },
      { value: 'Gone', count: 0 },
    ];
    const { host } = await setup({
      describe: (name) => of(detail(name, [attribute('status', { label: 'Status' })])),
      browse: () => of(page(20, { status: buckets })),
    });

    const items = [...cardFor(host, 'Project').querySelectorAll('ul.sq-tags li')].map(
      (li) => li.textContent?.trim(),
    );

    expect(items).toEqual(['By status', 'Done 9', 'Hold 5', 'Late 4', 'Open 2', '+ 2 more']);
  });

  it('skips a relationship facet', async () => {
    const { host, browseType } = await setup({
      describe: (name) => of(detail(name, [relationship('owner'), attribute('status', { label: 'Status' })])),
      browse: () => of(page(4, { status: [{ value: 'Open', count: 4 }] })),
    });

    expect(browseType).toHaveBeenCalledWith('Project', expect.objectContaining({ facets: ['status'] }));
    expect(cardFor(host, 'Project').querySelector('ul.sq-tags')?.getAttribute('aria-label')).toBe('By Status');
  });

  it('asks for facets only when the type has a facet', async () => {
    const { host, browseType } = await setup({
      describe: (name) => of(detail(name, [attribute('title', { facet: false })])),
      browse: () => of(page(1)),
    });

    expect(browseType).toHaveBeenCalledWith('Project', expect.objectContaining({ facets: [] }));
    expect(cardFor(host, 'Project').querySelector('ul.sq-tags')).toBeNull();
  });

  it('skips a hidden facet', async () => {
    const { host, browseType } = await setup({
      describe: (name) => of(detail(name, [attribute('secret', { hidden: true })])),
      browse: () => of(page(1)),
    });

    expect(browseType).toHaveBeenCalledWith('Project', expect.objectContaining({ facets: [] }));
    expect(cardFor(host, 'Project').querySelector('ul.sq-tags')).toBeNull();
  });

  it('shows not available when a count fails', async () => {
    const { host } = await setup({
      browse: (name) => (name === 'Project' ? throwError(() => ({ status: 500 })) : of(page(5))),
    });

    expect(countOf(host, 'Project')).toBe('not available');
    expect(countOf(host, 'Task')).toBe('5');
    expect(countOf(host, 'Milestone')).toBe('5');
  });

  it('a failed type says not available while the others show', async () => {
    const { host } = await setup({
      describe: (name) => (name === 'Task' ? throwError(() => ({ status: 500 })) : of(detail(name))),
      browse: () => of(page(2)),
    });

    expect(countOf(host, 'Task')).toBe('not available');
    expect(countOf(host, 'Project')).toBe('2');
  });

  it('a slow type does not hold up the other cards', async () => {
    // Milestone sorts first, so a fill that waits for each type in turn would never reach the others.
    const { host } = await setup({
      describe: (name) => (name === 'Milestone' ? NEVER : of(detail(name))),
      browse: () => of(page(6)),
    });

    expect(countOf(host, 'Milestone')).toBe('…');
    expect(countOf(host, 'Project')).toBe('6');
    expect(countOf(host, 'Task')).toBe('6');
  });

  it('fills at most six types at once', async () => {
    const many = Array.from({ length: 8 }, (_, i) => summary(`Type${i}`, `Type ${i}`));
    const { describeType } = await setup({ types: many, describe: () => NEVER });

    expect(describeType).toHaveBeenCalledTimes(6);
  });

  it('shows the problem banner when the list fails', async () => {
    const failure = {
      status: 500,
      kind: 'problem',
      title: 'Server error',
      detail: null,
      slug: null,
      signalName: null,
      violations: [],
      issues: [],
    } as unknown as ApiError;

    const { host } = await setup({ list: throwError(() => failure) });

    expect(host.querySelector('[role="alert"]')?.textContent ?? '').toContain('Server error');
    expect(host.textContent ?? '').toContain('The list of types could not be read.');
    expect(host.querySelectorAll('article')).toHaveLength(0);
  });
});
