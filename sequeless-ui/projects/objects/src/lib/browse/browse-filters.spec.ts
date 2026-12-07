/*
 * Contract [OBJ-FILTERS] (browse/browse-filters.ts, `SqBrowseFilters`): the Filters menu offers each filterable
 * property with the control its operators allow. A facet bucket toggles the id a clause uses. Each change emits the
 * whole list of clauses.
 */
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type { FilterClause, PropertyResponse } from '@sequeless/core-api';
import { ObjectsClient } from '@sequeless/core-api';
import { provideUiKit, RELATIONSHIP_LOOKUP } from '@sequeless/ui-kit';
import { of } from 'rxjs';

import { SqBrowseFilters } from './browse-filters';

function property(overrides: Record<string, unknown>): PropertyResponse {
  return {
    kind: 'attribute',
    iri: 'urn:prop:x',
    name: 'x',
    label: 'X',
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
    filterable: true,
    operators: ['eq'],
    ...overrides,
  } as PropertyResponse;
}

function setup(properties: PropertyResponse[], filters: FilterClause[] = []) {
  TestBed.configureTestingModule({
    providers: [
      provideUiKit(),
      provideNoopAnimations(),
      {
        provide: ObjectsClient,
        useValue: { range: () => of({ property: 'x', min: '1', max: '900', approximate: false }), suggestions: () => of({ property: 'x', approximate: false, items: [] }) },
      },
      { provide: RELATIONSHIP_LOOKUP, useValue: { search: () => of([]), targetType: () => of(null) } },
    ],
  });
  const fixture = TestBed.createComponent(SqBrowseFilters);
  fixture.componentRef.setInput('type', 'Project');
  fixture.componentRef.setInput('properties', properties);
  fixture.componentRef.setInput('filters', filters);
  fixture.componentRef.setInput('facets', { status: [{ value: 'Open', id: 'urn:s:open', count: 3 }] });
  fixture.detectChanges();
  const emitted: FilterClause[][] = [];
  fixture.componentInstance.filtersChange.subscribe((clauses) => emitted.push([...clauses]));
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, host, emitted };
}

describe('SqBrowseFilters', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('a property without filterable is not offered', () => {
    const { host } = setup([
      property({ name: 'title', label: 'Title' }),
      property({ name: 'secret', label: 'Secret', filterable: false }),
    ]);

    const headings = [...host.querySelectorAll('section h4')].map((h) => h.textContent?.trim());
    expect(headings.some((h) => h?.startsWith('Title'))).toBe(true);
    expect(headings.some((h) => h?.startsWith('Secret'))).toBe(false);
  });

  it('operators decide the control: contains for a string, bounds for an ordered value, Yes or No for a boolean', () => {
    const { host } = setup([
      property({ name: 'title', label: 'Title', operators: ['eq', 'contains'] }),
      property({ name: 'amount', label: 'Amount', datatype: 'INTEGER', operators: ['eq', 'gte', 'lte'] }),
      property({ name: 'done', label: 'Done', datatype: 'BOOLEAN', operators: ['eq'] }),
    ]);

    expect(host.querySelector('input[placeholder="contains…"]')).not.toBeNull();
    expect(host.querySelectorAll('input[aria-label="Amount from"], input[aria-label="Amount to"]').length).toBe(2);
    expect(host.querySelector('select[aria-label="Done"]')).not.toBeNull();
  });

  it('TIME and DURATION get equality only', () => {
    const { host } = setup([
      property({ name: 'at', label: 'At', datatype: 'TIME', operators: ['eq', 'isnull', 'notnull'] }),
    ]);

    expect(host.querySelector('input[placeholder="contains…"]')).toBeNull();
    expect(host.querySelector('input[aria-label="At"]')).not.toBeNull();
  });

  it('a facet bucket toggles the id a clause uses, as eq', () => {
    const { host, emitted } = setup([property({ name: 'status', label: 'Status', facet: true })]);
    const box = host.querySelector<HTMLInputElement>('label.bucket input[type="checkbox"]')!;

    box.click();

    expect(emitted.at(-1)).toEqual([{ property: 'status', op: 'eq', value: 'urn:s:open' }]);
  });

  it('a relationship without buckets uses the picker', () => {
    const { host } = setup([
      property({ kind: 'relationship', name: 'owner', label: 'Owner', datatype: undefined, targetTypeIri: 'urn:type:Person', operators: ['eq', 'in'] }),
    ]);

    expect(host.querySelector('sq-relationship-picker')).not.toBeNull();
  });

  it('range placeholders come from range() once the menu opens', async () => {
    const { fixture, host } = setup([
      property({ name: 'amount', label: 'Amount', datatype: 'INTEGER', operators: ['eq', 'gte', 'lte'] }),
    ]);
    const menu = host.querySelector<HTMLDetailsElement>('details.sq-menu')!;

    menu.open = true;
    menu.dispatchEvent(new Event('toggle'));
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(host.querySelector<HTMLInputElement>('input[aria-label="Amount from"]')?.placeholder).toBe('1');
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Amount to"]')?.placeholder).toBe('900');
  });
});
