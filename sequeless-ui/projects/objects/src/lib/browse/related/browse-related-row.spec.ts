/*
 * Contract [OBJ-BROWSE-ROW] (browse/related/browse-related-row.ts, `SqBrowseRelatedRow`): one neighbourhood request per
 * row gives the outgoing and incoming blocks. A "more" link filters a list only for a single-valued relationship.
 */
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  BusinessObjectResponse,
  IncomingNeighbourhoodResponse,
  NeighbourhoodResponse,
  OutgoingNeighbourhoodResponse,
  PropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { ObjectsClient, TypesClient } from '@sequeless/core-api';
import { provideUiKit } from '@sequeless/ui-kit';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SqBrowseRelatedRow } from './browse-related-row';

const OWNER: OutgoingNeighbourhoodResponse = {
  relationship: 'owner',
  relationshipIri: 'urn:prop:owner',
  label: 'Owner',
  targetType: 'Person',
  maxCardinality: 1,
  total: 1,
  items: [{ id: 'a1', type: 'Person', label: 'Ann', state: null }],
};

const TASKS: IncomingNeighbourhoodResponse = {
  relationship: 'project',
  relationshipIri: 'urn:prop:project',
  sourceType: 'Task',
  label: 'Project',
  total: 2,
  complete: true,
  items: [
    { id: 't1', type: 'Task', label: 'Draft plan', state: 'Draft' },
    { id: 't2', type: 'Task', label: 'Review', state: null },
  ],
};

function response(overrides: Partial<NeighbourhoodResponse> = {}): NeighbourhoodResponse {
  return {
    object: { id: 'p1', type: 'Project', label: 'Launch', state: null },
    outgoing: [],
    incoming: [],
    ...overrides,
  };
}

function row(id: string): BusinessObjectResponse {
  return {
    id,
    type: 'Project',
    typeIri: 'urn:type:Project',
    version: 1,
    state: null,
    properties: {},
    audit: { createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' },
  };
}

function attribute(name: string): PropertyResponse {
  return {
    kind: 'attribute',
    iri: `urn:prop:${name}`,
    name,
    label: name,
    order: 1,
    group: null,
    hidden: false,
    facet: false,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: 1,
    datatype: 'STRING',
    derivation: null,
  };
}

/** A Task type that points at a Project through `project`, and has a multi-valued `reviewers`. */
const SOURCE: TypeDetailResponse = {
  iri: 'urn:type:Task',
  name: 'Task',
  label: 'Task',
  abstract: false,
  superTypes: [],
  group: null,
  hidden: false,
  stateMachine: null,
  properties: [
    attribute('title'),
    {
      kind: 'relationship',
      iri: 'urn:prop:project',
      name: 'project',
      label: 'Project',
      order: 2,
      group: null,
      hidden: false,
      facet: false,
      indexed: false,
      searchable: false,
      readOnly: false,
      cardinalityMin: 0,
      cardinalityMax: 1,
      targetTypeIri: 'urn:type:Project',
      inverseIri: null,
      transitive: false,
      derivation: null,
    },
    {
      kind: 'relationship',
      iri: 'urn:prop:reviewers',
      name: 'reviewers',
      label: 'Reviewers',
      order: 3,
      group: null,
      hidden: false,
      facet: false,
      indexed: false,
      searchable: false,
      readOnly: false,
      cardinalityMin: 0,
      cardinalityMax: null,
      targetTypeIri: 'urn:type:Person',
      inverseIri: null,
      transitive: false,
      derivation: null,
    },
  ],
};

function setup(answer: Observable<NeighbourhoodResponse>, sourceOf: () => TypeDetailResponse = () => SOURCE) {
  const neighbourhood = vi.fn(() => answer);
  const describeType = vi.fn(() => of(sourceOf()));
  TestBed.configureTestingModule({
    providers: [
      provideUiKit(),
      provideRouter([]),
      { provide: ObjectsClient, useValue: { neighbourhood } },
      { provide: TypesClient, useValue: { describe: describeType } },
    ],
  });
  return { neighbourhood, describeType };
}

function render(target: BusinessObjectResponse) {
  const fixture = TestBed.createComponent(SqBrowseRelatedRow);
  fixture.componentRef.setInput('row', target);
  fixture.componentRef.setInput('typeName', 'Project');
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }): Promise<void> {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

describe('SqBrowseRelatedRow', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('calls neighbourhood once per row', async () => {
    const { neighbourhood } = setup(of(response({ outgoing: [OWNER] })));
    const target = row('p1');

    const first = render(target);
    await settle(first.fixture);
    first.fixture.destroy();
    const second = render(target);
    await settle(second.fixture);

    expect(neighbourhood).toHaveBeenCalledTimes(1);
    expect(neighbourhood).toHaveBeenCalledWith('Project', 'p1', { limit: 6 });
  });

  it('renders outgoing and incoming blocks', async () => {
    setup(of(response({ outgoing: [OWNER], incoming: [TASKS] })));
    const { fixture, host } = render(row('p1'));
    await settle(fixture);

    const headings = [...host.querySelectorAll('h5')].map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Owner', '2 Task point here']);
    expect(host.querySelector('a[href="/objects/Person/a1"]')?.textContent).toContain('Ann');
    expect(host.querySelector('span.sq-badge')?.textContent?.trim()).toBe('Draft');
    expect([...host.querySelectorAll('a')].map((a) => a.textContent?.trim())).toContain(
      'Other Project of this Person',
    );
  });

  it('links to the filtered list only for a single-valued source', async () => {
    const reviewers: IncomingNeighbourhoodResponse = {
      ...TASKS,
      relationship: 'reviewers',
      relationshipIri: 'urn:prop:reviewers',
      sourceType: 'Task',
      total: 8,
    };
    const owned: IncomingNeighbourhoodResponse = { ...TASKS, relationship: 'project', total: 8 };
    setup(of(response({ incoming: [owned, reviewers] })));
    const { fixture, host } = render(row('p1'));
    await settle(fixture);

    const links = [...host.querySelectorAll<HTMLAnchorElement>('a')].filter((a) => a.textContent?.includes('more'));
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toContain('filter%5Bproject%5D%5Beq%5D=p1');
    expect(host.textContent).toContain('+ 6 more');
  });

  it('shows a number when complete is false', async () => {
    setup(of(response({ incoming: [{ ...TASKS, total: 12, complete: false }] })));
    const { fixture, host } = render(row('p1'));
    await settle(fixture);

    expect(host.querySelector('h5')?.textContent).toContain('12 Task point here');
    expect(host.textContent).toContain('counted over a part of the objects');
  });

  it('failure shows the block message', async () => {
    setup(throwError(() => ({ slug: 'boom' })));
    const { fixture, host } = render(row('p1'));
    await settle(fixture);

    expect(host.querySelector('sq-notice')?.textContent).toContain('Related objects could not be read.');
  });
});
