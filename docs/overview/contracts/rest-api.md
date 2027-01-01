# REST API contract

Status: the rows and sections this PR writes were checked against origin/main at 682242f.

Fourteen controllers serve the REST API. Five of them were in place at 05610c2. Four are in `sequeless-app/src/main/java/org/sequeless/app/rest/`: `ObjectsController`, `TypesController`, `OntologyController` and `WhoAmIController`. The `rest/hydra` subpackage holds the fifth, `DiscoveryController`. Each carries `@RestController` (`ObjectsController.java:89`, `OntologyController.java:39`, `TypesController.java:28`, `WhoAmIController.java:20`, `rest/hydra/DiscoveryController.java`, class annotation). Every path has the prefix `/api` by default. `ApiPathPrefixConfiguration` applies the prefix to the controllers in `org.sequeless.app.rest` (`sequeless-app/src/main/java/org/sequeless/app/config/ApiPathPrefixConfiguration.java:52`, `:81`). The prefix comes from `sequeless.api.base-path` (`sequeless-app/src/main/resources/application.yaml:9`), and it defaults to `/api` (`ApiPathPrefixConfiguration.java:61`). Nine newer controllers are in the same package, so the prefix applies to them too: `FilterCompletionController`, `ObjectSuggestionsController`, `ObjectNeighbourhoodController`, `VocabularyController`, `SettingsController`, `AutomationRunsController`, `TransitionDryRunController`, `ExpressionValidationController` and `TypeContextController`. Each carries `@RestController`.

The endpoint table names the controller method for each row. The discovery rows name methods, not line numbers. Other rows keep the line numbers from 05610c2, and so do the class citations in the introduction.

## Endpoints

The original rows follow the controller method order: `ObjectsController`, `TypesController`, `OntologyController`, `WhoAmIController` and `DiscoveryController`. New rows sit among the existing rows of their area. The status codes come from each method's `@ApiResponse` annotations and the codes that its body returns directly. The browse and read rows also list 406. The global codes are in the next section.

| Method | Path | Controller method | Request | Response | Status codes |
|---|---|---|---|---|---|
| GET | `/api/objects/{type}` | `ObjectsController.browse` (line 170) | Query parameters `page`, `size`, `q`, `sort`, `facets`, `filter`, `expand` and `filter[<property>][<op>]`. `sort` and `facets` accept `state`. | `QueryResultResponse` | 200, 400, 404, 406 |
| GET | `/api/objects/{type}/filter-completion` | `FilterCompletionController.complete` | Query parameters `expression`, `cursor` and `limit` | `FilterCompletionResponse` | 200, 400, 404 |
| GET | `/api/objects/{type}/properties/{property}/suggestions` | `ObjectSuggestionsController.suggestions` | Query parameters `q` and `limit` | `SuggestionsResponse` | 200, 400, 404 |
| GET | `/api/objects/{type}/properties/{property}/range` | `ObjectSuggestionsController.range` | None | `RangeResponse` | 200, 400, 404 |
| GET | `/api/objects/{type}/{id}` | `ObjectsController.read` (line 383) | Optional query parameter `expand` | `BusinessObjectResponse`, with `ETag` | 200, 400, 404, 406 |
| GET | `/api/objects/{type}/{id}/neighbourhood` | `ObjectNeighbourhoodController.neighbourhood` | Query parameters `limit` and `depth` | `NeighbourhoodResponse` | 200, 400, 404 |
| POST | `/api/objects/{type}` | `ObjectsController.add` (line 298) | `CreateObjectRequest` | `BusinessObjectResponse`, with `Location` and `ETag` | 201, 400, 404 |
| PUT | `/api/objects/{type}/{id}` | `ObjectsController.edit` (line 340) | `UpdateObjectRequest`, and optional `If-Match` | `BusinessObjectResponse`, with `ETag` | 200, 400, 404, 409, 428 |
| DELETE | `/api/objects/{type}/{id}?version={version}` | `ObjectsController.delete` (line 375) | Query `version`, or `If-Match` in its place | None | 204, 400, 404, 409, 428 |
| GET | `/api/objects/{type}/{id}/transitions` | `ObjectsController.transitions` (line 529) | None | `List<TransitionResponse>`. Each element carries `name`, `label`, `available` and `reason`. | 200, 404 |
| POST | `/api/objects/{type}/{id}/transitions/{name}` | `ObjectsController.fireTransition` (line 476) | Optional `TransitionRequest`, and optional `If-Match` | `BusinessObjectResponse`, with `ETag` | 200, 404, 409, 428 |
| POST | `/api/objects/{type}/{id}/signals/{name}` | `ObjectsController.signal` (line 525) | Optional JSON object. The controller passes it to `TransitionService.signal` as a `Map` (line 532). Its Javadoc says the body is not recorded or used (lines 499-500). | None | 202, 400, 404, 409 |
| GET | `/api/types` | `TypesController.listTypes` (line 44) | None | `List<TypeSummaryResponse>` | 200 (return value, no annotation) |
| GET | `/api/types/{nameOrIri:.+}` | `TypesController.describeType` (line 72) | None | `TypeDetailResponse`. Properties carry `filterable`, `sortable` and `operators`. Transitions carry `label`, `guard`, `guardMessage` and `actions`. | 200 (return value, no annotation) |
| GET | `/api/types/{type}/context` | `TypeContextController.context` | None | JSON-LD context document (`application/ld+json`), with `ETag` | 200, 404 |
| POST | `/api/types/{type}/transitions/{name}/dry-run` | `TransitionDryRunController.dryRun` | Optional `DryRunRequest` | `DryRunResponse` | 200, 400, 404 |
| POST | `/api/types/{type}/expressions/validate` | `ExpressionValidationController.validate` | `ExpressionValidationRequest` | `ExpressionValidationResponse` | 200, 400, 404 |
| POST | `/api/types/reload` | `TypesController.reload` (line 71) | None | `OntologyReportResponse` | 200 (return value, no annotation) |
| GET | `/api/vocabulary` | `VocabularyController.vocabulary` | None | `VocabularyResponse` | 200 |
| GET | `/api/settings` | `SettingsController.settings` | None | `SettingsResponse` | 200 |
| GET | `/api/automation/{type}/runs` | `AutomationRunsController.runs` | Query parameters `page`, `size`, `outcome`, `transition` and `objectId` | `RunPageResponse` | 200, 400, 404 |
| GET | `/api/automation/{type}/summary` | `AutomationRunsController.summary` | Query parameter `days` | `AutomationSummaryResponse` | 200, 400, 404 |
| POST | `/api/ontology` | `OntologyController.importOntology` (line 97) | `text/turtle` body. Optional query `mode=dryRun` and optional header `If-Match`. | `OntologyImportResponse`, with `ETag` on an accepted import | 200, 400, 409, 422, 428 |
| GET | `/api/ontology` | `OntologyController.exportOntology` (line 132) | None | `text/turtle`, with `ETag` | 200 |
| GET | `/api/whoami` | `WhoAmIController.whoAmi` (line 37) | None | `WhoAmIResponse` | 200 (return value, no annotation) |
| GET | `/api/entrypoint` | `DiscoveryController.entryPoint` | None | Map of the entry point. Media types: application/ld+json, application/json. | 200 (return value, no annotation) |
| GET | `/api/doc` | `DiscoveryController.apiDocumentation` | None | Map of the ApiDocumentation. Media types: application/ld+json, application/json. | 200 (return value, no annotation) |

The `fireTransition` row omits 400, because its annotations do not list it. A version mismatch still gives 400 (rule 3 below). A 406 can come from any endpoint whose body cannot satisfy the `Accept` header. The JSON-LD and Turtle section explains it.

## Global errors

Every endpoint can return the global codes below. `ApiExceptionAdvice` is a global `@RestControllerAdvice` (`sequeless-app/src/main/java/org/sequeless/app/rest/ApiExceptionAdvice.java:67`).

Each `ProblemDetail` row names its problem type as a suffix of `https://sequeless.org/problems/`. Most exception classes come from released artifacts and are not in this snapshot. The handler mapping is in the tree.

| Exception | Status | Body | Handler |
|---|---|---|---|
| `OntologyException` | 422 | `OntologyReportResponse`, built from the exception report. Each issue carries `code`, `line` and `column`. | `ApiExceptionAdvice.java:77` |
| `TypeNotFoundException` | 404 | `ErrorResponse` with the exception message | `ApiExceptionAdvice.java:84` |
| `AuthorizationException` | 403 | `ErrorResponse` with the decision reason | `ApiExceptionAdvice.java:94` |
| `ValidationException` | 400 | `ProblemDetail`, type `validation`, with `source` (`structural` or `shacl`) and a `violations` array | `ApiExceptionAdvice.java:107` |
| `InvalidQueryException` (store core API) | 400 | `ProblemDetail`, type `invalid-query`, with a `violations` array | `ApiExceptionAdvice.java:127` |
| `InvalidQueryException` (query API) | 400 | `ProblemDetail`, type `invalid-query`, with a `violations` array that has no property names | `ApiExceptionAdvice.java:148` |
| `ObjectNotFoundException` | 404 | `ProblemDetail`, type `object-not-found` | `ApiExceptionAdvice.java:166` |
| `StaleObjectException` | 409 | `ProblemDetail`, type `stale-object`, with `expectedVersion` | `ApiExceptionAdvice.java:180` |
| `PreconditionRequiredException` | 428 | `ProblemDetail`, type `precondition-required` | `ApiExceptionAdvice.java:194` |
| `PreconditionMismatchException` | 400 | `ProblemDetail`, type `bad-request` | `ApiExceptionAdvice.java:208` |
| `InvalidVersionException` | 400 | `ProblemDetail`, type `bad-request`, with the title `Invalid version`. Raised when the resolved version is below 1, from either the body or `If-Match`. | `ApiExceptionAdvice.java:242` |
| `TransitionNotAvailableException` | 409 | `ProblemDetail`, type `transition-not-available`, with `transitionName` | `ApiExceptionAdvice.java:225` |
| `UnknownSignalException` | 400 | `ProblemDetail`, type `unknown-signal`, with `typeIri` and `signalName` | `ApiExceptionAdvice.java:240` |
| `InvalidFilterException` | 400 | `ProblemDetail`, type `invalid-filter`, with an `errors` array. Each entry has `message`, `offset`, `line`, `column` and `length`. | `ApiExceptionAdvice` |
| `ExpressionException` | 422 | `ProblemDetail`, type `invalid-expression`, with an `errors` array whose positions are `null`. A guard raises it at run time on the transition endpoint of `ObjectsController`. A dry run reports the same failure inside `guard.error`, not as 422. | `ExpressionErrorAdvice` |
| `TransitionNotFoundException` | 404 | `ProblemDetail`, type `transition-not-found`. Same controllers as the row above. | `ExpressionErrorAdvice` |
| `StaleOntologyException` | 409 | `ProblemDetail`, type `stale-ontology`, with `currentVersion`. Raised on `OntologyController` only. | `OntologyApiExceptionAdvice` |
| `OntologyPreconditionRequiredException` | 428 | `ProblemDetail`, type `precondition-required`. Raised on `OntologyController` only. | `OntologyApiExceptionAdvice` |
| `InvalidQueryException` (store core API), from the runs endpoints | 400 | `ProblemDetail`, type `invalid-query`, with a `violations` array, for `outcome`, `objectId` and `days` | `ApiExceptionAdvice` |
| `BadRequestException` | 400 | `ProblemDetail`, type `bad-request`. Raised on `TransitionDryRunController` and `ExpressionValidationController`. | `ExpressionErrorAdvice` |
| `InvalidOntologyRequestException` | 400 | `ProblemDetail`, type `bad-request`. Raised on `OntologyController` only. | `OntologyApiExceptionAdvice` |
| `HttpMediaTypeNotAcceptableException` | 406 | `ProblemDetail`, type `not-acceptable`, served as `application/problem+json`. Applies to every REST controller. | `JsonLdNotAcceptableAdvice` |

`PreconditionRequiredException`, `PreconditionMismatchException`, `OntologyPreconditionRequiredException`, `InvalidFilterException`, `StaleOntologyException`, `TransitionNotFoundException`, `BadRequestException` and `InvalidOntologyRequestException` are host classes in `sequeless-app/src/main/java/org/sequeless/app/`. The other exception classes come from released artifacts and are not in this snapshot.

An expression that fails while a guard runs answers 422, not 500. This is the one change in error behaviour.

## ETag and If-Match

These rules describe the controllers as they are implemented on origin/main.

1. An object response carries an `ETag` header with the version in decimal. GET by id, POST, PUT and the transition POST set it (`ObjectsController.java:277-278`, `:309-310`, `:353-354`, `:490-491`). The browse GET and the transition list GET do not (`ObjectsController.java:153-191`, `:409-419`).
2. The client sends the expected version in the body or in `If-Match`. The body field is `version` for PUT (`UpdateObjectRequest.java:19`) and `expectedVersion` for the transition POST (`TransitionRequest.java:15`). DELETE takes the query parameter `version` in place of a body field. The controller removes one pair of surrounding double quotes from `If-Match` after trimming whitespace. It then parses the rest as a decimal `long` (`ObjectsController.java:547-557`).
3. If the body version (or the DELETE query `version`) and the `If-Match` value both exist and differ, the request fails with 400 (`ObjectsController.java:712-714`). `PreconditionMismatchException` maps to 400 (`ApiExceptionAdvice.java:229-235`). A resolved version below 1 also gives 400, with type `bad-request` (`InvalidVersionException`). A created object is at version 1, so a version below 1 is not one a client could have read.
4. PUT, DELETE and the transition POST return 428 when neither a version (body or query) nor `If-Match` is present (`ObjectsController.java:538-540`; `ApiExceptionAdvice.java:194-200`).
5. DELETE requires a version, as PUT does. The version comes from the query parameter `version` or from `If-Match`, and rules 3 and 4 apply to it. A stored version that differs from it gives 409, and nothing is deleted. The delete annotations document 400 and 428 as well as 204, 404 and 409 (ADR 0005).
6. A stored version that differs from the expected version gives 409 with the problem type `stale-object`, when the released service raises `StaleObjectException`. The advice maps that exception to 409 (`ApiExceptionAdvice.java:180-186`). Its Javadoc says the exception escapes from `BusinessObjectService#edit` and `#delete` (`ApiExceptionAdvice.java:174-177`). The exception class and the service code are not in this snapshot.
7. POST returns the `ETag` of the created version (`ObjectsController.java:309-310`). The method Javadoc says that this version is always 1 (`ObjectsController.java:285`).
8. The signal POST neither reads nor returns a version. It has no `If-Match` parameter (`ObjectsController.java:526-531`). It returns 202 with no `ETag` (`ObjectsController.java:533`).
9. Ontology. `GET /api/ontology` sets `ETag` to the Ontology version. `POST /api/ontology` reads `If-Match`, with or without quotes, and `*` skips the check. An `If-Match` value that differs from the current version gives 409 `stale-ontology`. A missing header is allowed unless `sequeless.ontology.require-if-match` is `true`, which gives 428. A dry run ignores the header. Two application instances can still race, because the lock is in-process (`OntologyController.expectedVersion`, `OntologyImports`).

## Filter language and completion

Request: `GET /api/objects/{type}?filter=<text>`. The text holds at most 2000 characters. It combines with `filter[<property>][<op>]` and `q` by AND.

A name is a property short name. A dotted path such as `assignedTo.name` has two segments: a single-valued relationship of the browsed type, then a property of its target type. Multi-valued relationships are unknown fields.

The operators are grouped as follows. A field refuses an operator that it does not permit.

- Comparison: `is`, `is not`, `is greater than`, `is greater than or equal to`, `is less than` and `is less than or equal to`.
- Text and membership: `contains`, `starts with` and `is in`.
- Presence: `exists` and `does not exist`.

A path matches at most 1000 target objects. A path that matches more gives 400 `invalid-query`, and the violation names the path.

Status codes: 200, 400 and 404. A problem in the `filter` text gives 400 with type `invalid-filter`. Its `errors` array has one entry for each problem, with `message`, `offset`, `line`, `column` and `length`. A parse error has positions, and a semantic error without a position has `null` in all four numbers.

Completion: `GET /api/objects/{type}/filter-completion?expression=<text>&cursor=<int>&limit=<int>`. `expression` defaults to the empty text and holds at most 2000 characters. `cursor` defaults to the text length. `limit` defaults to 20 and is clamped to 1 to 50.

The response is 200 for a known type, with these members:

- `complete`: true when the whole text parses as a filter.
- `replaceFrom` and `replaceTo`: character offsets into `expression`. A chosen suggestion replaces the text between them.
- `suggestions`: each one has `kind` (`field`, `path`, `operator`, `keyword` or `value`), `text`, `insert` and `detail`.
- `error`: null while the text parses or is a valid prefix. Otherwise it has `message`, `offset`, `line`, `column` and `length`.

A client sends `filter=` only when `error` is null and `complete` is true. An `expression` longer than 2000 characters gives 400 `invalid-filter`. An unknown type gives 404.

For `expression=sta` and `cursor=3`, the response is:

```json
{"complete":false,"replaceFrom":0,"replaceTo":3,
 "suggestions":[{"kind":"field","text":"status","insert":"status","detail":"string"}],"error":null}
```

## State as a field

Request: `state` is a field of every type that has a state machine. Use `filter[state][eq]=Draft`, with `eq`, `ne`, `in`, `isnull` or `notnull`. In the `filter` text, write `state is 'Draft'`, `state is in ['Draft','Active']`, `state is not 'Closed'` or `state does not exist`. Use `sort=state` or `sort=-state`, and `facets=state`.

Sorting follows the stored state IRI, not the display order. A real property named `state` takes precedence over the state field. A type without a state machine keeps the answer `Unknown property 'state'`.

Response: each `state` facet bucket has `value` (the state short name), `label` and `count`. It has no `id`. The `state` member of each object is unchanged.

Status codes: 400 for a problem in `filter[state][op]`, with type `invalid-query`. An unknown state gives the message `Unknown state 'X'`. An operator outside `eq`, `ne`, `in`, `isnull` and `notnull` is refused. In the `filter` text, the same problems give `invalid-filter` without positions.

Example facet, for `GET /api/objects/Project?facets=state`:

```json
"facets":{"state":[{"value":"OnHold","label":"On Hold","count":4}]}
```

## Operators per property

Response: each property in the type descriptor carries `filterable`, `sortable` and `operators`. A multi-valued property has both flags false and no operators.

`filterable` is true when three things hold. The property is single-valued. It is not an unmaterialised derived property. The Ontology flag `filterable` is true. `sortable` follows the same rule with the flag `sortable`.

`operators` lists the accepted operators in this order: `eq`, `ne`, `in`, `lt`, `lte`, `gt`, `gte`, `contains`, `startswith`, `isnull` and `notnull`. A relationship accepts `eq`, `ne`, `in`, `isnull` and `notnull` only. The range operators apply to INTEGER, LONG, DECIMAL, DOUBLE, DATE and DATE_TIME attributes. `contains` and `startswith` apply to STRING attributes.

Status codes: unchanged. No new endpoint is added.

Example, with other members omitted:

```json
{"kind":"attribute","name":"status","datatype":"STRING","filterable":true,"sortable":true,
 "operators":["eq","ne","in","contains","startswith","isnull","notnull"]}
```

## Relationship references and facet buckets

Response: single objects, browse items, and the create, edit and transition responses carry `references`. The member is always present, and it can be empty.

Each key is a relationship short name. A single-valued relationship gives one reference, and a repeatable one gives an array in stored order. A relationship without a value has no key. Each reference has `id`, `type` and `label`. The `label` is null when the target type has no display label or the value is absent.

If the target cannot be read, `id` stays, `type` is the declared range of the relationship, and `label` is null. The request still succeeds. The `properties` member is unchanged, so relationship values remain id strings.

An attribute facet bucket has `value` and `count`. A relationship facet bucket also has `id` and `label`. Its `id` is the target UUID, and `label` is omitted when null. Its `value` is the label, or the id text when the target has no label. Two targets with one label give two buckets with the same `value`, and only `id` tells them apart.

Status codes: unchanged.

Example reference, from the `Project` response:

```json
"references":{"owner":{"id":"9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933","type":"Person","label":"Ann"}}
```

## Related objects and neighbourhood

Request: `expand` takes a comma-separated list of relationship short names, at most three. It applies to `GET /api/objects/{type}?expand=a,b` and to `GET /api/objects/{type}/{id}?expand=a`.

Response: each object gains `related`, which maps each name to an array of object views. The array is present even for a single-valued relationship. Without `expand`, the member is absent. A related object has `references` and no `related`. A deleted target is skipped.

The limit is 200 distinct related objects over all names and rows. A violation gives 400 `invalid-query`. Its message is one of these:

- `Unknown relationship 'x'`
- `expand accepts at most 3 relationships`
- `expand reaches more than 200 related objects`

Neighbourhood: `GET /api/objects/{type}/{id}/neighbourhood?limit=12&depth=1`. `limit` defaults to 12 and is clamped to 1 to 50. `depth` must be 1. Any other value gives 400 `invalid-query` on `depth`.

The response has three members. `object` has `id`, `type`, `label` and `state`. `outgoing` has one entry per relationship of the type. `incoming` has one entry per relationship whose range is the type or a supertype of it. Each entry has `relationship`, `relationshipIri`, `label`, `total` and `items`. An outgoing entry adds `targetType` and `maxCardinality`. An incoming entry adds `sourceType` and `complete`. An incoming entry is omitted when `total` is 0 and `complete` is true.

Status codes: 200, 400 and 404 for both. An unknown type or object gives 404.

Example, for the Person `Ann` with one incoming `owner` relationship, abridged:

```json
{"object":{"id":"9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933","type":"Person","label":"Ann","state":null},
 "outgoing":[],
 "incoming":[{"relationship":"owner","relationshipIri":"https://sequeless.org/ns/ref#owner","label":"Owner",
   "sourceType":"Project","total":1,"complete":true,
   "items":[{"id":"3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11","type":"Project","label":"Alpha","state":"Active"}]}]}
```

## Suggestions and ranges

Request: `GET /api/objects/{type}/properties/{property}/suggestions?q=<prefix>&limit=10`. `q` is a prefix. It matches the text form of each value without regard to case. `limit` defaults to 10 and is clamped to 1 to 50. `GET /api/objects/{type}/properties/{property}/range` takes no parameter.

Suggestions response: `property`, `approximate` and `items`. Each item has `value`, and a facet property adds `count`. A facet property gives exact counts in bucket order, and `approximate` is false. Other queryable properties give distinct values from a scan of 200 objects, with no `count`, and `approximate` is true. `label` appears only when it differs from `value`.

Range response: `property`, `min`, `max` and `approximate`. `min` and `max` are null when no object has a value. `approximate` is always false.

Both endpoints are read-only and send no `ETag`.

Status codes: 200, 400 and 404. A 400 means that the property is unknown, is a relationship, is multi-valued, or is an unmaterialised derived property. The range endpoint also refuses a property that is not a filterable and sortable INTEGER, LONG, DECIMAL, DOUBLE, DATE or DATE_TIME attribute.

Example, for a facet property:

```json
{"property":"status","approximate":false,"items":[{"value":"OPEN","count":3}]}
```

## Type descriptor

Request: `GET /api/types/{type}`, unchanged.

Response: each entry of `stateMachine.transitions` keeps its members and gains these:

- `label`: the display label, never blank. It is `sq:label`, then `rdfs:label`, then the humanised name, so `autoClose` gives `Auto Close`.
- `guard`: the Expression text, or null. `hasGuard` equals `guard != null`.
- `guardMessage`: the message text, or null. It is never a generic fallback.
- `actions`: always an array, in the order of the Ontology.

Each Side effect in `actions` has a `kind` member first: `SET_PROPERTY`, `CREATE_OBJECT`, `WEBHOOK` or `LOG`. Absent values are `null`, never omitted. Templates in webhook URLs, webhook bodies and log messages are returned unrendered. Property and type names are short names.

Exposure: any caller of this public descriptor can read the guard text, webhook URLs and webhook bodies. The UX implementation index accepts this exposure as decision 22.

Status codes: 200, 403 and 404.

Example, abridged, for the `activate` transition of the reference Ontology:

```json
{"name":"activate","from":"Draft","to":"Active","hasGuard":true,"trigger":"USER_ACTION","after":null,
 "signalName":null,"watch":[],"guard":"self.owner != null",
 "guardMessage":"Project must have an owner before it can be activated",
 "actions":[{"kind":"CREATE_OBJECT","type":"Task","properties":[{"property":"title","value":null,"expression":"'Kickoff: ' + self.title"}]}],
 "label":"Activate"}
```

## Vocabulary and settings

Vocabulary: `GET /api/vocabulary` returns `datatypes`, `propertyFlags`, `triggerKinds`, `actionKinds`, `derivations` and `criterionOperators`. Each parameter has `name`, `iri`, `label`, `description`, `valueType`, `required` and `choices`. A free value has `choices` set to null. A closed set lists `value` and `label` pairs, as the webhook `method` and the rollup `function` do. A client may ignore a `valueType` that it does not know.

Settings: `GET /api/settings` returns a fixed subset of the configuration. It holds `apiBasePath`, the adapter names, `ontology.reasoner`, `automation.running` and `jsonLd.enabled`. It never returns a URL, a user name, a password or a connection string.

Status codes: 200 for both endpoints.

Example settings response, for the default configuration:

```json
{"apiBasePath":"/api","authorization":{"adapter":"permit-all"},"ontology":{"reasoner":"owl"},
 "validation":{"adapter":"shacl"},"expression":{"adapter":"jexl"},"persistence":{"adapter":"postgres"},
 "automation":{"adapter":"none","running":false},"jsonLd":{"enabled":true}}
```

## Automation runs

Request: `GET /api/automation/{type}/runs` takes `page` (default 0), `size` (default 20, capped at 100), `outcome` (`FIRED` or `FAILED`), `transition` (a transition name) and `objectId` (a UUID). `GET /api/automation/{type}/summary` takes `days` (1 to 365, default 30).

Runs response: a page with `items`, `page`, `size`, `totalItems`, `totalPages` and `facets`. `facets` is always `{}`. Items are ordered newest first. Each run has `id`, `occurredAt`, `outcome`, `transition`, `transitionLabel`, `trigger`, `objectId`, `objectLabel`, `fromState`, `toState`, `principal` and `cause`. The `id` is `fired:` or `failed:` followed by the record id. `cause` is set only for FAILED.

`trigger` and `transitionLabel` come from the current definition. Both are null for a transition name that the Ontology no longer has. A run exists only for what the Store already records. A pending timer on an object, a guard refusal and a stale timer leave no run.

Summary response: `running`, `states`, `transitions` and `waitingDerived`. `states` lists every state in machine order, with an exact `objects` count. `transitions` lists each transition with `name`, `trigger`, `fired`, `failed`, `waiting` and `nextDueAt`. `fired` and `failed` count the last `days` days. `waiting` and `nextDueAt` are non-zero only for TIMER transitions. At most 500 objects per state are scanned for `nextDueAt`. `waitingDerived` is always true.

Status codes: 200, 400 and 404. A 400 gives type `invalid-query` for an unknown `outcome`, a malformed `objectId`, or `days` outside 1 to 365. A type without a state machine gives an empty page or an empty summary.

Example runs page, abridged:

```json
{"items":[{"id":"fired:42","occurredAt":"2026-12-01T10:15:30Z","outcome":"FIRED","transition":"activate",
  "transitionLabel":"Activate","trigger":"USER_ACTION","objectId":"3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11",
  "objectLabel":"Alpha","fromState":"Draft","toState":"Active","principal":"anonymous","cause":null}],
 "page":0,"size":20,"totalItems":1,"totalPages":1,"facets":{}}
```

## Dry run and validation

Dry run request: `POST /api/types/{type}/transitions/{name}/dry-run`. The body is optional. It may hold these members:

- `state`: the state to test. The default is the transition's from state.
- `properties`: values by short name. Derived properties are allowed.
- `guard`: replaces the stored guard for this call. At most 2000 characters.

Dry run response: `transition`, `label`, `trigger`, `fromState`, `toState`, `available`, `reason`, `guard` and `actions`. `available` is true when the state matches the transition's from state and the guard passes or is absent. `guard` is null when neither the transition nor the request has a guard. A guard error appears in `guard.error`, with `message`, `line` and `column`. Nothing is stored, fired, rendered or applied. When the request gives a guard, `reason` uses the default text, even if the stored transition has a guard message.

Validation request: `POST /api/types/{type}/expressions/validate` with `{"expression":"..."}`. The response has `valid`, `diagnostics` and `unknownProperties`. Each diagnostic has `severity`, `message`, `line`, `column` and `length`. A position is null when the library reports none. `valid` is false only when a diagnostic has severity `ERROR`. `unknownProperties` lists each `self.<name>` that is neither a property short name nor `state`, once, in order of first use. An unknown property does not make `valid` false.

Status codes: the dry run gives 200, 400 and 404. A 400 gives type `bad-request`. Its causes are an unknown state or property, and a value that does not fit its property. A guard that is blank or longer than 2000 characters also gives 400. A 404 gives `ErrorResponse` for an unknown type, and type `transition-not-found` for an unknown transition or a type without a state machine. A guard error is never a 422.

Validation gives 200, 400 and 404. A 400 gives type `bad-request` for a blank expression or one longer than 2000 characters.

Example validation response, for `{"expression":"self.foo > 5"}` on a type without a `foo` property:

```json
{"valid":true,"diagnostics":[],"unknownProperties":["foo"]}
```

## Ontology import

Export: `GET /api/ontology` returns the Turtle with an `ETag` that holds the Ontology version.

Import: `POST /api/ontology` takes a `text/turtle` body. The optional header `If-Match` holds the version that the caller last read. The optional query `mode=dryRun` checks the document without adopting it. No other `mode` value is accepted.

| Case | Status | Body |
|---|---|---|
| Accepted import | 200, with an `ETag` of the new version | `OntologyImportResponse` with `dryRun` false |
| Accepted dry run | 200, with no `ETag` | `OntologyImportResponse` with `dryRun` true and `accepted` true |
| Malformed Turtle, or inconsistent ontology | 422 | `OntologyReportResponse`, for a dry run too |
| `If-Match` differs from the current version | 409 | problem `stale-ontology` with `currentVersion` |
| No `If-Match`, and the require flag is set | 428 | problem `precondition-required` |
| `If-Match` is not a number, or `mode` is unknown | 400 | problem `bad-request` |
| Denied | 403 | `ErrorResponse` |

A dry run ignores `If-Match` and the require flag. It takes no lock and writes nothing.

Each issue has `severity`, `subjectIri`, `message`, `code`, `line` and `column`. The `code` is a string or null. `line` and `column` are 1-based numbers or null. A syntax error sets `code`, `line` and `column`. The example values below are illustrative:

```json
{"consistent":false,"issues":[{"severity":"ERROR","subjectIri":null,"message":"<parser message>","code":"SYNTAX_ERROR","line":2,"column":10}]}
```

The compare and the import run under one in-process lock per tenant. Two application instances can still race.

## JSON-LD and Turtle

Keys: `sequeless.api.json-ld.enabled` (default `true`) adds `@context`, `@id` and `@type` to object, page and type detail bodies. It also serves the context document and accepts `Accept: text/turtle`. With `false`, all three features are removed. `sequeless.api.base-iri` (unset by default) makes the `@id` and `@context` values absolute and sets the Turtle base.

Bodies: for an object, `@context` is the URL of the context document, `@id` is the object's IRI and `@type` is its type IRI. Each `references` entry gains the `@id` of its target. For a page, `@context` is inline, `@id` is the type's collection IRI and `@type` is `hydra:Collection`. For a type detail, `@context` is inline, `@type` is `api:Type`, and `iri` is an alias of `@id`. Other bodies, such as arrays, problem documents, the discovery documents, the ontology export and the transitions list, stay unchanged.

IRIs: an IRI is the base IRI without its trailing slash, then the servlet context path, the API base path and the resource path. With no base IRI, IRIs are relative and start with the context path. The discovery documents, their links and their templates follow the same rule (see Discovery documents). IRIs never come from the `Host` header, except in the Turtle base.

Context document: `GET /api/types/{type}/context` takes the short name only. It answers 200 with `application/ld+json`, an `ETag` that holds the Ontology version, and `Cache-Control: no-cache`. It answers 404 for an unknown type, for an IRI, and when the flag is `false`. Envelope terms map to `api:` terms, and `properties` and `references` are `@nest`. A property named like an envelope term is omitted, except `label`, where the property wins.

Accept handling:

| `Accept` | Object, page and type detail | Other bodies |
|---|---|---|
| absent, `*/*` or `application/json` | JSON with `@` keys | unchanged |
| `application/ld+json` | same body, `Content-Type: application/ld+json` | unchanged |
| `text/turtle` | Turtle of the decorated body | 406, except `GET /api/ontology` |
| any other type | 406, problem type `not-acceptable` | same |

Turtle base: the base is `sequeless.api.base-iri` when it is set. Otherwise the base is the request URL, and the response carries `Cache-Control: no-store`. A deployment that serves RDF to other parties sets `sequeless.api.base-iri`.

Security note: a request URL carries the request's `Host` header. Without a base IRI, a Turtle response therefore takes its base from that header. JSON `@id` values never use the header. Set `base-iri` in production.

Example, a Project object in JSON, abridged, with no base IRI and base path `/api`:

```json
{"@context":"/api/types/Project/context",
 "@id":"/api/objects/Project/3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11",
 "@type":"https://sequeless.org/ns/ref#Project",
 "id":"3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11","type":"Project",
 "typeIri":"https://sequeless.org/ns/ref#Project","version":3,"state":"Active",
 "properties":{"title":"Alpha","status":"open"},
 "references":{"owner":{"@id":"/api/objects/Person/9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933",
   "id":"9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933","type":"Person","label":"Ann"}}}
```

## Sequence diagrams

### Browse and Read

Browse and Read both read the schema and behaviour sources (`DefaultObjectQueryService.java:102`, `:139`). The browse port and the read port then answer the query (`DefaultObjectQueryService.java:124`, `:144`).

```mermaid
sequenceDiagram
    participant OC as "Objects Controller"
    participant OQS as "Object Query Service"
    participant MMS as "Meta Model Service"
    participant SS as "Schema Source"
    participant BS as "Behaviour Source"
    participant AP as "Authorization Port"
    participant BP as "Browse Port"
    participant RP as "Read Port"

    Note over OC: "GET /api/objects/{type}"
    OC->>OQS: "browse(scope, type, browseQuery)"
    OQS->>SS: "read by SchemaAndBehaviour.read"
    OQS->>BS: "read by SchemaAndBehaviour.read"
    OQS->>BP: "browse(scope, schema, spiQuery)"
    BP-->>OQS: "QueryResult"
    OQS-->>OC: "QueryResult"
    OC->>MMS: "describeType(scope, type)"
    MMS->>SS: "read by SchemaAndBehaviour.read"
    MMS->>BS: "read by SchemaAndBehaviour.read"
    MMS->>AP: "decide(scope, READ, type IRI)"
    AP-->>MMS: "AccessDecision"
    MMS-->>OC: "TypeDescription"
    Note over OC: "200 with QueryResultResponse"

    Note over OC: "GET /api/objects/{type}/{id}"
    OC->>OQS: "read(scope, type, ObjectId)"
    OQS->>SS: "read by SchemaAndBehaviour.read"
    OQS->>BS: "read by SchemaAndBehaviour.read"
    OQS->>RP: "read(scope, ReadRequest)"
    RP-->>OQS: "ObjectView"
    OQS-->>OC: "ObjectView"
    OC->>MMS: "describeType(scope, type)"
    MMS->>AP: "decide(scope, READ, type IRI)"
    AP-->>MMS: "AccessDecision"
    MMS-->>OC: "TypeDescription"
    Note over OC: "200 with ETag"
```

### Add and Edit

Add and Edit call the Business Object Service (`ObjectsController.java:302`, `:351`). The controller then reads the type description (`ObjectsController.java:303`, `:352`).

```mermaid
sequenceDiagram
    participant OC as "Objects Controller"
    participant BOS as "Business Object Service"
    participant MMS as "Meta Model Service"
    participant AP as "Authorization Port"

    Note over OC: "POST /api/objects/{type}"
    OC->>BOS: "add(scope, type, properties)"
    BOS-->>OC: "BusinessObject"
    OC->>MMS: "describeType(scope, type)"
    MMS->>AP: "decide(scope, READ, type IRI)"
    AP-->>MMS: "AccessDecision"
    MMS-->>OC: "TypeDescription"
    Note over OC: "201 with Location and ETag"

    Note over OC: "PUT /api/objects/{type}/{id}"
    Note over OC: "resolveExpectedVersion(body version, If-Match)"
    OC->>BOS: "edit(scope, type, ObjectId, expectedVersion, properties)"
    BOS-->>OC: "BusinessObject"
    OC->>MMS: "describeType(scope, type)"
    MMS->>AP: "decide(scope, READ, type IRI)"
    AP-->>MMS: "AccessDecision"
    MMS-->>OC: "TypeDescription"
    Note over OC: "200 with ETag"
```

### Transition with outbox

The transition call returns the object (`ObjectsController.java:488`). The commit behaviour is in the released service, which is not in this snapshot. `OutboxRelay` is a scheduled host class (`OutboxRelay.java:130`), so it is not a participant of the request. It claims rows of the four dispatchable kinds, which include `TransitionFired` (`OutboxRelay.java:55-59`, `:138`).

```mermaid
sequenceDiagram
    participant OC as "Objects Controller"
    participant TS as "Transition Service"
    participant MMS as "Meta Model Service"
    participant AP as "Authorization Port"

    Note over OC: "POST /api/objects/{type}/{id}/transitions/{name}"
    Note over OC: "resolveExpectedVersion(body version, If-Match)"
    OC->>TS: "fire(scope, type, ObjectId, name, expectedVersion)"
    Note over TS: "Released service, not in this snapshot"
    TS-->>OC: "BusinessObject"
    OC->>MMS: "describeType(scope, type)"
    MMS->>AP: "decide(scope, READ, type IRI)"
    AP-->>MMS: "AccessDecision"
    MMS-->>OC: "TypeDescription"
    Note over OC: "200 with ETag"
    Note over TS: "Later, OutboxRelay claims the row, recomputes object-lifecycle rows, and ingests the row"
```

### Signal 202

The controller Javadoc says the transition is applied before the reply, and its actions run afterwards (`ObjectsController.java:502-504`, `:509`). The released service is not in this snapshot.

```mermaid
sequenceDiagram
    participant OC as "Objects Controller"
    participant TS as "Transition Service"

    Note over OC: "POST /api/objects/{type}/{id}/signals/{name}"
    OC->>TS: "signal(scope, type, ObjectId, name, body)"
    Note over TS: "Applied before the reply, per the controller Javadoc"
    TS-->>OC: "returns after the transition is applied"
    Note over OC: "202 with no body"
    Note over TS: "Actions run after the reply"
```

## Transition request lifecycle

This diagram shows the lifecycle of one transition request. It does not show the state machine of an object type.

Sources: the version rules are in the ETag section above. The 202 and 409 signal cases come from `ObjectsController.java:507-520`. The outbox branch comes from `OutboxRelay.java:138-153` and the unstamped-row branch from `OutboxRelay.java:140-145` and `:182-190`.

```mermaid
stateDiagram-v2
    state "Request Received" as Received
    state "Version Missing" as VersionMissing
    state "Version Mismatch" as VersionMismatch
    state "Version Resolved" as VersionResolved
    state "Conflict or Unavailable" as Conflict
    state "Transition Applied" as Applied
    state "Outbox Row Claimed" as OutboxClaimed
    state "Event Ingested" as Ingested
    state "Row Recorded" as Recorded

    [*] --> Received
    Received --> VersionMissing: PUT, DELETE or transition POST with no version and no If-Match (428)
    Received --> VersionMismatch: body version or DELETE query version differs from If-Match (400)
    Received --> VersionResolved: a version is present and the two agree, or only one is present
    Received --> Applied: signal POST whose name a transition declares (202)
    VersionResolved --> Conflict: stored version differs or transition not available (409)
    VersionResolved --> Applied: transition fires (200)
    Applied --> OutboxClaimed: OutboxRelay claims the TransitionFired row
    OutboxClaimed --> Ingested: AutomationPort ingests the event
    OutboxClaimed --> Recorded: unstamped TransitionFired row, recorded as a failure and not ingested
    VersionMissing --> [*]
    VersionMismatch --> [*]
    Conflict --> [*]
    Ingested --> [*]
    Recorded --> [*]
```

## OpenAPI

The OpenAPI document is generated at runtime by springdoc. It reads the registered handler mappings (`ApiPathPrefixConfiguration.java:29-31`). Its path is `/v3/api-docs` (`ApiPathPrefixConfiguration.java:22`; `sequeless-app/src/test/java/org/sequeless/app/ApiPathPrefixTest.java:152` requests it). Every new endpoint appears in the generated document without further work.

The starter is declared at `sequeless-app/pom.xml:188-191`. Its version comes from the root `pom.xml:136-140`, through `${springdoc.version}`.

`origin/main` sets no springdoc path override in `application.yaml`. The comment at `sequeless-app/src/main/resources/application.yaml:6-8` says that springdoc and Actuator are never affected by `sequeless.api.base-path`.

## Discovery documents

The discovery routes are `/api/entrypoint` and `/api/doc` when the base path is `/api`, which is the default of `sequeless.api.base-path`. Further: see docs/configuration.md for the base path property. `DiscoveryController` serves both routes (`DiscoveryController.entryPoint` and `DiscoveryController.apiDocumentation`). The entry point document links to the ApiDocumentation document, which describes the types that the caller may browse. `ApiDocumentationMapper` builds both documents as plain maps (`sequeless-app/src/main/java/org/sequeless/app/rest/hydra/ApiDocumentationMapper.java`).

Both routes produce `application/ld+json` first and then `application/json` (produces order, JSON-LD first).

Object-level JSON-LD, Accept negotiation for object resources and `sequeless.api.base-iri` are built. See the JSON-LD and Turtle section. Each object collection, the browse response of a type, carries `hydra:search`, with the same template as the `T.browse` link. The Browse template includes `facets`. The type list at `/types` is not a Hydra collection and carries no `hydra:search`. Responses from the REST controllers carry the `Link` header described below. Still not built: `hydra:view` paging links, a marker that tells a client a document is degraded, and a filter that hides a write operation from a caller who may not run it. The operations and their links are described below.

The keys below are the ones `ApiDocumentationMapper.java` emits. Each row names the first mapper method that emits the key, or the `IriTemplate` method for a template key (`IriTemplate.java`, in the `jsonld` package). A key that the mapper emits in more than one method has one row.

| Key | Where it sits | Mapper method |
|---|---|---|
| `hydra` | `@context` prefix, both documents | `context()` |
| `rdf` | `@context` prefix, both documents | `context()` |
| `rdfs` | `@context` prefix, both documents | `context()` |
| `xsd` | `@context` prefix, both documents | `context()` |
| `api` | `@context` prefix, both documents | `context()` |
| `@context` | top level, both documents | `apiDocumentation` |
| `@id` | top level, both documents; also in each supported class, in each templated link, in each `hydra:property` object and in each reference object | `apiDocumentation` |
| `@type` | top level, both documents; also in each supported class, supported property, `hydra:property` object, templated link, operation, status, IRI template and template mapping | `apiDocumentation` |
| `hydra:title` | top level, both documents; also in each supported class, supported property, operation and status | `apiDocumentation` |
| `hydra:entrypoint` | top level, ApiDocumentation document | `apiDocumentation` |
| `hydra:supportedClass` | top level, ApiDocumentation document | `apiDocumentation` |
| `hydra:apiDocumentation` | top level, entry point document | `entryPoint` |
| `api:<name>` | top level, entry point document; one key per operation | `entryPoint` |
| `hydra:supportedProperty` | inside each `hydra:supportedClass` entry | `toClass` |
| `hydra:property` | inside each `hydra:supportedProperty` entry | `toSupportedProperty` |
| `hydra:writable` | inside each `hydra:supportedProperty` entry: `true` on every request-class property, `false` on each entry point link | `toSupportedProperty` |
| `api:name` | inside each `hydra:supportedProperty` entry and each `hydra:Operation` | `toSupportedProperty` |
| `api:multiple` | inside each supported property of an `api:<Type>.Properties` class | `requestProperty` |
| `hydra:readable` | inside each supported property of the entry point and of each request class | `linkProperty` |
| `hydra:supportedOperation` | inside each `hydra:TemplatedLink` object | `linkProperty` |
| `hydra:method` | inside each `hydra:Operation` | `operation` |
| `hydra:description` | inside each `hydra:Operation` | `operation` |
| `hydra:expects` | inside each `hydra:Operation` with a body | `operation` |
| `hydra:returns` | inside each `hydra:Operation` with a return class | `operation` |
| `hydra:possibleStatus` | inside each `hydra:Operation` | `operation` |
| `hydra:statusCode` | inside each `hydra:possibleStatus` entry | `status` |
| `hydra:template` | inside each `api:<name>` `hydra:IriTemplate` | `IriTemplate.toJsonLd` |
| `hydra:variableRepresentation` | inside each `api:<name>` `hydra:IriTemplate` | `IriTemplate.toJsonLd` |
| `hydra:mapping` | inside each `api:<name>` `hydra:IriTemplate` | `IriTemplate.toJsonLd` |
| `hydra:variable` | inside each `hydra:mapping` entry | `IriTemplate.mapping` |
| `rdfs:comment` | inside each `hydra:mapping` entry | `IriTemplate.mapping` |
| `rdfs:range` | inside each `hydra:property` object | `attributeProperty` |

Two keys are conditional, so they have no row. `rdfs:subClassOf` sits in a supported class and is emitted only when the type has at least one super type (`toClass`). `hydra:required` sits in a supported property and is emitted, with the value `true`, only when the property's minimum cardinality is above 0 (`toSupportedProperty`). The envelope properties of the request classes always carry `hydra:required`, with the value `true`. Each `hydra:mapping` entry carries `hydra:required` as a boolean.

### Operations on the discovery surface

The entry point carries one `hydra:TemplatedLink` per operation, under the key `api:<name>`, for example `api:Project.edit`. Its value is a `hydra:IriTemplate`. Each type has the operations `T.browse`, `T.read`, `T.edit` and `T.delete`, and `T.add` unless the type is abstract. Each name of a user-action transition of its state machine has one operation, `T.fire.<transition>`. Transitions that share a name, each from its own state, share that operation, because the fire route takes the name alone. A wire name starts with a letter and holds only letters, digits, `_`, `.` and `-`. A type or a transition whose name is not a wire name gets no operation. The template starts with the base IRI when `sequeless.api.base-iri` is set, then the context path, the base path and the operation path, for example `/api/objects/Project/{id}` with no base IRI. Discovery `@id`s, links and templates follow `sequeless.api.base-iri` as object `@id`s do: relative when it is unset, absolute when it is set. Both are built by `JsonLdIris`. The ApiDocumentation describes each link as an operation under an `api:EntryPoint` class. Each operation has an `api:name`, which is also its wire key, a method, and the classes it expects and returns, where it has them. Its `hydra:possibleStatus` lists the codes of the `ObjectsController` method that serves it, with their titles. A denied call answers 403, which no operation lists (see Global errors).

The `hydra:description` of a fire operation gives the transition label and, when the transition has one, its guard message. When transitions share a name, the label is the first one's, and the description gives each distinct guard message and outbound kind of all of them once. When an action of the transition calls out of the process, the description also says so and names the kind, as in "This transition has an outbound action of kind webhook." A transition with no such action has no such sentence, so a client reads the description before it fires. The description ends with "Send the version you read.", as the description of an edit operation does.

The request classes describe the wire envelope, not the stored object. `api:<Type>.AddRequest` exists for a type that is not abstract, and `api:<Type>.EditRequest` exists for every type. Both carry `properties`, and the edit also carries `version`. `api:<Type>.Properties` lists the properties of the type that a client may send. A read-only property, and so a derived one, is left out. Every property of a request class is marked writable and not readable. Each property of `api:<Type>.Properties` carries `api:multiple`: `true` when it takes more than one value, so the client sends a list, and `false` when it takes at most one, so the client sends a bare scalar. The server refuses the other form. `api:FireRequest` carries `expectedVersion`, and every fire operation refers to it; it is emitted even when no type has a user transition. The delete operation has no request class, because it has no body. Its template takes a required `version` query variable (`/api/objects/{type}/{id}{?version}`), so the envelope describes the version of a delete without a body. The server also accepts an `If-Match` header in place of a body `version` on edit, in place of `expectedVersion` on fire and in place of the `version` query variable on delete; the envelope does not model the header. The server accepts a fire with no body; the envelope documents `expectedVersion` as required when a body is sent. The description of the edit operation says to send the version that was read. The description of the delete operation says the same. It also tells the client to read the object again and confirm before a delete if the version is stale.

Both documents answer 200 for a caller who may browse no type and for a fault in the reads described here. A type appears only for a caller with BROWSE on it, and its operations are listed for every such caller, writes included. A caller who may browse no type gets the static document: the entry point with `hydra:apiDocumentation` and no links, and the ApiDocumentation with an empty `hydra:supportedClass`. A supertype or relationship that points at a type the caller may not browse is left out, so that type's IRI appears in neither document. A fault while reading the schema, the Behaviour, the automation read port or the BROWSE checks also gives the static document; it logs one warning per request and carries `Cache-Control: no-store`. A fault in building the operations is not caught by this fallback. Every other answer carries `Cache-Control: private` and `Vary: Authorization`, and no `ETag`.

## Link header

Handlers in `org.sequeless.app.rest` and its subpackages add a `Link` header whose rel is `http://www.w3.org/ns/hydra/core#apiDocumentation`. The target is the `@id` of the ApiDocumentation: absolute when `sequeless.api.base-iri` is set, relative otherwise. `ApiDocumentationLinkInterceptor` sets it when the handler is a `HandlerMethod` whose bean type is in that package or a child package (`sequeless-app/src/main/java/org/sequeless/app/rest/hydra/ApiDocumentationLinkInterceptor.java:52-63`). Actuator and springdoc handlers are not in that package, so they do not carry the header. `HydraLinkConfiguration` (config package) registers the interceptor (`sequeless-app/src/main/java/org/sequeless/app/config/HydraLinkConfiguration.java:27`). The new controllers are in `org.sequeless.app.rest`, so their responses carry the header too.
