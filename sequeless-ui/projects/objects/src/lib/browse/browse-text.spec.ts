/*
 * Contract [OBJ-BROWSE-TEXT] (browse/browse-text.ts): `readable` gives a code value a readable form and leaves any
 * other text as it is; `cellText` shows a relationship by the labels of its objects and an attribute by its value.
 */
import type { BusinessObjectResponse, PropertyResponse } from '@sequeless/core-api';
import { describe, expect, it } from 'vitest';

import { cellText, readable } from './browse-text';

function attribute(name: string, datatype: 'STRING' | 'INTEGER' = 'STRING'): PropertyResponse {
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
    datatype,
    derivation: null,
  } as PropertyResponse;
}

function relationship(name: string): PropertyResponse {
  return {
    kind: 'relationship',
    iri: `urn:prop:${name}`,
    name,
    label: name,
    order: 2,
    group: null,
    hidden: false,
    facet: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: 1,
    targetTypeIri: 'urn:type:Project',
    inverseIri: null,
    transitive: false,
    derivation: null,
  } as PropertyResponse;
}

function row(properties: Record<string, unknown>, references?: BusinessObjectResponse['references']): BusinessObjectResponse {
  return {
    id: 'a1',
    type: 'Task',
    typeIri: 'urn:type:Task',
    version: 1,
    state: null,
    properties,
    audit: { createdAt: '', createdBy: '', modifiedAt: '', modifiedBy: '' },
    references,
  } as unknown as BusinessObjectResponse;
}

describe('readable', () => {
  it('gives a code value a readable form', () => {
    expect(readable('in-progress')).toBe('In progress');
    expect(readable('on_hold')).toBe('On hold');
  });

  it('leaves a value with spaces or punctuation unchanged', () => {
    expect(readable('Alpha project')).toBe('Alpha project');
    expect(readable('2 days')).toBe('2 days');
  });
});

describe('cellText', () => {
  it('shows an attribute as its text', () => {
    expect(cellText(row({ title: 'Launch' }), attribute('title'))).toBe('Launch');
  });

  it('joins a list with commas and shows null or absent as an empty string', () => {
    expect(cellText(row({ tags: ['a', 'b'] }), attribute('tags'))).toBe('a, b');
    expect(cellText(row({ title: null }), attribute('title'))).toBe('');
    expect(cellText(row({}), attribute('title'))).toBe('');
  });

  it('shows a relationship by the label of the object it points to', () => {
    const withLabel = row({ project: 'p1' }, { project: { id: 'p1', type: 'Project', label: 'Alpha' } } as never);
    expect(cellText(withLabel, relationship('project'))).toBe('Alpha');
  });

  it('falls back to the id when a relationship has no reference label', () => {
    const withoutLabel = row({ project: 'p1' }, { project: { id: 'p1', type: 'Project', label: null } } as never);
    expect(cellText(withoutLabel, relationship('project'))).toBe('p1');
    expect(cellText(row({ project: 'p1' }), relationship('project'))).toBe('p1');
  });
});
