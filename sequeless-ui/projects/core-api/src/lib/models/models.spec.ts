/*
 * The core-api wire models are hand-written TypeScript interfaces mirroring the Java DTO records
 * in sequeless-app's org.sequeless.app.rest package field-for-field — deliberately not
 * OpenAPI-generated, because PropertyResponse is a sealed Java interface discriminated by a plain
 * `kind` string ("attribute" / "relationship") that springdoc cannot express as a TS union.
 *
 * Most of this spec is compile-time: `expectTypeOf` pins each interface's exact key set and the
 * exact type of every nullable/union-typed field, and typed sample literals rely on excess- and
 * missing-property checks. Nullable Java fields (Integer, String, nested records the mapper fills
 * with `orElse(null)`) are `T | null` — never optional — because Jackson always writes the key.
 * Collections are `readonly T[]` (the `as const` Project fixture only assigns to readonly arrays).
 */
import { PROJECT_TYPE_DETAIL } from '../../../../testing/src/lib/fixtures/project-type-detail';
import type { FilterOperator } from '../query/browse-query';
import {
  ActionKind,
  ActionResponse,
  AttributePropertyResponse,
  AuditResponse,
  AutomationStateCountResponse,
  AutomationSummaryResponse,
  AutomationTransitionSummaryResponse,
  BusinessObjectResponse,
  CreateObjectRequest,
  Datatype,
  DerivationResponse,
  DryRunRequest,
  DryRunResponse,
  ErrorResponse,
  ExpressionDiagnosticResponse,
  ExpressionErrorResponse,
  ExpressionValidationResponse,
  FacetBucketResponse,
  FilterCompletionResponse,
  FilterErrorResponse,
  FilterSuggestionResponse,
  IncomingNeighbourhoodResponse,
  isAttributeProperty,
  isRelationshipProperty,
  NeighbourhoodResponse,
  NeighbourObjectResponse,
  OntologyImportResponse,
  OntologyIssue,
  OntologyIssueResponse,
  OntologyReportResponse,
  OutgoingNeighbourhoodResponse,
  PageResponse,
  PropertyResponse,
  QueryResultResponse,
  RangeResponse,
  ReferenceResponse,
  ReferenceValue,
  RelatedObjectResponse,
  RelationshipPropertyResponse,
  RunResponse,
  SettingsResponse,
  StateMachineResponse,
  StateResponse,
  SuggestionItemResponse,
  SuggestionsResponse,
  TransitionRequest,
  TransitionResponse,
  TransitionSummaryResponse,
  TriggerKind,
  TypeDetailResponse,
  TypeSummaryResponse,
  UpdateObjectRequest,
  ViolationResponse,
  VocabularyResponse,
  WhoAmIResponse,
} from './index';

const REF = 'https://sequeless.org/ns/ref#';

describe('core-api wire models', () => {
  describe('string unions', () => {
    it('Datatype is exactly the eleven org.sequeless.ontology.schema.api.Datatype enum names', () => {
      expectTypeOf<Datatype>().toEqualTypeOf<
        | 'STRING'
        | 'BOOLEAN'
        | 'INTEGER'
        | 'LONG'
        | 'DECIMAL'
        | 'DOUBLE'
        | 'DATE'
        | 'TIME'
        | 'DATE_TIME'
        | 'DURATION'
        | 'ANY_URI'
      >();
    });

    it('TriggerKind is exactly the four TriggerKind#name() values TransitionSummaryResponse carries', () => {
      expectTypeOf<TriggerKind>().toEqualTypeOf<
        'USER_ACTION' | 'ON_CHANGE' | 'TIMER' | 'EXTERNAL_SIGNAL'
      >();
    });
  });

  describe('type descriptors', () => {
    it('TypeSummaryResponse uses the JSON field name "abstract" (from @JsonProperty), never "isAbstract"', () => {
      expectTypeOf<keyof TypeSummaryResponse>().toEqualTypeOf<
        'iri' | 'name' | 'label' | 'abstract' | 'superTypes'
      >();
      expectTypeOf<TypeSummaryResponse['abstract']>().toEqualTypeOf<boolean>();
      expectTypeOf<TypeSummaryResponse>().not.toHaveProperty('isAbstract');
      expectTypeOf<TypeSummaryResponse['superTypes']>().toEqualTypeOf<readonly string[]>();

      const summary: TypeSummaryResponse = {
        iri: `${REF}Deliverable`,
        name: 'Deliverable',
        label: 'Deliverable',
        abstract: true,
        superTypes: [],
      };
      expect(summary.abstract).toBe(true);
    });

    it('TypeDetailResponse has "abstract", a nullable group and a nullable stateMachine', () => {
      expectTypeOf<keyof TypeDetailResponse>().toEqualTypeOf<
        | 'iri'
        | 'name'
        | 'label'
        | 'abstract'
        | 'superTypes'
        | 'group'
        | 'hidden'
        | 'properties'
        | 'stateMachine'
      >();
      expectTypeOf<TypeDetailResponse>().not.toHaveProperty('isAbstract');
      expectTypeOf<TypeDetailResponse['group']>().toEqualTypeOf<string | null>();
      expectTypeOf<TypeDetailResponse['stateMachine']>().toEqualTypeOf<StateMachineResponse | null>();
      expectTypeOf<TypeDetailResponse['properties']>().toEqualTypeOf<readonly PropertyResponse[]>();
    });

    it('accepts the realistic ex:Project fixture (derived properties, relationships, 7 transitions) as a TypeDetailResponse', () => {
      // The assignment itself is the contract: it fails to compile if any field name, literal
      // union or nullability in the models drifts from the wire shape the fixture encodes.
      const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;

      expect(detail.name).toBe('Project');
      expect(detail.abstract).toBe(false);
      expect(detail.properties.map((p) => p.name)).toEqual([
        'title',
        'hasTask',
        'status',
        'openTaskCount',
        'totalEstimatedHours',
        'createdAt',
        'owner',
        'description',
      ]);
      expect(detail.stateMachine?.initialState).toBe('Draft');
      expect(detail.stateMachine?.states.map((s) => s.name)).toEqual([
        'Draft',
        'Active',
        'OnHold',
        'Closed',
      ]);
      expect(detail.stateMachine?.transitions).toHaveLength(7);
    });

    it('accepts a type with no state machine (stateMachine: null), like ex:Task', () => {
      const task: TypeDetailResponse = {
        iri: `${REF}Task`,
        name: 'Task',
        label: 'Task',
        abstract: false,
        superTypes: ['WorkItem', 'Deliverable'],
        group: null,
        hidden: false,
        properties: [],
        stateMachine: null,
      };
      expect(task.stateMachine).toBeNull();
    });
  });

  describe('PropertyResponse discriminated union', () => {
    it('PropertyResponse is exactly AttributePropertyResponse | RelationshipPropertyResponse, discriminated by kind', () => {
      expectTypeOf<PropertyResponse>().toEqualTypeOf<
        AttributePropertyResponse | RelationshipPropertyResponse
      >();
      expectTypeOf<AttributePropertyResponse['kind']>().toEqualTypeOf<'attribute'>();
      expectTypeOf<RelationshipPropertyResponse['kind']>().toEqualTypeOf<'relationship'>();
      expectTypeOf<PropertyResponse['kind']>().toEqualTypeOf<'attribute' | 'relationship'>();
    });

    it('AttributePropertyResponse mirrors the Java record: typed datatype, nullable group/cardinalityMax/derivation', () => {
      expectTypeOf<keyof AttributePropertyResponse>().toEqualTypeOf<
        | 'kind'
        | 'iri'
        | 'name'
        | 'label'
        | 'order'
        | 'group'
        | 'hidden'
        | 'facet'
        | 'indexed'
        | 'searchable'
        | 'readOnly'
        | 'cardinalityMin'
        | 'cardinalityMax'
        | 'datatype'
        | 'derivation'
        | 'filterable'
        | 'sortable'
        | 'operators'
      >();
      expectTypeOf<AttributePropertyResponse['datatype']>().toEqualTypeOf<Datatype>();
      expectTypeOf<AttributePropertyResponse['group']>().toEqualTypeOf<string | null>();
      expectTypeOf<AttributePropertyResponse['cardinalityMin']>().toEqualTypeOf<number>();
      expectTypeOf<AttributePropertyResponse['cardinalityMax']>().toEqualTypeOf<number | null>();
      expectTypeOf<AttributePropertyResponse['derivation']>().toEqualTypeOf<DerivationResponse | null>();
    });

    it('RelationshipPropertyResponse mirrors the Java record: targetTypeIri, nullable inverseIri, transitive, no datatype', () => {
      expectTypeOf<keyof RelationshipPropertyResponse>().toEqualTypeOf<
        | 'kind'
        | 'iri'
        | 'name'
        | 'label'
        | 'order'
        | 'group'
        | 'hidden'
        | 'facet'
        | 'indexed'
        | 'searchable'
        | 'readOnly'
        | 'cardinalityMin'
        | 'cardinalityMax'
        | 'targetTypeIri'
        | 'inverseIri'
        | 'transitive'
        | 'derivation'
        | 'filterable'
        | 'sortable'
        | 'operators'
      >();
      expectTypeOf<RelationshipPropertyResponse['targetTypeIri']>().toEqualTypeOf<string>();
      expectTypeOf<RelationshipPropertyResponse['inverseIri']>().toEqualTypeOf<string | null>();
      expectTypeOf<RelationshipPropertyResponse['transitive']>().toEqualTypeOf<boolean>();
      expectTypeOf<RelationshipPropertyResponse['cardinalityMax']>().toEqualTypeOf<number | null>();
      expectTypeOf<RelationshipPropertyResponse>().not.toHaveProperty('datatype');
    });

    it('accepts cardinalityMax: null for an unbounded property (ex:title on Project)', () => {
      const title: AttributePropertyResponse = {
        kind: 'attribute',
        iri: `${REF}title`,
        name: 'title',
        label: 'Title',
        order: 1,
        group: 'General',
        hidden: false,
        facet: false,
        indexed: false,
        searchable: true,
        readOnly: false,
        cardinalityMin: 0,
        cardinalityMax: null,
        datatype: 'STRING',
        derivation: null,
      };
      expect(title.cardinalityMax).toBeNull();

      const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;
      expect(detail.properties.find((p) => p.name === 'title')?.cardinalityMax).toBeNull();
      expect(detail.properties.find((p) => p.name === 'status')?.cardinalityMax).toBe(1);
    });

    it('DerivationResponse.kind is "rollup" | "plugin" and the fixture carries both derived Project properties', () => {
      expectTypeOf<keyof DerivationResponse>().toEqualTypeOf<'kind' | 'summary' | 'materialised'>();
      expectTypeOf<DerivationResponse['kind']>().toEqualTypeOf<'rollup' | 'plugin'>();
      expectTypeOf<DerivationResponse['materialised']>().toEqualTypeOf<boolean>();

      const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;
      const derived = detail.properties.filter((p) => p.derivation !== null);
      expect(derived.map((p) => p.name)).toEqual(['openTaskCount', 'totalEstimatedHours']);
      expect(derived.every((p) => p.readOnly)).toBe(true);
      expect(derived.map((p) => p.derivation?.materialised)).toEqual([true, false]);

      const plugin: DerivationResponse = {
        kind: 'plugin',
        summary: 'plugin(riskScore)',
        materialised: false,
      };
      expect(plugin.kind).toBe('plugin');
    });
  });

  describe('isAttributeProperty / isRelationshipProperty', () => {
    it('are type guards narrowing PropertyResponse on kind', () => {
      expectTypeOf(isAttributeProperty).guards.toEqualTypeOf<AttributePropertyResponse>();
      expectTypeOf(isRelationshipProperty).guards.toEqualTypeOf<RelationshipPropertyResponse>();
      expectTypeOf(isAttributeProperty).parameter(0).toEqualTypeOf<PropertyResponse>();
      expectTypeOf(isRelationshipProperty).parameter(0).toEqualTypeOf<PropertyResponse>();
    });

    it('narrow each fixture property so datatype is reachable only on attributes and targetTypeIri only on relationships', () => {
      const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;
      const datatypes: Datatype[] = [];
      const targets: string[] = [];

      for (const p of detail.properties) {
        if (isAttributeProperty(p)) {
          // Compiles only if the guard narrows to AttributePropertyResponse.
          const datatype: Datatype = p.datatype;
          datatypes.push(datatype);
        }
        if (isRelationshipProperty(p)) {
          // Compiles only if the guard narrows to RelationshipPropertyResponse.
          const target: string = p.targetTypeIri;
          targets.push(target);
        }
      }

      expect(datatypes).toEqual(['STRING', 'STRING', 'INTEGER', 'DECIMAL', 'DATE_TIME', 'STRING']);
      expect(targets).toEqual([`${REF}Task`, `${REF}Person`]);
    });

    it('return true for exactly one of the two guards per property, keyed off kind', () => {
      const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;

      for (const p of detail.properties) {
        expect(isAttributeProperty(p)).toBe(p.kind === 'attribute');
        expect(isRelationshipProperty(p)).toBe(p.kind === 'relationship');
        expect(isAttributeProperty(p)).not.toBe(isRelationshipProperty(p));
      }
    });
  });

  describe('state machine descriptors', () => {
    it('StateMachineResponse and StateResponse mirror the Java records', () => {
      expectTypeOf<keyof StateMachineResponse>().toEqualTypeOf<
        'iri' | 'states' | 'initialState' | 'transitions'
      >();
      expectTypeOf<StateMachineResponse['states']>().toEqualTypeOf<readonly StateResponse[]>();
      expectTypeOf<StateMachineResponse['transitions']>().toEqualTypeOf<
        readonly TransitionSummaryResponse[]
      >();
      expectTypeOf<keyof StateResponse>().toEqualTypeOf<'iri' | 'name' | 'label' | 'displayOrder'>();
      expectTypeOf<StateResponse['displayOrder']>().toEqualTypeOf<number>();
    });

    it('TransitionSummaryResponse carries trigger kind plus nullable after/signalName and a non-null watch array', () => {
      expectTypeOf<keyof TransitionSummaryResponse>().toEqualTypeOf<
        | 'name'
        | 'from'
        | 'to'
        | 'hasGuard'
        | 'trigger'
        | 'after'
        | 'signalName'
        | 'watch'
        | 'label'
        | 'guard'
        | 'guardMessage'
        | 'actions'
      >();
      expectTypeOf<TransitionSummaryResponse['trigger']>().toEqualTypeOf<TriggerKind>();
      expectTypeOf<TransitionSummaryResponse['after']>().toEqualTypeOf<string | null>();
      expectTypeOf<TransitionSummaryResponse['signalName']>().toEqualTypeOf<string | null>();
      expectTypeOf<TransitionSummaryResponse['watch']>().toEqualTypeOf<readonly string[]>();
    });

    it('fixture transitions render one trigger kind each for the automated ones, and USER_ACTION for the rest', () => {
      const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;
      const transitions = detail.stateMachine?.transitions ?? [];
      const byName = (name: string): TransitionSummaryResponse | undefined =>
        transitions.find((t) => t.name === name);

      expect(byName('autoClose')).toMatchObject({
        trigger: 'ON_CHANGE',
        watch: ['belongsToProject'],
        after: null,
        signalName: null,
      });
      expect(byName('expireHold')).toMatchObject({
        trigger: 'TIMER',
        after: 'PT72H',
        signalName: null,
        watch: [],
      });
      expect(byName('reopen')).toMatchObject({
        trigger: 'EXTERNAL_SIGNAL',
        signalName: 'reopen',
        after: null,
        watch: [],
      });
      for (const name of ['activate', 'hold', 'resume', 'close']) {
        expect(byName(name)?.trigger).toBe('USER_ACTION');
      }
    });
  });

  describe('objects, queries and transitions', () => {
    it('BusinessObjectResponse has a nullable state and a nested AuditResponse with ISO-8601 instant strings', () => {
      expectTypeOf<keyof BusinessObjectResponse>().toEqualTypeOf<
        | 'id'
        | 'type'
        | 'typeIri'
        | 'version'
        | 'state'
        | 'properties'
        | 'audit'
        | 'references'
        | 'related'
      >();
      expectTypeOf<BusinessObjectResponse['state']>().toEqualTypeOf<string | null>();
      expectTypeOf<BusinessObjectResponse['version']>().toEqualTypeOf<number>();
      expectTypeOf<BusinessObjectResponse['audit']>().toEqualTypeOf<AuditResponse>();
      expectTypeOf<keyof AuditResponse>().toEqualTypeOf<
        'createdAt' | 'createdBy' | 'updatedAt' | 'updatedBy'
      >();
      expectTypeOf<AuditResponse['createdAt']>().toEqualTypeOf<string>();

      const task: BusinessObjectResponse = {
        id: '3f1c2a8e-5b7d-4e0f-9a61-2c4d8e6f0b13',
        type: 'Task',
        typeIri: `${REF}Task`,
        version: 0,
        state: null,
        properties: { title: ['Write specs'], estimatedHours: 2.5, assignedTo: null },
        audit: {
          createdAt: '2026-09-28T10:15:30Z',
          createdBy: 'anonymous',
          updatedAt: '2026-09-28T10:15:30Z',
          updatedBy: 'anonymous',
        },
      };
      expect(task.state).toBeNull();
      expect(task.properties['estimatedHours']).toBe(2.5);
    });

    it('QueryResultResponse carries paging numbers and facets keyed by property short name', () => {
      expectTypeOf<keyof QueryResultResponse>().toEqualTypeOf<
        'items' | 'page' | 'size' | 'totalItems' | 'totalPages' | 'facets'
      >();
      expectTypeOf<QueryResultResponse['items']>().toEqualTypeOf<readonly BusinessObjectResponse[]>();
      expectTypeOf<QueryResultResponse['facets'][string]>().toEqualTypeOf<
        readonly FacetBucketResponse[]
      >();
      expectTypeOf<keyof FacetBucketResponse>().toEqualTypeOf<'value' | 'count' | 'id' | 'label'>();

      const result: QueryResultResponse = {
        items: [],
        page: 0,
        size: 20,
        totalItems: 0,
        totalPages: 0,
        facets: { status: [{ value: 'open', count: 3 }] },
      };
      expect(result.facets['status']?.[0]?.count).toBe(3);
    });

    it('CreateObjectRequest and UpdateObjectRequest mirror the Java records, with an optional nullable version', () => {
      expectTypeOf<keyof CreateObjectRequest>().toEqualTypeOf<'properties'>();
      expectTypeOf<keyof UpdateObjectRequest>().toEqualTypeOf<'version' | 'properties'>();
      expectTypeOf<UpdateObjectRequest['version']>().toEqualTypeOf<number | null | undefined>();

      const create: CreateObjectRequest = { properties: { title: ['Kickoff'] } };
      const viaIfMatch: UpdateObjectRequest = { properties: { title: ['Kickoff'] } };
      const explicitNull: UpdateObjectRequest = { version: null, properties: {} };
      const withVersion: UpdateObjectRequest = { version: 4, properties: {} };
      expect([create, viaIfMatch, explicitNull, withVersion]).toHaveLength(4);
    });

    it('TransitionRequest accepts a numeric or null expectedVersion; TransitionResponse has a nullable reason', () => {
      expectTypeOf<keyof TransitionRequest>().toEqualTypeOf<'expectedVersion'>();
      expectTypeOf<NonNullable<TransitionRequest['expectedVersion']>>().toEqualTypeOf<number>();
      const withVersion: TransitionRequest = { expectedVersion: 2 };
      const viaIfMatch: TransitionRequest = { expectedVersion: null };
      expect([withVersion, viaIfMatch]).toHaveLength(2);

      expectTypeOf<keyof TransitionResponse>().toEqualTypeOf<
        'name' | 'available' | 'reason' | 'label'
      >();
      expectTypeOf<TransitionResponse['reason']>().toEqualTypeOf<string | null>();
    });
  });

  describe('ontology, identity and errors', () => {
    it('OntologyIssue has a nullable subjectIri; OntologyReportResponse and OntologyImportResponse carry issues', () => {
      expectTypeOf<keyof OntologyIssue>().toEqualTypeOf<
        'severity' | 'subjectIri' | 'message' | 'code' | 'line' | 'column'
      >();
      expectTypeOf<OntologyIssue['subjectIri']>().toEqualTypeOf<string | null>();
      expectTypeOf<OntologyIssue['severity']>().toExtend<string>();

      expectTypeOf<keyof OntologyReportResponse>().toEqualTypeOf<'consistent' | 'issues'>();
      expectTypeOf<OntologyReportResponse['issues']>().toEqualTypeOf<readonly OntologyIssue[]>();

      expectTypeOf<keyof OntologyImportResponse>().toEqualTypeOf<
        'accepted' | 'typeCount' | 'consistent' | 'issues' | 'dryRun'
      >();
      expectTypeOf<OntologyImportResponse['issues']>().toEqualTypeOf<readonly OntologyIssue[]>();

      const report: OntologyReportResponse = {
        consistent: false,
        issues: [{ severity: 'ERROR', subjectIri: null, message: 'Ontology is inconsistent' }],
      };
      expect(report.issues[0]?.subjectIri).toBeNull();
    });

    it('WhoAmIResponse carries tenant, principal, displayName, roles and a nested decision', () => {
      expectTypeOf<keyof WhoAmIResponse>().toEqualTypeOf<
        'tenant' | 'principal' | 'displayName' | 'roles' | 'decision'
      >();
      expectTypeOf<WhoAmIResponse['roles']>().toEqualTypeOf<readonly string[]>();
      expectTypeOf<keyof WhoAmIResponse['decision']>().toEqualTypeOf<'allowed' | 'reason'>();
      expectTypeOf<WhoAmIResponse['decision']['allowed']>().toEqualTypeOf<boolean>();
    });

    it('ErrorResponse is the legacy {message} body and ViolationResponse has nullable property/propertyIri', () => {
      expectTypeOf<keyof ErrorResponse>().toEqualTypeOf<'message'>();
      expectTypeOf<ErrorResponse['message']>().toEqualTypeOf<string>();

      expectTypeOf<keyof ViolationResponse>().toEqualTypeOf<'property' | 'propertyIri' | 'message'>();
      expectTypeOf<ViolationResponse['property']>().toEqualTypeOf<string | null>();
      expectTypeOf<ViolationResponse['propertyIri']>().toEqualTypeOf<string | null>();

      const objectLevel: ViolationResponse = {
        property: null,
        propertyIri: null,
        message: 'Object-level constraint failed',
      };
      expect(objectLevel.property).toBeNull();
    });
  });

  describe('additive members of the new contracts', () => {
    const TASK_ID = '3f1c2a8e-5b7d-4e0f-9a61-2c4d8e6f0b13';
    const PROJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';
    const PERSON_ID = '8a2d4f6b-1c3e-4a5b-9d7f-0e2c4a6b8d10';
    const AUDIT: AuditResponse = {
      createdAt: '2026-09-28T10:15:30Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-28T10:15:30Z',
      updatedBy: 'anonymous',
    };

    it('an existing row without references or related still type-checks', () => {
      const existing: BusinessObjectResponse = {
        id: TASK_ID,
        type: 'Task',
        typeIri: `${REF}Task`,
        version: 0,
        state: null,
        properties: { title: ['Write specs'], belongsToProject: PROJECT_ID },
        audit: AUDIT,
      };

      expect(existing.references).toBeUndefined();
      expect(existing.related).toBeUndefined();
    });

    it('BusinessObjectResponse carries references, one value per single relationship and a list per many', () => {
      const row: BusinessObjectResponse = {
        id: TASK_ID,
        type: 'Task',
        typeIri: `${REF}Task`,
        version: 1,
        state: 'Open',
        properties: { belongsToProject: PROJECT_ID, assignedTo: [PERSON_ID] },
        audit: AUDIT,
        references: {
          belongsToProject: { id: PROJECT_ID, type: 'Project', label: 'Alpha' },
          assignedTo: [{ id: PERSON_ID, type: 'Person', label: null }],
        },
      };

      expect(row.references?.['belongsToProject']).toEqual({
        id: PROJECT_ID,
        type: 'Project',
        label: 'Alpha',
      });
      expect(row.properties['belongsToProject']).toBe(PROJECT_ID);
    });

    it('ReferenceResponse has a nullable label, and a ReferenceValue is one reference or a list', () => {
      expectTypeOf<keyof ReferenceResponse>().toEqualTypeOf<'id' | 'type' | 'label'>();
      expectTypeOf<ReferenceResponse['label']>().toEqualTypeOf<string | null>();

      const single: ReferenceValue = { id: PROJECT_ID, type: 'Project', label: 'Alpha' };
      const list: ReferenceValue = [{ id: PERSON_ID, type: 'Person', label: null }];
      expect(Array.isArray(single)).toBe(false);
      expect(Array.isArray(list)).toBe(true);
    });

    it('RelatedObjectResponse is a business object without its own related member', () => {
      expectTypeOf<RelatedObjectResponse>().not.toHaveProperty('related');

      const project: RelatedObjectResponse = {
        id: PROJECT_ID,
        type: 'Project',
        typeIri: `${REF}Project`,
        version: 2,
        state: 'Active',
        properties: { title: 'Alpha' },
        audit: AUDIT,
        references: { owner: { id: PERSON_ID, type: 'Person', label: 'Ann' } },
      };
      expect(project.references?.['owner']).toBeDefined();
    });

    it('NeighbourObjectResponse has a nullable label and state', () => {
      expectTypeOf<keyof NeighbourObjectResponse>().toEqualTypeOf<
        'id' | 'type' | 'label' | 'state'
      >();

      const neighbour: NeighbourObjectResponse = {
        id: PROJECT_ID,
        type: 'Project',
        label: null,
        state: null,
      };
      expect(neighbour.label).toBeNull();
    });

    it('OutgoingNeighbourhoodResponse has a nullable max cardinality and a total', () => {
      const group: OutgoingNeighbourhoodResponse = {
        relationship: 'belongsToProject',
        relationshipIri: `${REF}belongsToProject`,
        label: 'Belongs To Project',
        targetType: 'Project',
        maxCardinality: null,
        total: 0,
        items: [],
      };

      expectTypeOf<OutgoingNeighbourhoodResponse['maxCardinality']>().toEqualTypeOf<
        number | null
      >();
      expect(group.items).toHaveLength(0);
    });

    it('IncomingNeighbourhoodResponse carries sourceType, total and a completeness flag', () => {
      const group: IncomingNeighbourhoodResponse = {
        relationship: 'assignedTo',
        relationshipIri: `${REF}assignedTo`,
        sourceType: 'Task',
        label: 'Assigned To',
        total: 42,
        complete: false,
        items: [{ id: TASK_ID, type: 'Task', label: 'Write specs', state: 'Open' }],
      };

      expect(group.complete).toBe(false);
      expect(group.items[0]?.state).toBe('Open');
    });

    it('NeighbourhoodResponse joins the object with its outgoing and incoming groups', () => {
      const object: NeighbourObjectResponse = {
        id: TASK_ID,
        type: 'Task',
        label: 'Write specs',
        state: 'Open',
      };
      const neighbourhood: NeighbourhoodResponse = { object, outgoing: [], incoming: [] };

      expectTypeOf<keyof NeighbourhoodResponse>().toEqualTypeOf<
        'object' | 'outgoing' | 'incoming'
      >();
      expect(neighbourhood.object.id).toBe(TASK_ID);
    });

    it('ActionResponse is one of four kinds, each discriminated by kind', () => {
      expectTypeOf<ActionKind>().toEqualTypeOf<
        'SET_PROPERTY' | 'CREATE_OBJECT' | 'WEBHOOK' | 'LOG'
      >();

      const actions: readonly ActionResponse[] = [
        { kind: 'SET_PROPERTY', property: 'status', value: 'Done', expression: null },
        {
          kind: 'CREATE_OBJECT',
          type: 'Task',
          properties: [{ property: 'name', value: 'Follow up', expression: null }],
        },
        { kind: 'WEBHOOK', url: 'https://example.org/hook', method: 'POST', body: null },
        { kind: 'LOG', message: 'Closed' },
      ];
      expect(actions.map((action) => action.kind)).toEqual([
        'SET_PROPERTY',
        'CREATE_OBJECT',
        'WEBHOOK',
        'LOG',
      ]);
    });

    it('TransitionSummaryResponse accepts label, guard, guardMessage and actions', () => {
      const approve: TransitionSummaryResponse = {
        name: 'approve',
        from: 'Draft',
        to: 'Active',
        hasGuard: true,
        trigger: 'USER_ACTION',
        after: null,
        signalName: null,
        watch: [],
        label: 'Approve',
        guard: 'self.amount > 5',
        guardMessage: 'Amount must exceed 5',
        actions: [{ kind: 'LOG', message: 'Approved' }],
      };

      expect(approve.actions?.[0]?.kind).toBe('LOG');
    });

    it('TransitionResponse accepts a label', () => {
      const transition: TransitionResponse = {
        name: 'approve',
        available: true,
        reason: null,
        label: 'Approve',
      };

      expect(transition.label).toBe('Approve');
    });

    it('AttributePropertyResponse may declare filterable, sortable and operators', () => {
      const amount: AttributePropertyResponse = {
        kind: 'attribute',
        iri: `${REF}amount`,
        name: 'amount',
        label: 'Amount',
        order: 2,
        group: null,
        hidden: false,
        facet: false,
        indexed: true,
        searchable: false,
        readOnly: false,
        cardinalityMin: 0,
        cardinalityMax: 1,
        datatype: 'INTEGER',
        derivation: null,
        filterable: true,
        sortable: true,
        operators: ['eq', 'lt', 'gte'],
      };

      expectTypeOf<AttributePropertyResponse['operators']>().toEqualTypeOf<
        readonly FilterOperator[] | undefined
      >();
      expect(amount.operators).toEqual(['eq', 'lt', 'gte']);
    });

    it('FacetBucketResponse carries id and label for a relationship and only value and count for an attribute', () => {
      const relationship: FacetBucketResponse = {
        value: PROJECT_ID,
        count: 3,
        id: PROJECT_ID,
        label: 'Alpha',
      };
      const attribute: FacetBucketResponse = { value: 'open', count: 2 };

      expect(relationship.label).toBe('Alpha');
      expect(attribute.id).toBeUndefined();
    });

    it('PageResponse wraps run items in the page envelope without facets', () => {
      expectTypeOf<keyof PageResponse<RunResponse>>().toEqualTypeOf<
        'items' | 'page' | 'size' | 'totalItems' | 'totalPages'
      >();

      const page: PageResponse<RunResponse> = {
        items: [],
        page: 0,
        size: 20,
        totalItems: 0,
        totalPages: 0,
      };
      expect(page.items).toHaveLength(0);
    });

    it('RunResponse allows null for every member except id, occurredAt and outcome', () => {
      expectTypeOf<RunResponse['trigger']>().toEqualTypeOf<TriggerKind | null>();

      const timerFailure: RunResponse = {
        id: 'run-0001',
        occurredAt: '2026-11-02T08:00:00Z',
        outcome: 'FAILED',
        transition: null,
        transitionLabel: null,
        trigger: null,
        objectId: null,
        objectLabel: null,
        fromState: null,
        toState: null,
        principal: null,
        cause: 'Timer expired without a target',
      };
      expect(timerFailure.transition).toBeNull();
    });

    it('AutomationSummaryResponse counts objects per state and runs per transition', () => {
      const draftCount: AutomationStateCountResponse = { state: 'Draft', objects: 12 };
      const expiry: AutomationTransitionSummaryResponse = {
        name: 'expireHold',
        trigger: 'TIMER',
        fired: 4,
        failed: 1,
        waiting: 2,
        nextDueAt: '2026-11-03T08:00:00Z',
      };
      const summary: AutomationSummaryResponse = {
        running: true,
        states: [draftCount],
        transitions: [expiry],
        waitingDerived: true,
      };

      expectTypeOf<AutomationTransitionSummaryResponse['nextDueAt']>().toEqualTypeOf<
        string | null
      >();
      expect(summary.transitions[0]?.waiting).toBe(2);
    });

    it('DryRunRequest takes an optional state, properties and guard', () => {
      expectTypeOf<keyof DryRunRequest>().toEqualTypeOf<'state' | 'properties' | 'guard'>();

      const stateOnly: DryRunRequest = { state: null };
      const guardOverride: DryRunRequest = {
        state: 'Draft',
        properties: { amount: 5 },
        guard: 'self.amount > 5',
      };
      expect([stateOnly, guardOverride]).toHaveLength(2);
    });

    it('DryRunResponse reports a guard error inside guard, and a null guard without a guard', () => {
      const failing: DryRunResponse = {
        transition: 'approve',
        label: 'Approve',
        trigger: 'USER_ACTION',
        fromState: 'Draft',
        toState: 'Active',
        available: true,
        reason: null,
        guard: {
          expression: 'self.amount > 5',
          result: null,
          error: { message: 'Unknown property foo', line: 1, column: 6 },
        },
        actions: [],
      };
      const unguarded: DryRunResponse = { ...failing, guard: null };

      expectTypeOf<keyof ExpressionErrorResponse>().toEqualTypeOf<
        'message' | 'line' | 'column'
      >();
      expect(failing.guard?.error?.line).toBe(1);
      expect(unguarded.guard).toBeNull();
    });

    it('ExpressionValidationResponse lists diagnostics whose positions may be null', () => {
      const result: ExpressionValidationResponse = {
        valid: false,
        diagnostics: [
          { severity: 'ERROR', message: 'Unexpected token', line: 1, column: 12, length: 2 },
          {
            severity: 'WARNING',
            message: 'Unused name',
            line: null,
            column: null,
            length: null,
          },
        ],
        unknownProperties: ['foo'],
      };

      expectTypeOf<ExpressionDiagnosticResponse['severity']>().toEqualTypeOf<
        'ERROR' | 'WARNING'
      >();
      expect(result.diagnostics[1]?.line).toBeNull();
    });

    it('FilterCompletionResponse carries the replaced range, suggestions and a nullable error', () => {
      const suggestion: FilterSuggestionResponse = {
        kind: 'field',
        text: 'belongsToProject',
        insert: 'belongsToProject',
        detail: 'relationship to Project',
      };
      const problem: FilterErrorResponse = {
        message: 'Expected a value',
        offset: 15,
        line: null,
        column: null,
        length: null,
      };
      const completion: FilterCompletionResponse = {
        complete: false,
        replaceFrom: 12,
        replaceTo: 15,
        suggestions: [suggestion],
        error: problem,
      };

      expectTypeOf<keyof FilterCompletionResponse>().toEqualTypeOf<
        'complete' | 'replaceFrom' | 'replaceTo' | 'suggestions' | 'error'
      >();
      expectTypeOf<FilterSuggestionResponse['kind']>().toEqualTypeOf<
        'field' | 'path' | 'operator' | 'keyword' | 'value'
      >();
      expect(completion.replaceTo - completion.replaceFrom).toBe(3);
    });

    it('SuggestionsResponse items carry a value, and a count only for a facetable property', () => {
      const facetable: SuggestionItemResponse = { value: 'Ann', count: 3 };
      const scanned: SuggestionItemResponse = { value: 'Alpha' };
      const owners: SuggestionsResponse = {
        property: 'owner',
        approximate: false,
        items: [facetable],
      };
      const titles: SuggestionsResponse = {
        property: 'title',
        approximate: true,
        items: [scanned],
      };

      expectTypeOf<keyof SuggestionItemResponse>().toEqualTypeOf<'value' | 'label' | 'count'>();
      expect(owners.items[0]?.count).toBe(3);
      expect(titles.items[0]?.count).toBeUndefined();
    });

    it('RangeResponse has nullable min and max bounds', () => {
      const amount: RangeResponse = { property: 'amount', min: '1', max: null, approximate: false };

      expectTypeOf<RangeResponse['max']>().toEqualTypeOf<string | null>();
      expect(amount.min).toBe('1');
    });

    it('VocabularyResponse lists datatypes, flags, kinds with parameters, derivations and operators', () => {
      const vocabulary: VocabularyResponse = {
        datatypes: [
          {
            name: 'INTEGER',
            label: 'Whole number',
            description: 'A 32-bit integer.',
            xsd: 'xsd:int',
            operators: ['eq', 'lt', 'gte'],
          },
        ],
        propertyFlags: [
          {
            name: 'filterable',
            label: 'Filterable',
            description: 'Can be filtered.',
            iri: `${REF}filterable`,
            valueType: 'boolean',
            appliesTo: ['attribute', 'relationship'],
          },
        ],
        triggerKinds: [
          {
            kind: 'TIMER',
            label: 'Timer',
            description: 'Fires after a delay.',
            parameters: [
              {
                name: 'after',
                iri: `${REF}after`,
                label: 'After',
                description: 'An ISO-8601 duration.',
                valueType: 'iso-duration',
                required: true,
                choices: null,
              },
            ],
          },
        ],
        actionKinds: [
          {
            kind: 'WEBHOOK',
            label: 'Webhook',
            description: 'Calls a URL.',
            parameters: [
              {
                name: 'method',
                iri: `${REF}method`,
                label: 'Method',
                description: 'The HTTP method.',
                valueType: 'choice',
                required: true,
                choices: [{ value: 'POST', label: 'POST' }],
              },
            ],
          },
        ],
        derivations: [
          { kind: 'rollup', label: 'Rollup', description: 'Aggregates related values.', parameters: [] },
        ],
        criterionOperators: [{ name: 'eq', label: 'Equals', iri: `${REF}eq` }],
      };

      expectTypeOf<keyof VocabularyResponse>().toEqualTypeOf<
        | 'datatypes'
        | 'propertyFlags'
        | 'triggerKinds'
        | 'actionKinds'
        | 'derivations'
        | 'criterionOperators'
      >();
      expect(vocabulary.actionKinds[0]?.parameters[0]?.choices?.[0]?.value).toBe('POST');
    });

    it('SettingsResponse nests each adapter, with null for an unset adapter', () => {
      const settings: SettingsResponse = {
        apiBasePath: '/api',
        authorization: { adapter: 'permit-all' },
        ontology: { reasoner: 'owl' },
        validation: { adapter: null },
        expression: { adapter: 'jexl' },
        persistence: { adapter: 'postgres' },
        automation: { adapter: 'inprocess', running: true },
        jsonLd: { enabled: true },
      };

      expectTypeOf<SettingsResponse['automation']['adapter']>().toEqualTypeOf<
        'inprocess' | 'temporal' | 'none'
      >();
      expect(settings.validation.adapter).toBeNull();
    });

    it('OntologyIssueResponse adds code, line and column, and OntologyIssue aliases it', () => {
      expectTypeOf<OntologyIssue>().toEqualTypeOf<OntologyIssueResponse>();

      const syntax: OntologyIssueResponse = {
        severity: 'ERROR',
        subjectIri: null,
        message: 'Unexpected token',
        code: 'SYNTAX_ERROR',
        line: 3,
        column: 7,
      };
      const plain: OntologyIssue = {
        severity: 'WARNING',
        subjectIri: 'https://example.org/A',
        message: 'No label',
      };

      expect(syntax.line).toBe(3);
      expect(plain.code).toBeUndefined();
    });

    it('OntologyImportResponse reports dryRun as true for a dry run and false for an import', () => {
      const imported: OntologyImportResponse = {
        accepted: true,
        typeCount: 2,
        consistent: true,
        issues: [],
        dryRun: false,
      };
      const checked: OntologyImportResponse = {
        accepted: true,
        typeCount: 2,
        consistent: true,
        issues: [],
        dryRun: true,
      };

      expect(imported.dryRun).toBe(false);
      expect(checked.dryRun).toBe(true);
    });
  });
});
