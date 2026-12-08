/*
 * Contract under test (related/related-groups.ts, pure): `buildRelated(neighbourhood, descriptors)`
 * turns the neighbourhood answer into display groups and the derived map. Outgoing groups come first,
 * then incoming groups. Every incoming group on the inverse of an own relationship is dropped; an own
 * relationship that is empty on this object takes its dropped group as its derived group.
 */
import type {
  IncomingNeighbourhoodResponse,
  NeighbourhoodResponse,
  NeighbourObjectResponse,
  OutgoingNeighbourhoodResponse,
  PropertyResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';

import { buildRelated } from './related-groups';

const PROJECT_ID = 'p-apollo';
const DERIVED_SENTENCE = 'Empty on this object; found from the other side of the relationship.';

interface RelationshipFields {
  readonly name: string;
  readonly label?: string;
  readonly iri: string;
  readonly targetTypeIri?: string;
  readonly inverseIri?: string;
  readonly cardinalityMax?: number;
}

function relationship(fields: RelationshipFields): RelationshipPropertyResponse {
  return {
    kind: 'relationship',
    iri: fields.iri,
    name: fields.name,
    label: fields.label ?? fields.name,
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

function typeDetail(
  name: string,
  label: string,
  properties: PropertyResponse[],
): TypeDetailResponse {
  return {
    iri: `iri:${name}`,
    name,
    label,
    abstract: false,
    superTypes: [],
    group: null,
    hidden: false,
    properties,
    stateMachine: null,
  };
}

const PROJECT_TYPE = typeDetail('Project', 'Project', [
  relationship({
    name: 'tasks',
    label: 'Tasks',
    iri: 'iri:Project/tasks',
    targetTypeIri: 'iri:Task',
    inverseIri: 'iri:Task/project',
  }),
  relationship({
    name: 'owner',
    label: 'Owner',
    iri: 'iri:Project/owner',
    targetTypeIri: 'iri:Person',
    inverseIri: 'iri:Person/projects',
    cardinalityMax: 1,
  }),
]);

const TASK_TYPE = typeDetail('Task', 'Task', [
  relationship({
    name: 'project',
    iri: 'iri:Task/project',
    targetTypeIri: 'iri:Project',
    inverseIri: 'iri:Project/tasks',
    cardinalityMax: 1,
  }),
]);

const PERSON_TYPE = typeDetail('Person', 'Person', [
  relationship({
    name: 'projects',
    iri: 'iri:Person/projects',
    targetTypeIri: 'iri:Project',
    inverseIri: 'iri:Project/owner',
  }),
  relationship({
    name: 'homeProject',
    iri: 'iri:Person/homeProject',
    targetTypeIri: 'iri:Project',
    cardinalityMax: 1,
  }),
  relationship({
    name: 'favouriteProjects',
    iri: 'iri:Person/favouriteProjects',
    targetTypeIri: 'iri:Project',
  }),
]);

/** No descriptor for Note: its groups fall back to the type name and get no "more" link. */
const DESCRIPTORS: ReadonlyMap<string, TypeDetailResponse> = new Map<string, TypeDetailResponse>([
  ['Project', PROJECT_TYPE],
  ['Task', TASK_TYPE],
  ['Person', PERSON_TYPE],
]);

function ref(id: string, type: string, label: string | null = null): NeighbourObjectResponse {
  return { id, type, label, state: null };
}

interface OutgoingFields {
  readonly relationship: string;
  readonly relationshipIri: string;
  readonly label: string;
  readonly targetType: string;
  readonly total: number;
  readonly items: readonly NeighbourObjectResponse[];
}

function outgoing(fields: OutgoingFields): OutgoingNeighbourhoodResponse {
  return { ...fields, maxCardinality: null };
}

interface IncomingFields {
  readonly relationship: string;
  readonly relationshipIri: string;
  readonly sourceType: string;
  readonly label: string;
  readonly total: number;
  readonly items: readonly NeighbourObjectResponse[];
  readonly complete?: boolean;
}

function incoming(fields: IncomingFields): IncomingNeighbourhoodResponse {
  return { ...fields, complete: fields.complete ?? true };
}

function neighbourhood(
  outgoingGroups: readonly OutgoingNeighbourhoodResponse[],
  incomingGroups: readonly IncomingNeighbourhoodResponse[],
): NeighbourhoodResponse {
  return {
    object: { id: PROJECT_ID, type: 'Project', label: 'Apollo', state: null },
    outgoing: outgoingGroups,
    incoming: incomingGroups,
  };
}

describe('buildRelated', () => {
  it('merges the derived group once', () => {
    const { groups, derived } = buildRelated(
      neighbourhood(
        [],
        [
          incoming({
            relationship: 'projects',
            relationshipIri: 'iri:Person/projects',
            sourceType: 'Person',
            label: 'Projects',
            total: 2,
            items: [ref('p-ada', 'Person', 'Ada'), ref('p-bob', 'Person')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]).toEqual({
      key: 'out:iri:Project/owner',
      direction: 'out',
      relationship: 'owner',
      relationshipIri: 'iri:Project/owner',
      label: 'Owner',
      otherType: 'Person',
      sentence: DERIVED_SENTENCE,
      total: 2,
      complete: true,
      items: [ref('p-ada', 'Person', 'Ada'), ref('p-bob', 'Person')],
      more: null,
      derived: true,
    });
    expect(groups.some((group) => group.relationshipIri === 'iri:Person/projects')).toBe(false);
    expect(derived).toEqual({
      owner: [
        { id: 'p-ada', type: 'Person', label: 'Ada' },
        { id: 'p-bob', type: 'Person', label: null },
      ],
    });
  });

  it('drops an incoming group that is the inverse of an own relationship', () => {
    const { groups, derived } = buildRelated(
      neighbourhood(
        [],
        [
          incoming({
            relationship: 'project',
            relationshipIri: 'iri:Task/project',
            sourceType: 'Task',
            label: 'Project',
            total: 1,
            items: [ref('t-1', 'Task', 'Write spec')],
          }),
          incoming({
            relationship: 'links',
            relationshipIri: 'iri:Note/links',
            sourceType: 'Note',
            label: 'Links',
            total: 1,
            items: [ref('n-1', 'Note', 'Remember')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => group.key)).toEqual([
      'out:iri:Project/tasks',
      'in:iri:Note/links',
    ]);
    expect(groups[0]).toMatchObject({ derived: true, relationship: 'tasks', total: 1 });
    expect(derived).toEqual({ tasks: [{ id: 't-1', type: 'Task', label: 'Write spec' }] });
  });

  it('drops the inverse incoming group when the own relationship is set', () => {
    const { groups, derived } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 1,
            items: [ref('t-1', 'Task', 'Write spec')],
          }),
        ],
        [
          incoming({
            relationship: 'project',
            relationshipIri: 'iri:Task/project',
            sourceType: 'Task',
            label: 'Project',
            total: 1,
            items: [ref('t-1', 'Task', 'Write spec')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => group.key)).toEqual(['out:iri:Project/tasks']);
    expect(groups[0]?.derived).toBe(false);
    expect(derived).toEqual({});
  });

  it('a derived group links on the source property when that is single-valued', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [],
        [
          incoming({
            relationship: 'project',
            relationshipIri: 'iri:Task/project',
            sourceType: 'Task',
            label: 'Project',
            total: 1,
            items: [ref('t-1', 'Task', 'Write spec')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups[0]).toMatchObject({
      key: 'out:iri:Project/tasks',
      derived: true,
      more: { typeName: 'Task', filterName: 'project', objectId: PROJECT_ID },
    });
  });

  it('a derived group from a multi-valued source has no more link', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [],
        [
          incoming({
            relationship: 'projects',
            relationshipIri: 'iri:Person/projects',
            sourceType: 'Person',
            label: 'Projects',
            total: 2,
            items: [ref('p-ada', 'Person', 'Ada'), ref('p-bob', 'Person')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups[0]).toMatchObject({
      key: 'out:iri:Project/owner',
      derived: true,
      more: null,
    });
  });

  it('link for a single-valued source only', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 14,
            items: [ref('t-1', 'Task')],
          }),
          outgoing({
            relationship: 'owner',
            relationshipIri: 'iri:Project/owner',
            label: 'Owner',
            targetType: 'Person',
            total: 1,
            items: [ref('p-ada', 'Person')],
          }),
        ],
        // Neither incoming group is the inverse of an own relationship, so both stay as incoming groups.
        [
          incoming({
            relationship: 'homeProject',
            relationshipIri: 'iri:Person/homeProject',
            sourceType: 'Person',
            label: 'Home project',
            total: 1,
            items: [ref('p-bob', 'Person')],
          }),
          incoming({
            relationship: 'favouriteProjects',
            relationshipIri: 'iri:Person/favouriteProjects',
            sourceType: 'Person',
            label: 'Favourite projects',
            total: 3,
            items: [ref('p-cy', 'Person')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    const byKey = new Map(groups.map((group) => [group.key, group]));
    expect(byKey.get('in:iri:Person/homeProject')?.more).toEqual({
      typeName: 'Person',
      filterName: 'homeProject',
      objectId: PROJECT_ID,
    });
    expect(byKey.get('in:iri:Person/favouriteProjects')?.more).toBeNull();
  });

  it('outgoing more link follows the inverse when that side is single-valued', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 14,
            items: [ref('t-1', 'Task')],
          }),
          outgoing({
            relationship: 'owner',
            relationshipIri: 'iri:Project/owner',
            label: 'Owner',
            targetType: 'Person',
            total: 1,
            items: [ref('p-ada', 'Person')],
          }),
        ],
        [],
      ),
      DESCRIPTORS,
    );

    expect(groups[0]?.more).toEqual({
      typeName: 'Task',
      filterName: 'project',
      objectId: PROJECT_ID,
    });
    expect(groups[1]?.more).toBeNull();
  });

  it('complete false sets the note flag', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 1,
            items: [ref('t-2', 'Task')],
          }),
        ],
        [
          incoming({
            relationship: 'links',
            relationshipIri: 'iri:Note/links',
            sourceType: 'Note',
            label: 'Links',
            total: 30,
            complete: false,
            items: [ref('n-1', 'Note')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => [group.key, group.complete])).toEqual([
      ['out:iri:Project/tasks', true],
      ['in:iri:Note/links', false],
    ]);
  });

  it('empty own relationship stays empty when no incoming group matches', () => {
    const { groups, derived } = buildRelated(
      neighbourhood(
        [],
        [
          incoming({
            relationship: 'links',
            relationshipIri: 'iri:Note/links',
            sourceType: 'Note',
            label: 'Links',
            total: 1,
            items: [ref('n-1', 'Note')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => group.key)).toEqual(['in:iri:Note/links']);
    expect(derived).toEqual({});
  });

  it('the outgoing group keeps its order before the incoming ones', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 1,
            items: [ref('t-1', 'Task')],
          }),
          outgoing({
            relationship: 'owner',
            relationshipIri: 'iri:Project/owner',
            label: 'Owner',
            targetType: 'Person',
            total: 1,
            items: [ref('p-ada', 'Person')],
          }),
        ],
        [
          incoming({
            relationship: 'homeProject',
            relationshipIri: 'iri:Person/homeProject',
            sourceType: 'Person',
            label: 'Home project',
            total: 1,
            items: [ref('p-bob', 'Person')],
          }),
          incoming({
            relationship: 'links',
            relationshipIri: 'iri:Note/links',
            sourceType: 'Note',
            label: 'Links',
            total: 1,
            items: [ref('n-1', 'Note')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => group.key)).toEqual([
      'out:iri:Project/tasks',
      'out:iri:Project/owner',
      'in:iri:Person/homeProject',
      'in:iri:Note/links',
    ]);
  });

  it('a group with nothing is omitted', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 0,
            items: [],
          }),
          outgoing({
            relationship: 'owner',
            relationshipIri: 'iri:Project/owner',
            label: 'Owner',
            targetType: 'Person',
            total: 1,
            items: [ref('p-ada', 'Person')],
          }),
        ],
        [
          incoming({
            relationship: 'links',
            relationshipIri: 'iri:Note/links',
            sourceType: 'Note',
            label: 'Links',
            total: 0,
            items: [],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => group.key)).toEqual(['out:iri:Project/owner']);
  });

  it('the derived map carries the ids', () => {
    const { derived } = buildRelated(
      neighbourhood(
        [],
        [
          incoming({
            relationship: 'projects',
            relationshipIri: 'iri:Person/projects',
            sourceType: 'Person',
            label: 'Projects',
            total: 2,
            items: [ref('p-ada', 'Person', 'Ada'), ref('p-bob', 'Person')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(derived).toEqual({
      owner: [
        { id: 'p-ada', type: 'Person', label: 'Ada' },
        { id: 'p-bob', type: 'Person', label: null },
      ],
    });
  });

  it('sentences name the type label, or the type name when there is no descriptor', () => {
    const { groups } = buildRelated(
      neighbourhood(
        [
          outgoing({
            relationship: 'tasks',
            relationshipIri: 'iri:Project/tasks',
            label: 'Tasks',
            targetType: 'Task',
            total: 1,
            items: [ref('t-1', 'Task')],
          }),
        ],
        [
          incoming({
            relationship: 'homeProject',
            relationshipIri: 'iri:Person/homeProject',
            sourceType: 'Person',
            label: 'Home project',
            total: 1,
            items: [ref('p-bob', 'Person')],
          }),
          incoming({
            relationship: 'links',
            relationshipIri: 'iri:Note/links',
            sourceType: 'Note',
            label: 'Links',
            total: 1,
            items: [ref('n-1', 'Note')],
          }),
        ],
      ),
      DESCRIPTORS,
    );

    expect(groups.map((group) => group.sentence)).toEqual([
      'this Project points to',
      'Person objects that point to this',
      'Note objects that point to this',
    ]);
  });
});
