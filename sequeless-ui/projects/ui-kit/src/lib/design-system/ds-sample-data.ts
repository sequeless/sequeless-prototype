/**
 * Sample data for the design-system page, and for nothing else: no route or library file imports it. It is shaped
 * as the API responses are, and it holds five people, one state machine and a few properties.
 */
import { of, type Observable } from 'rxjs';
import type {
  AttributePropertyResponse,
  BusinessObjectResponse,
  Datatype,
  OntologyIssue,
  RelationshipPropertyResponse,
  StateMachineResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';

import type { RelationshipLookup } from '../relationship-picker/relationship-lookup';

const NS = 'https://example.org/ns#';
const PERSON_IRI = `${NS}Person`;
const AUDIT = {
  createdAt: '2026-12-01T09:30:00Z',
  createdBy: 'anonymous',
  updatedAt: '2026-12-01T09:30:00Z',
  updatedBy: 'anonymous',
};

/** One attribute with every field of the wire shape, so it can go to any shared component. */
export function sampleAttribute(
  name: string,
  label: string,
  datatype: Datatype,
  overrides: Partial<AttributePropertyResponse> = {},
): AttributePropertyResponse {
  return {
    kind: 'attribute',
    iri: `${NS}${name}`,
    name,
    label,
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
    ...overrides,
  };
}

/** One relationship to a person, with every field of the wire shape. */
function sampleRelationship(
  name: string,
  label: string,
  overrides: Partial<RelationshipPropertyResponse> = {},
): RelationshipPropertyResponse {
  return {
    kind: 'relationship',
    iri: `${NS}${name}`,
    name,
    label,
    order: 1,
    group: null,
    hidden: false,
    facet: false,
    indexed: false,
    searchable: false,
    readOnly: false,
    cardinalityMin: 0,
    cardinalityMax: 1,
    targetTypeIri: PERSON_IRI,
    inverseIri: null,
    transitive: false,
    derivation: null,
    ...overrides,
  };
}

/** The five people the relationship pickers choose from. */
export const SAMPLE_PERSON_IDS = {
  ada: '9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a901',
  grace: '9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a902',
  alan: '9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a903',
  alice: '9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a904',
  katherine: '9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a905',
} as const;

const PEOPLE: readonly { id: string; name: string }[] = [
  { id: SAMPLE_PERSON_IDS.ada, name: 'Ada Lovelace' },
  { id: SAMPLE_PERSON_IDS.grace, name: 'Grace Hopper' },
  { id: SAMPLE_PERSON_IDS.alan, name: 'Alan Turing' },
  { id: SAMPLE_PERSON_IDS.alice, name: 'Alice Ball' },
  { id: SAMPLE_PERSON_IDS.katherine, name: 'Katherine Johnson' },
];

const PERSON_TYPE: TypeDetailResponse = {
  iri: PERSON_IRI,
  name: 'Person',
  label: 'Person',
  abstract: false,
  superTypes: [],
  group: null,
  hidden: false,
  properties: [sampleAttribute('name', 'Name', 'STRING')],
  stateMachine: null,
};

function personObject(person: { id: string; name: string }): BusinessObjectResponse {
  return {
    id: person.id,
    type: 'Person',
    typeIri: PERSON_IRI,
    version: 1,
    state: null,
    properties: { name: person.name },
    audit: AUDIT,
  };
}

/** An in-memory lookup for the relationship pickers: the five people above, matched by name. */
export const SAMPLE_RELATIONSHIP_LOOKUP: RelationshipLookup = {
  search(_targetTypeIri: string, term: string): Observable<readonly BusinessObjectResponse[]> {
    const wanted = term.trim().toLowerCase();
    return of(PEOPLE.filter((p) => p.name.toLowerCase().includes(wanted)).map(personObject));
  },
  targetType(): Observable<TypeDetailResponse> {
    return of(PERSON_TYPE);
  },
  labelFor(_targetTypeIri: string, id: string): Observable<string | null> {
    return of(PEOPLE.find((p) => p.id === id)?.name ?? null);
  },
};

/** The relationships the pickers show: one value, several values, and one required value. */
export const SAMPLE_PROPERTIES = {
  assignedTo: sampleRelationship('assignedTo', 'Assigned to'),
  watchers: sampleRelationship('watchers', 'Watchers', { cardinalityMax: null }),
  owner: sampleRelationship('owner', 'Owner', { cardinalityMin: 1 }),
  tags: sampleAttribute('tags', 'Tags', 'STRING', { cardinalityMin: 0, cardinalityMax: null }),
};

const STATE_IRI = (name: string): string => `${NS}Lifecycle#${name}`;

/** A lifecycle with four states and five transitions: a user action, a guarded user action, a change, a timer and a signal. */
export const SAMPLE_STATE_MACHINE: StateMachineResponse = {
  iri: `${NS}Lifecycle`,
  initialState: 'Draft',
  states: [
    { iri: STATE_IRI('Draft'), name: 'Draft', label: 'Draft', displayOrder: 1 },
    { iri: STATE_IRI('Active'), name: 'Active', label: 'Active', displayOrder: 2 },
    { iri: STATE_IRI('OnHold'), name: 'OnHold', label: 'On hold', displayOrder: 3 },
    { iri: STATE_IRI('Closed'), name: 'Closed', label: 'Closed', displayOrder: 4 },
  ],
  transitions: [
    {
      name: 'activate',
      from: 'Draft',
      to: 'Active',
      hasGuard: false,
      trigger: 'USER_ACTION',
      after: null,
      signalName: null,
      watch: [],
      label: 'Activate',
    },
    {
      name: 'hold',
      from: 'Active',
      to: 'OnHold',
      hasGuard: true,
      trigger: 'USER_ACTION',
      after: null,
      signalName: null,
      watch: [],
      label: 'Put on hold',
      guard: 'self.owner != null',
      guardMessage: 'The project must have an owner before it can be put on hold.',
    },
    {
      name: 'resume',
      from: 'OnHold',
      to: 'Active',
      hasGuard: false,
      trigger: 'ON_CHANGE',
      after: null,
      signalName: null,
      watch: ['owner'],
      label: 'Resume when the owner changes',
    },
    {
      name: 'expire',
      from: 'Active',
      to: 'Closed',
      hasGuard: false,
      trigger: 'TIMER',
      after: 'P30D',
      signalName: null,
      watch: [],
      label: 'Close after 30 days',
    },
    {
      name: 'reopen',
      from: 'Closed',
      to: 'Draft',
      hasGuard: false,
      trigger: 'EXTERNAL_SIGNAL',
      after: null,
      signalName: 'reopen',
      watch: [],
      label: 'Reopen on a signal',
    },
  ],
};

/** Issues for the validation summary: one that names a field and one that does not. */
export const SAMPLE_ERRORS: readonly OntologyIssue[] = [
  { severity: 'error', subjectIri: `${NS}dueDate`, message: 'The due date must not be before the start date.' },
  { severity: 'error', subjectIri: null, message: 'The title needs a value.' },
];

export const SAMPLE_WARNINGS: readonly OntologyIssue[] = [
  { severity: 'warning', subjectIri: PERSON_IRI, message: 'This type has no label, so its name is shown instead.' },
];
