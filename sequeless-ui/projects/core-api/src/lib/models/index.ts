import type { FilterOperator } from '../query/browse-query';

export type Datatype =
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
  | 'ANY_URI';

export type TriggerKind = 'USER_ACTION' | 'ON_CHANGE' | 'TIMER' | 'EXTERNAL_SIGNAL';

export interface DerivationResponse {
  kind: 'rollup' | 'plugin';
  summary: string;
  materialised: boolean;
}

export interface AttributePropertyResponse {
  kind: 'attribute';
  iri: string;
  name: string;
  label: string;
  order: number;
  group: string | null;
  hidden: boolean;
  facet: boolean;
  indexed: boolean;
  searchable: boolean;
  readOnly: boolean;
  cardinalityMin: number;
  cardinalityMax: number | null;
  datatype: Datatype;
  derivation: DerivationResponse | null;
  filterable?: boolean;
  sortable?: boolean;
  operators?: readonly FilterOperator[];
}

export interface RelationshipPropertyResponse {
  kind: 'relationship';
  iri: string;
  name: string;
  label: string;
  order: number;
  group: string | null;
  hidden: boolean;
  facet: boolean;
  indexed: boolean;
  searchable: boolean;
  readOnly: boolean;
  cardinalityMin: number;
  cardinalityMax: number | null;
  targetTypeIri: string;
  inverseIri: string | null;
  transitive: boolean;
  derivation: DerivationResponse | null;
  filterable?: boolean;
  sortable?: boolean;
  operators?: readonly FilterOperator[];
}

export type PropertyResponse = AttributePropertyResponse | RelationshipPropertyResponse;

export function isAttributeProperty(p: PropertyResponse): p is AttributePropertyResponse {
  return p.kind === 'attribute';
}

export function isRelationshipProperty(p: PropertyResponse): p is RelationshipPropertyResponse {
  return p.kind === 'relationship';
}

export interface StateResponse {
  iri: string;
  name: string;
  label: string;
  displayOrder: number;
}

export interface TransitionSummaryResponse {
  name: string;
  from: string;
  to: string;
  hasGuard: boolean;
  trigger: TriggerKind;
  after: string | null;
  signalName: string | null;
  watch: readonly string[];
  label?: string;
  guard?: string | null;
  guardMessage?: string | null;
  actions?: readonly ActionResponse[];
}

export interface StateMachineResponse {
  iri: string;
  states: readonly StateResponse[];
  initialState: string;
  transitions: readonly TransitionSummaryResponse[];
}

export interface TypeSummaryResponse {
  iri: string;
  name: string;
  label: string;
  abstract: boolean;
  superTypes: readonly string[];
}

export interface TypeDetailResponse {
  iri: string;
  name: string;
  label: string;
  abstract: boolean;
  superTypes: readonly string[];
  group: string | null;
  hidden: boolean;
  properties: readonly PropertyResponse[];
  stateMachine: StateMachineResponse | null;
}

export interface AuditResponse {
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface BusinessObjectResponse {
  id: string;
  type: string;
  typeIri: string;
  version: number;
  state: string | null;
  properties: Record<string, unknown>;
  audit: AuditResponse;
  references?: Readonly<Record<string, ReferenceValue>>;
  related?: Readonly<Record<string, readonly RelatedObjectResponse[]>>;
}

export interface FacetBucketResponse {
  value: string;
  count: number;
  id?: string;
  label?: string;
}

export interface QueryResultResponse {
  items: readonly BusinessObjectResponse[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  facets: Record<string, readonly FacetBucketResponse[]>;
}

export interface CreateObjectRequest {
  properties: Record<string, unknown>;
}

export interface UpdateObjectRequest {
  version?: number | null;
  properties: Record<string, unknown>;
}

export interface TransitionRequest {
  expectedVersion?: number | null;
}

export interface TransitionResponse {
  name: string;
  available: boolean;
  reason: string | null;
  label?: string;
}

export interface OntologyIssueResponse {
  severity: string;
  subjectIri: string | null;
  message: string;
  code?: string | null;
  line?: number | null;
  column?: number | null;
}

export type OntologyIssue = OntologyIssueResponse;

export interface OntologyReportResponse {
  consistent: boolean;
  issues: readonly OntologyIssue[];
}

export interface OntologyImportResponse {
  accepted: boolean;
  typeCount: number;
  consistent: boolean;
  issues: readonly OntologyIssue[];
  dryRun?: boolean;
}

export interface WhoAmIResponse {
  tenant: string;
  principal: string;
  displayName: string;
  roles: readonly string[];
  decision: {
    allowed: boolean;
    reason: string;
  };
}

export interface ErrorResponse {
  message: string;
}

export interface ViolationResponse {
  property: string | null;
  propertyIri: string | null;
  message: string;
}

// ---- references and facet buckets
export interface ReferenceResponse {
  id: string;
  type: string;
  label: string | null;
}
export type ReferenceValue = ReferenceResponse | readonly ReferenceResponse[];

// ---- related objects and neighbourhood
export type RelatedObjectResponse = Omit<BusinessObjectResponse, 'related'>;

export interface NeighbourObjectResponse {
  id: string;
  type: string;
  label: string | null;
  state: string | null;
}
export interface OutgoingNeighbourhoodResponse {
  relationship: string;
  relationshipIri: string;
  label: string;
  targetType: string;
  maxCardinality: number | null;
  total: number;
  items: readonly NeighbourObjectResponse[];
}
export interface IncomingNeighbourhoodResponse {
  relationship: string;
  relationshipIri: string;
  sourceType: string;
  label: string;
  total: number;
  complete: boolean;
  items: readonly NeighbourObjectResponse[];
}
export interface NeighbourhoodResponse {
  object: NeighbourObjectResponse;
  outgoing: readonly OutgoingNeighbourhoodResponse[];
  incoming: readonly IncomingNeighbourhoodResponse[];
}

// ---- transition actions
export interface PropertyAssignmentResponse {
  property: string;
  value: unknown;
  expression: string | null;
}
export interface SetPropertyActionResponse {
  kind: 'SET_PROPERTY';
  property: string;
  value: unknown;
  expression: string | null;
}
export interface CreateObjectActionResponse {
  kind: 'CREATE_OBJECT';
  type: string;
  properties: readonly PropertyAssignmentResponse[];
}
export interface WebhookActionResponse {
  kind: 'WEBHOOK';
  url: string;
  method: string;
  body: string | null;
}
export interface LogActionResponse {
  kind: 'LOG';
  message: string;
}
export type ActionResponse =
  | SetPropertyActionResponse
  | CreateObjectActionResponse
  | WebhookActionResponse
  | LogActionResponse;
export type ActionKind = ActionResponse['kind'];

// ---- automation run history and summary
export interface PageResponse<T> {
  items: readonly T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

// Only id, occurredAt and outcome are always present. Timer failures carry no transition.
export interface RunResponse {
  id: string;
  occurredAt: string;
  outcome: 'FIRED' | 'FAILED';
  transition: string | null;
  transitionLabel: string | null;
  trigger: TriggerKind | null;
  objectId: string | null;
  objectLabel: string | null;
  fromState: string | null;
  toState: string | null;
  principal: string | null;
  cause: string | null;
}

export interface AutomationStateCountResponse {
  state: string;
  objects: number;
}

export interface AutomationTransitionSummaryResponse {
  name: string;
  trigger: TriggerKind | null;
  fired: number;
  failed: number;
  waiting: number;
  nextDueAt: string | null;
}

export interface AutomationSummaryResponse {
  running: boolean;
  states: readonly AutomationStateCountResponse[];
  transitions: readonly AutomationTransitionSummaryResponse[];
  waitingDerived: boolean;
}

// ---- dry run and expression validation
export interface ExpressionErrorResponse {
  message: string;
  line: number | null;
  column: number | null;
}

export interface DryRunRequest {
  state?: string | null;
  properties?: Record<string, unknown>;
  guard?: string;
}

export interface DryRunGuardResponse {
  expression: string | null;
  result: boolean | null;
  error: ExpressionErrorResponse | null;
}

export interface DryRunResponse {
  transition: string;
  label: string;
  trigger: TriggerKind;
  fromState: string;
  toState: string;
  available: boolean;
  reason: string | null;
  /** Null when the transition has no guard and the request gave none. */
  guard: DryRunGuardResponse | null;
  actions: readonly ActionResponse[];
}

export interface ExpressionDiagnosticResponse {
  severity: 'ERROR' | 'WARNING';
  message: string;
  line: number | null;
  column: number | null;
  length: number | null;
}

export interface ExpressionValidationResponse {
  valid: boolean;
  diagnostics: readonly ExpressionDiagnosticResponse[];
  unknownProperties: readonly string[];
}

// ---- filter language, suggestions and ranges
export interface FilterErrorResponse {
  message: string;
  offset: number | null;
  line: number | null;
  column: number | null;
  length: number | null;
}

export interface FilterSuggestionResponse {
  kind: 'field' | 'path' | 'operator' | 'keyword' | 'value';
  text: string;
  insert: string;
  detail: string | null;
}

export interface FilterCompletionResponse {
  /** True when the whole expression parses as a filter. */
  complete: boolean;
  /** Zero-based character offsets into the expression that a chosen suggestion replaces. */
  replaceFrom: number;
  replaceTo: number;
  suggestions: readonly FilterSuggestionResponse[];
  error: FilterErrorResponse | null;
}

export interface SuggestionItemResponse {
  value: string;
  label?: string | null;
  /** Present only for a facetable property. */
  count?: number | null;
}

export interface SuggestionsResponse {
  property: string;
  approximate: boolean;
  items: readonly SuggestionItemResponse[];
}

export interface RangeResponse {
  property: string;
  min: string | null;
  max: string | null;
  approximate: boolean;
}

// ---- vocabulary and settings
export interface VocabularyParameterResponse {
  name: string;
  iri: string;
  label: string;
  description: string;
  /** Unknown values are tolerated; the list is not closed. */
  valueType: string;
  required: boolean;
  /** Present only for a choice parameter. Null or absent otherwise. */
  choices?: readonly VocabularyChoiceResponse[] | null;
}

export interface VocabularyChoiceResponse {
  value: string;
  label: string;
}

export interface VocabularyDatatypeResponse {
  name: Datatype;
  label: string;
  description: string;
  xsd: string;
  operators: readonly FilterOperator[];
}

export interface VocabularyFlagResponse {
  name: string;
  label: string;
  description: string;
  iri: string;
  valueType: 'boolean' | 'integer' | 'text';
  appliesTo: readonly ('attribute' | 'relationship')[];
}

export interface VocabularyKindResponse<K extends string = string> {
  kind: K;
  label: string;
  description: string;
  parameters: readonly VocabularyParameterResponse[];
}

export interface VocabularyResponse {
  datatypes: readonly VocabularyDatatypeResponse[];
  propertyFlags: readonly VocabularyFlagResponse[];
  triggerKinds: readonly VocabularyKindResponse<TriggerKind>[];
  actionKinds: readonly VocabularyKindResponse<ActionKind>[];
  derivations: readonly VocabularyKindResponse[];
  criterionOperators: readonly { name: string; label: string; iri: string }[];
}

export interface SettingsResponse {
  apiBasePath: string;
  authorization: { adapter: string | null };
  ontology: { reasoner: string };
  validation: { adapter: string | null };
  expression: { adapter: string | null };
  persistence: { adapter: string | null };
  automation: { adapter: 'inprocess' | 'temporal' | 'none'; running: boolean };
  jsonLd: { enabled: boolean };
}

export * from './references';
