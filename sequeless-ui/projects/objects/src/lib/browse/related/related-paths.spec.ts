/*
 * Contract [OBJ-BROWSE-PATHS] (browse/related/related-paths.ts): paths start at single-valued relationships.
 * At most three relationships expand. A related value shows its label, a dash, or a missing-target text.
 */
import type {
  BusinessObjectResponse,
  PropertyResponse,
  RelatedObjectResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { describe, expect, it } from 'vitest';

import { canExpand, expandNamesOf, firstHopOf, groupFacts, relatedPaths, relatedText, type RelatedPath } from './related-paths';

const PERSON_IRI = 'urn:type:Person';
const PROJECT_IRI = 'urn:type:Project';

function attribute(name: string, options: { hidden?: boolean; many?: boolean } = {}): PropertyResponse {
  return {
    kind: 'attribute',
    iri: `urn:prop:${name}`,
    name,
    label: name.charAt(0).toUpperCase() + name.slice(1),
    order: 1,
    group: null,
    hidden: options.hidden ?? false,
    facet: false,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: options.many ? null : 1,
    datatype: 'STRING',
    derivation: null,
  };
}

function relationship(name: string, targetTypeIri: string, options: { many?: boolean } = {}): RelationshipPropertyResponse {
  return {
    kind: 'relationship',
    iri: `urn:prop:${name}`,
    name,
    label: name.charAt(0).toUpperCase() + name.slice(1),
    order: 2,
    group: null,
    hidden: false,
    facet: false,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: options.many ? null : 1,
    targetTypeIri,
    inverseIri: null,
    transitive: false,
    derivation: null,
  };
}

function describeType(iri: string, name: string, properties: PropertyResponse[]): TypeDetailResponse {
  return { iri, name, label: name, abstract: false, superTypes: [], group: null, hidden: false, properties, stateMachine: null };
}

const PERSON = describeType(PERSON_IRI, 'Person', [
  attribute('name'),
  attribute('email'),
  attribute('secret', { hidden: true }),
  relationship('manager', PERSON_IRI),
]);

const PROJECT = describeType(PROJECT_IRI, 'Project', [
  attribute('title'),
  relationship('owner', PERSON_IRI),
  relationship('reviewers', PERSON_IRI, { many: true }),
]);

const TARGETS = new Map([[PERSON_IRI, PERSON]]);

function reference(id: string, label: string | null): { id: string; type: string; label: string | null } {
  return { id, type: 'Person', label };
}

function person(id: string, properties: Record<string, unknown>, references: BusinessObjectResponse['references'] = {}): RelatedObjectResponse {
  return {
    id,
    type: 'Person',
    typeIri: PERSON_IRI,
    version: 1,
    state: null,
    properties,
    audit: { createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' },
    references,
  };
}

function ownerPath(second: string): RelatedPath {
  const path = relatedPaths(PROJECT, TARGETS).find((candidate) => candidate.name === `owner.${second}`);
  if (path === undefined) {
    throw new Error(`no path owner.${second}`);
  }
  return path;
}

describe('relatedPaths', () => {
  it('offers relationship plus attribute and relationship plus relationship paths', () => {
    const names = relatedPaths(PROJECT, TARGETS).map((path) => path.name);

    expect(names).toEqual(expect.arrayContaining(['owner.name', 'owner.email', 'owner.manager']));
    expect(names).not.toContain('owner.secret');
    expect(ownerPath('email').label).toBe('Owner › Email');
  });

  it('skips multi-valued first hops', () => {
    const names = relatedPaths(PROJECT, TARGETS).map((path) => path.name);

    expect(names.some((name) => name.startsWith('reviewers.'))).toBe(false);
    expect(firstHopOf('reviewers.name')).toBe('reviewers');
  });

  it('gives no paths until the target type is loaded', () => {
    expect(relatedPaths(PROJECT, new Map())).toEqual([]);
    expect(relatedPaths(null, TARGETS)).toEqual([]);
  });
});

describe('expand names', () => {
  it('expand names are distinct and capped at three', () => {
    const columns = ['owner.email', 'owner.name', 'sponsor.email', 'reviewer.email', 'approver.email'];

    expect(expandNamesOf(columns, null)).toEqual(['owner', 'sponsor', 'reviewer']);
    expect(expandNamesOf(['owner.email', 'owner.name'], 'owner')).toEqual(['owner']);
    expect(expandNamesOf(['owner.email'], 'manager')).toEqual(['manager', 'owner']);
    expect(expandNamesOf(['title'], null)).toEqual([]);
  });

  it('a fourth relationship is refused', () => {
    const expanded = ['owner', 'sponsor', 'reviewer'];

    expect(canExpand(expanded, 'approver')).toBe(false);
    expect(canExpand(expanded, 'owner')).toBe(true);
    expect(canExpand(['owner'], 'sponsor')).toBe(true);
  });
});

describe('relatedText', () => {
  const row = {
    id: 'p1',
    type: 'Project',
    typeIri: PROJECT_IRI,
    version: 1,
    state: null,
    properties: { owner: 'a1' },
    audit: { createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' },
    references: { owner: reference('a1', 'Ann') },
    related: {
      owner: [person('a1', { name: 'Ann', email: 'ann@example.test' }, { manager: reference('m1', 'Ben') })],
    },
  } as BusinessObjectResponse;

  it('cell text for an attribute, a relationship label, an empty value and a missing target', () => {
    expect(relatedText(row, ownerPath('email'))).toBe('ann@example.test');
    expect(relatedText(row, ownerPath('manager'))).toBe('Ben');

    const empty = { ...row, related: { owner: [person('a1', {}, {})] } } as BusinessObjectResponse;
    expect(relatedText(empty, ownerPath('email'))).toBe('–');

    const missing = { ...row, related: { owner: [] } } as BusinessObjectResponse;
    expect(relatedText(missing, ownerPath('email'))).toBe('no longer exists');

    const unset = { ...row, properties: {}, references: {} } as BusinessObjectResponse;
    expect(relatedText(unset, ownerPath('email'))).toBe('–');
  });
});

describe('groupFacts', () => {
  it('group facts take three visible single-valued fields', () => {
    const extended = describeType(PERSON_IRI, 'Person', [
      attribute('name'),
      attribute('email'),
      attribute('phone'),
      attribute('city'),
      attribute('tags', { many: true }),
      attribute('secret', { hidden: true }),
    ]);
    const facts = groupFacts(
      extended,
      person('a1', { name: 'Ann', email: 'ann@example.test', phone: '555', city: 'Leeds', tags: ['x'], secret: 'no' }),
    );

    expect(facts).toEqual([
      { label: 'Name', text: 'Ann' },
      { label: 'Email', text: 'ann@example.test' },
      { label: 'Phone', text: '555' },
    ]);
  });
});
