# U-CORE: core-api models and clients for the new contracts

- Repository: sequeless-prototype (`sequeless-ui`, project `core-api`).
- Issues: `Refs #290`.
- Wave: 1.
- Depends on: none. It is written from the index Section 5.3 contracts, so it does not wait for the API units.
- Can run in parallel with: every wave 1 unit, U-TOKENS, U-GRAPH, U-E2E, and the library and A-BOM1 units. It shares no file with them.

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred.
Line numbers refer to `origin/main` (72f3656) under `sequeless-ui/projects/core-api/src/`.

## Goal

The Angular code can call and type every endpoint of index 5.3 before the server serves it. Every change is additive (rule R1): today's responses still satisfy every existing type, and every existing method keeps its signature. Page units then tighten the optional members with a runtime check. Serves D4 (UI gate). It also removes the need for U-RES-1, U-OBJ-1, U-AUTO-RUNS and others to edit `core-api`.

## Owned files

All under `UI/core-api/src/` (`UI/` is `sequeless-ui/projects/`). Only this unit edits `UI/core-api/**` (index 5.9).

- edit `lib/models/index.ts`: add optional members, new interfaces (below).
- new `lib/models/references.ts`: helpers `referenceId`, `referenceIds`, `referenceLabel`, `referenceLabels`. Re-export it with one new last line in `lib/models/index.ts`: `export * from './references';`.
- new `lib/errors/problem-extensions.ts`: `problemErrors`, `currentOntologyVersion`.
- edit `lib/query/browse-query.ts`: optional `filter` and `expand` on `BrowseQueryState`; `toHttpParams` and `fromQueryParamMap` handle them.
- edit `lib/clients/objects-client.ts`, `types-client.ts`, `ontology-client.ts`.
- new `lib/clients/vocabulary-client.ts`, `settings-client.ts`, `automation-runs-client.ts`.
- edit `public-api.ts` (add the four new export lines) and `public-api.spec.ts`.
- edit specs: `lib/models/models.spec.ts`, `lib/query/browse-query.spec.ts`, `lib/clients/objects-client.spec.ts`, `types-client.spec.ts`, `ontology-client.spec.ts`.
- new specs: `lib/models/references.spec.ts`, `lib/errors/problem-extensions.spec.ts`, `lib/clients/vocabulary-client.spec.ts`, `settings-client.spec.ts`, `automation-runs-client.spec.ts`.

Reads only: `lib/errors/api-error.ts` (keeps its `ApiError` shape), `lib/http/etag.interceptor.ts` (no change needed: it only adds `If-Match` to `PUT`, `DELETE` and transition `POST` calls, lines 47-52 [C]), `lib/tokens.ts`, `projects/testing/src/lib/fixtures/project-type-detail.ts` (fixture used by `models.spec.ts`; it is not owned by this unit and must still compile).

## Contract

The existing read method is `load()` (`ontology-client.ts:28` [C]); it stays unchanged and `getWithEtag()` is added (index 5.8, decision 6). `import(turtle)` keeps returning `Observable<ImportOutcome>`; the `accepted` variant gains an `etag` member (see Clients).

The types below follow the API unit files field by field: A-LABELS (`references`, facet bucket), A-FILTER (completion), A-SUGGEST, A-RELATED (`related`, neighbourhood), A-DESC and A-TLABEL (descriptor actions, labels), A-VOCAB (`choices`, `iri`), A-HIST (runs, summary), A-DRYRUN, A-IMPORT (issue fields, ETag). Where a wire record omits a null member (A-LABELS facet `label`), the TypeScript member is optional.

Spec files that pin exports today: `public-api.spec.ts` (checks that listed names are defined, lines 51-73; it does not pin exact keys [C]), `lib/models/models.spec.ts` (pins `keyof` of each interface with `expectTypeOf`, so adding optional members changes lines 162, 187, 313, 354, 391, 423, 430 and 437 [C]), and `lib/core-api.spec.ts` (unrelated).

### Models (`lib/models/index.ts`)

Add to the end of the file. Add the `import type { FilterOperator } from '../query/browse-query';` line at the top (no cycle: `browse-query.ts` imports only `@angular/common/http`).

```ts
// ---- 5.3.1 references and facet buckets
export interface ReferenceResponse {
  id: string;
  type: string;
  label: string | null;
}
export type ReferenceValue = ReferenceResponse | readonly ReferenceResponse[];

// ---- 5.3.6 related objects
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
  relationshipIri: string;   // both group kinds carry it (ruling 13, index 5.3.6)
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

// ---- 5.3.7 actions on a transition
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

// ---- 5.3.9 run history
export type PageResponse<T> = {
  items: readonly T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
};
export interface RunResponse {
  id: string;
  occurredAt: string;
  outcome: 'FIRED' | 'FAILED';
  // A-HIST: every member except id, occurredAt and outcome can be null (a failure of a change event or a timer
  // has no transition name; a transition the current Ontology no longer has gives no label and no trigger).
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
export interface AutomationStateCountResponse { state: string; objects: number }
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

// ---- 5.3.10 dry run and expression validation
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
export interface DryRunResponse {
  transition: string;
  label: string;
  trigger: TriggerKind;
  fromState: string;
  toState: string;
  available: boolean;
  reason: string | null;
  /** null when the transition has no guard and none was given (A-DRYRUN). */
  guard: { expression: string | null; result: boolean | null; error: ExpressionErrorResponse | null } | null;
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

// ---- 5.3.4 and 5.3.5 filter language, suggestions, ranges
export interface FilterErrorResponse {
  message: string;
  offset: number | null;   // A-FILTER wire record uses boxed integers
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
  /** True exactly when the whole expression parses as a filter (5.3.4). */
  complete: boolean;
  /** Zero-based character offsets into `expression`: the text a chosen suggestion replaces. */
  replaceFrom: number;
  replaceTo: number;
  suggestions: readonly FilterSuggestionResponse[];
  error: FilterErrorResponse | null;
}
export interface SuggestionItemResponse { value: string; label?: string | null; count?: number | null }  // count only for facetable properties (A-SUGGEST)
export interface SuggestionsResponse { property: string; approximate: boolean; items: readonly SuggestionItemResponse[] }
export interface RangeResponse { property: string; min: string | null; max: string | null; approximate: boolean }

// ---- 5.3.8 vocabulary and settings
export interface VocabularyParameterResponse {
  name: string;
  iri: string;
  label: string;
  description: string;
  valueType: string;   // text, iso-duration, property, property-list, type, value, expression, template, choice, assignment-list, criterion-list, boolean (A-VOCAB); tolerate unknown values
  required: boolean;
  /** Empty or null unless `valueType` is `choice` (A-VOCAB sends null or a list; index 5.3.8 allows null). */
  choices?: readonly VocabularyChoiceResponse[] | null;
}
export interface VocabularyChoiceResponse { value: string; label: string }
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
```

Edit existing interfaces. Every added member is optional until the API unit lands:

- `AttributePropertyResponse` (line 22) and `RelationshipPropertyResponse` (line 40): add `filterable?: boolean; sortable?: boolean; operators?: readonly FilterOperator[];`.
- `TransitionSummaryResponse` (line 77): add `label?: string; guard?: string | null; guardMessage?: string | null; actions?: readonly ActionResponse[];`.
- `BusinessObjectResponse` (line 122): add `references?: Readonly<Record<string, ReferenceValue>>; related?: Readonly<Record<string, readonly RelatedObjectResponse[]>>;`.
- `FacetBucketResponse` (line 132): add `id?: string; label?: string;` (A-LABELS omits `label` when the target has none; the state facet omits it for an unknown state IRI, A-STATE).
- `TransitionResponse` (line 159): add `label?: string;`.
- `OntologyIssue` (line 165): rename the declaration to `OntologyIssueResponse` and add `code?: string | null; line?: number | null; column?: number | null;`. Keep the old name as `export type OntologyIssue = OntologyIssueResponse;` so no importer changes.
- `OntologyImportResponse` (line 176): add `dryRun?: boolean;`.

JSON-LD members (`@context`, `@id`, `@type`) are not typed. Code ignores `@`-keys (index 5.1).

### Helpers (`lib/models/references.ts`)

```ts
/** The id of a single-valued relationship value: a reference object, or today's bare id string. */
export function referenceId(value: unknown): string | null;
/** Every id of a relationship value: one for a single value, many for a list; empty for null. */
export function referenceIds(value: unknown): readonly string[];
/** The label of the first reference of `property`, else its bare id, else null. */
export function referenceLabel(row: BusinessObjectResponse, property: string): string | null;
/** Narrows `row.references?.[name]` (single or array) to a list; [] when absent. */
export function asReferenceList(value: ReferenceValue | undefined): readonly ReferenceResponse[];
/** Narrows it to one reference: the single value, the first of an array, else null. */
export function asReference(value: ReferenceValue | undefined): ReferenceResponse | null;
/** One label per value of `property`; falls back to the bare id when no label or no `references` entry exists. */
export function referenceLabels(row: BusinessObjectResponse, property: string): readonly string[];
```

Rules: read `row.references?.[property]` first; a `label` of `null` falls back to the entry's `id`; when `references` or the entry is absent, read `row.properties[property]` (a string, or an array of strings). Never throw on other shapes: return `null` or `[]`.

### Problem extensions (`lib/errors/problem-extensions.ts`)

```ts
export interface ProblemErrorItem { message: string; offset?: number | null; line?: number | null; column?: number | null; length?: number | null }
/** The `errors` list of an `invalid-filter` or `invalid-expression` problem; [] for any other ApiError. */
export function problemErrors(error: ApiError): readonly ProblemErrorItem[];
/** `currentVersion` of a `stale-ontology` problem as a string, else null. */
export function currentOntologyVersion(error: ApiError): string | null;
```

Both read `error.raw` (the problem body). `ApiError` itself does not change, because other specs build `ApiError` literals [I].

### Query state (`lib/query/browse-query.ts`)

Add to `BrowseQueryState` (line 29): `filter?: string; expand?: readonly string[];`. `toHttpParams` (line 78) sets `filter` when it is non-blank (value as typed; Angular encodes it) and `expand` as a comma list when non-empty. `fromQueryParamMap` (line 185) reads `filter` only when it is a non-empty string; it never reads `expand` (not a URL key, index 5.7). Both members stay absent when unused, so the existing `toEqual` checks in `browse-query.spec.ts` (for example the empty-map default at line 192) keep passing.

### Clients

`ObjectsClient` (`objects-client.ts`): keep `browse(type, state)` (line 25; it now sends `filter` and `expand` through the state). Change `get` (line 31) to `get(type, id, options?: { expand?: readonly string[] })`, sending `expand=a,b` only when given. Add:

| Method | Request |
|---|---|
| `filterCompletion(type, { expression, cursor?, limit? })` | `GET {base}/objects/{type}/filter-completion?expression=&cursor=&limit=` returns `FilterCompletionResponse` |
| `suggestions(type, property, { q?, limit? })` | `GET {base}/objects/{type}/properties/{property}/suggestions?q=&limit=` returns `SuggestionsResponse` |
| `range(type, property)` | `GET {base}/objects/{type}/properties/{property}/range` returns `RangeResponse` |
| `neighbourhood(type, id, { limit? } = {})` | `GET {base}/objects/{type}/{id}/neighbourhood?limit=` returns `NeighbourhoodResponse` |

Encode every path segment with `encodeURIComponent`. Pipe every call through `rethrowAsApiError(this.mapError)` like the existing methods.

`TypesClient`: `dryRun(type, transition, request: DryRunRequest)` is `POST {base}/types/{type}/transitions/{transition}/dry-run` returning `DryRunResponse`. `validateExpression(type, expression)` is `POST {base}/types/{type}/expressions/validate` with body `{ expression }` returning `ExpressionValidationResponse`.

`VocabularyClient` (`@Injectable({providedIn:'root'})`): `get(): Observable<VocabularyResponse>` on `GET {base}/vocabulary`. `SettingsClient`: `get(): Observable<SettingsResponse>` on `GET {base}/settings`. `AutomationRunsClient`: `runs(type, query: RunQuery = {})` on `GET {base}/automation/{type}/runs` with params `page, size, outcome, transition, objectId` (only those set) returning `PageResponse<RunResponse>`; `summary(type, days?: number)` on `GET {base}/automation/{type}/summary?days=` returning `AutomationSummaryResponse`. Export `interface RunQuery { page?: number; size?: number; outcome?: 'FIRED' | 'FAILED'; transition?: string; objectId?: string }`.

`OntologyClient`: add `getWithEtag(): Observable<OntologyWithEtag>` where `OntologyWithEtag = { turtle: string; etag: string | null }`. `ImportOutcome`'s `accepted` variant becomes `{ status: 'accepted'; response: OntologyImportResponse; etag?: string | null }`. `etag` is optional so today's literals (`ontology-client.spec.ts:61`, `import-flow.spec.ts:33` [C]) still type-check (rule R1, ruling 3). For a real accepted import it is the raw `ETag` header (quotes kept; the version after the import), and the key is omitted when the header is absent, so `ontology-client.spec.ts:61` (`toEqual({ status: 'accepted', response })`) passes unchanged. A dry run returns no `ETag` (A-IMPORT, index 5.3.11), so `etag` is absent. U-ONT-SAVE uses it and does not re-read. `getWithEtag` calls `GET {base}/ontology` with `observe: 'response'`, `responseType: 'text'` and `Accept: text/turtle`. Change `import` to `import(turtle: string, options: OntologyImportOptions = {})` with `OntologyImportOptions = { ifMatch?: string; dryRun?: boolean }`. With `dryRun` it adds the query parameter `mode=dryRun` and sends no `If-Match` header even when `ifMatch` is given (a dry run ignores it, ruling 3). Otherwise with `ifMatch` it adds the `If-Match` header: the value as given, wrapped in double quotes when it has none. Without options the request is byte-for-byte today's request. The 422 branch stays. A 409 `stale-ontology` and 428 are rethrown as `ApiError` like any other failure.

## Steps

1. Edit `models/index.ts` as above. Check: `models.spec.ts` compiles after step 9; every existing literal in other projects still type-checks (all new members optional).
2. Add `models/references.ts` and `errors/problem-extensions.ts`; export them. Check: new specs in step 8.
3. Edit `browse-query.ts`. Check: step 9 cases for `filter`.
4. Edit `objects-client.ts`, `types-client.ts`; add the three new clients. Check: step 10 request assertions.
5. Edit `ontology-client.ts`. Check: step 10 cases for `getWithEtag`, `ifMatch`, `dryRun`.
6. Edit `public-api.ts`: append `export * from './lib/errors/problem-extensions';`, `'./lib/clients/vocabulary-client'`, `'./lib/clients/settings-client'`, `'./lib/clients/automation-runs-client'`. (`models` already exports `references` through step 1.) Check: step 11.
7. Do not touch `etag.interceptor.ts`. Check: `etag.spec.ts` still passes unchanged.
8. Add specs `references.spec.ts` and `problem-extensions.spec.ts`.
9. Update `models.spec.ts` and `browse-query.spec.ts`.
10. Update the three client specs and add the three new ones.
11. Update `public-api.spec.ts`: add `VocabularyClient`, `SettingsClient`, `AutomationRunsClient`, `referenceId`, `referenceLabel`, `problemErrors` to `expectedNames` (line 52).

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`; D4, ruling 1). Playwright is not touched.

Changed specs:
- `lib/models/models.spec.ts`: extend the `keyof` unions at lines 162, 187 (add `filterable | sortable | operators`), 313 (`label | guard | guardMessage | actions`), 354 (`references | related`), 391 (`id | label`), 423 (`label`), 430 (`code | line | column`), 437 (`dryRun`). Add one `it` per new interface that assigns a sample literal from index 5.3 and one that assigns today's JSON to `BusinessObjectResponse` (proves additive).
- `lib/query/browse-query.spec.ts`: `emits filter when set`, `omits filter when blank`, `emits expand as a comma list`, `reads filter from a query map`, `ignores expand in a query map`, `round-trips a state with filter`.
- `objects-client.spec.ts`: `browse sends filter and expand`, `get sends expand only when given`, `filterCompletion` (also: the response keeps `replaceFrom`, `replaceTo`, `complete`), `suggestions`, `range`, `neighbourhood` (URL, method, params, encoded segments), `new methods route errors through the error mapper`.
- `types-client.spec.ts`: `dryRun posts the body`, `validateExpression posts {expression}`.
- `ontology-client.spec.ts`: `import returns the ETag of an accepted import`, `import omits etag when the header is absent`, `load is unchanged`, `getWithEtag returns turtle and the raw ETag`, `getWithEtag returns null etag when absent`, `import without options sends today's request`, `import with ifMatch quotes the value`, `import with dryRun adds mode=dryRun and sends no If-Match even when ifMatch is given`, `import with ifMatch given quoted keeps it`, `a 409 problem is rethrown as ApiError with slug stale-ontology`.
- `public-api.spec.ts`: names above.

New specs: `references.spec.ts` (`asReferenceList and asReference narrow a single value and an array`, `reads a reference object`, `falls back to the bare id`, `uses the id when the label is null`, `reads a list`, `returns null and [] for odd shapes`), `problem-extensions.spec.ts`, `vocabulary-client.spec.ts`, `settings-client.spec.ts`, `automation-runs-client.spec.ts` (only set params are sent).

## Acceptance checks

- `git grep -n "getWithEtag" -- sequeless-ui/projects/core-api/src/lib/clients/ontology-client.ts`: pass exit 0; fail exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -nE "class (VocabularyClient|SettingsClient|AutomationRunsClient)" -- sequeless-ui/projects/core-api/src`: pass three lines. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "load()" -- sequeless-ui/projects/core-api/src/lib/clients/ontology-client.ts`: pass exit 0 (the old method stays). Fail exit 1.
- `git diff --name-only origin/main -- sequeless-ui | grep -v '^sequeless-ui/projects/core-api/'`: pass no output. Fail: a file outside the project changed. (Passes on the unchanged tree; it guards the finished PR only.)
- D4 passes. The existing specs of every other project pass without edits (additive proof).

## Not in this unit

- Using the new methods in pages: U-RES-1, U-RES-2, U-OBJ-1, U-OBJ-2, U-AUTO-EDIT, U-AUTO-RUNS, U-ONT-SAVE.
- A by-id lookup for the relationship picker: U-PICKER (it adds the optional `labelFor?` to `RelationshipLookup` in the ui-kit, not here).
- Tightening optional members to required: page units, with a runtime check.
- Server behaviour and JSON-LD handling: the API units.

## Rollback

Revert the PR. Nothing is published; the project is built into the shell only.

## If blocked

- A type in index 5.3 is unclear: copy the JSON example of 5.3 into a typed literal in the spec, make the field optional or `unknown`, and add a code comment naming the section. Do not ask.
- A pinned `keyof` assertion cannot hold both old and new members: list old and new in the union; never delete a pinned name.
- An API unit has already merged with a different shape: follow the merged shape, keep the member optional, and say so in the PR.
- `FilterOperator` import causes a cycle: use `readonly string[]` for `operators` and say so.
