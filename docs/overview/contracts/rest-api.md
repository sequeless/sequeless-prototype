# REST API contract

Status: the Hydra rows and lines on this page were checked against origin/main at 05610c2.

Five controllers serve the REST API. Four are in `sequeless-app/src/main/java/org/sequeless/app/rest/`: `ObjectsController`, `TypesController`, `OntologyController` and `WhoAmIController`. The `rest/hydra` subpackage holds the fifth, `DiscoveryController`. Each carries `@RestController` (`ObjectsController.java:89`, `OntologyController.java:39`, `TypesController.java:28`, `WhoAmIController.java:20`, `rest/hydra/DiscoveryController.java:29`). Every path has the prefix `/api` by default. `ApiPathPrefixConfiguration` applies the prefix to the controllers in `org.sequeless.app.rest` (`sequeless-app/src/main/java/org/sequeless/app/config/ApiPathPrefixConfiguration.java:52`, `:81`). The prefix comes from `sequeless.api.base-path` (`sequeless-app/src/main/resources/application.yaml:9`), and it defaults to `/api` (`ApiPathPrefixConfiguration.java:61`).

The line numbers in the endpoint table point at the controller method's mapping annotation.

## Endpoints

The rows follow the controller method order: `ObjectsController`, `TypesController`, `OntologyController`, `WhoAmIController` and `DiscoveryController`. The status codes come only from each method's `@ApiResponse` annotations and the codes that its body returns directly. The global codes are in the next section.

| Method | Path | Controller method | Request | Response | Status codes |
|---|---|---|---|---|---|
| GET | `/api/objects/{type}` | `ObjectsController.browse` (line 152) | Query parameters `page`, `size`, `q`, `sort`, `facets` and `filter[<property>][<op>]` | `QueryResultResponse` | 200, 400, 404 |
| GET | `/api/objects/{type}/{id}` | `ObjectsController.read` (line 272) | None | `BusinessObjectResponse`, with `ETag` | 200, 404 |
| POST | `/api/objects/{type}` | `ObjectsController.add` (line 298) | `CreateObjectRequest` | `BusinessObjectResponse`, with `Location` and `ETag` | 201, 400, 404 |
| PUT | `/api/objects/{type}/{id}` | `ObjectsController.edit` (line 340) | `UpdateObjectRequest`, and optional `If-Match` | `BusinessObjectResponse`, with `ETag` | 200, 400, 404, 409, 428 |
| DELETE | `/api/objects/{type}/{id}` | `ObjectsController.delete` (line 375) | Optional `If-Match` | None | 204, 404, 409 |
| GET | `/api/objects/{type}/{id}/transitions` | `ObjectsController.transitions` (line 408) | None | `List<TransitionResponse>` | 200, 404 |
| POST | `/api/objects/{type}/{id}/transitions/{name}` | `ObjectsController.fireTransition` (line 476) | Optional `TransitionRequest`, and optional `If-Match` | `BusinessObjectResponse`, with `ETag` | 200, 404, 409, 428 |
| POST | `/api/objects/{type}/{id}/signals/{name}` | `ObjectsController.signal` (line 525) | Optional JSON object. The controller passes it to `TransitionService.signal` as a `Map` (line 532). Its Javadoc says the body is not recorded or used (lines 499-500). | None | 202, 400, 404, 409 |
| GET | `/api/types` | `TypesController.listTypes` (line 44) | None | `List<TypeSummaryResponse>` | 200 (return value, no annotation) |
| GET | `/api/types/{nameOrIri:.+}` | `TypesController.describeType` (line 60) | None | `TypeDetailResponse` | 200 (return value, no annotation) |
| POST | `/api/types/reload` | `TypesController.reload` (line 71) | None | `OntologyReportResponse` | 200 (return value, no annotation) |
| POST | `/api/ontology` | `OntologyController.importOntology` (line 64) | `text/turtle` body | `OntologyImportResponse` | 200, 422 |
| GET | `/api/ontology` | `OntologyController.exportOntology` (line 78) | None | `text/turtle` | 200 |
| GET | `/api/whoami` | `WhoAmIController.whoAmi` (line 37) | None | `WhoAmIResponse` | 200 (return value, no annotation) |
| GET | `/api/entrypoint` | `DiscoveryController.entryPoint` (line 53) | None | Map of the entry point. Media types: application/ld+json, application/json. | 200 (return value, no annotation) |
| GET | `/api/doc` | `DiscoveryController.apiDocumentation` (line 64) | None | Map of the ApiDocumentation. Media types: application/ld+json, application/json. | 200 (return value, no annotation) |

The `fireTransition` row omits 400, because its annotations do not list it. A version mismatch still gives 400 (rule 3 below).

## Global errors

Every endpoint can return the global codes below. `ApiExceptionAdvice` is a global `@RestControllerAdvice` (`sequeless-app/src/main/java/org/sequeless/app/rest/ApiExceptionAdvice.java:67`).

Each `ProblemDetail` row names its problem type as a suffix of `https://sequeless.dev/problems/`. Most exception classes come from released artifacts and are not in this snapshot. The handler mapping is in the tree.

| Exception | Status | Body | Handler |
|---|---|---|---|
| `OntologyException` | 422 | `OntologyReportResponse`, built from the exception report | `ApiExceptionAdvice.java:75` |
| `TypeNotFoundException` | 404 | `ErrorResponse` with the exception message | `ApiExceptionAdvice.java:84` |
| `AuthorizationException` | 403 | `ErrorResponse` with the decision reason | `ApiExceptionAdvice.java:94` |
| `ValidationException` | 400 | `ProblemDetail`, type `validation`, with `source` (`structural` or `shacl`) and a `violations` array | `ApiExceptionAdvice.java:107` |
| `InvalidQueryException` (store core API) | 400 | `ProblemDetail`, type `invalid-query`, with a `violations` array | `ApiExceptionAdvice.java:127` |
| `InvalidQueryException` (query API) | 400 | `ProblemDetail`, type `invalid-query`, with a `violations` array that has no property names | `ApiExceptionAdvice.java:148` |
| `ObjectNotFoundException` | 404 | `ProblemDetail`, type `object-not-found` | `ApiExceptionAdvice.java:166` |
| `StaleObjectException` | 409 | `ProblemDetail`, type `stale-object`, with `expectedVersion` | `ApiExceptionAdvice.java:180` |
| `PreconditionRequiredException` | 428 | `ProblemDetail`, type `precondition-required` | `ApiExceptionAdvice.java:194` |
| `PreconditionMismatchException` | 400 | `ProblemDetail`, type `bad-request` | `ApiExceptionAdvice.java:208` |
| `TransitionNotAvailableException` | 409 | `ProblemDetail`, type `transition-not-available`, with `transitionName` | `ApiExceptionAdvice.java:225` |
| `UnknownSignalException` | 400 | `ProblemDetail`, type `unknown-signal`, with `typeIri` and `signalName` | `ApiExceptionAdvice.java:240` |

`PreconditionRequiredException` and `PreconditionMismatchException` are host classes in `sequeless-app/src/main/java/org/sequeless/app/rest/`. The other exception classes are not in this snapshot.

## ETag and If-Match

These rules describe the controllers as they are implemented on origin/main.

1. An object response carries an `ETag` header with the version in decimal. GET by id, POST, PUT and the transition POST set it (`ObjectsController.java:277-278`, `:309-310`, `:353-354`, `:490-491`). The browse GET and the transition list GET do not (`ObjectsController.java:153-191`, `:409-419`).
2. The client sends the expected version in the body or in `If-Match`. The body field is `version` for PUT (`UpdateObjectRequest.java:19`) and `expectedVersion` for the transition POST (`TransitionRequest.java:15`). The controller removes one pair of surrounding double quotes from `If-Match` after trimming whitespace. It then parses the rest as a decimal `long` (`ObjectsController.java:547-557`).
3. If the body version and the `If-Match` value both exist and differ, the request fails with 400 (`ObjectsController.java:541-543`). `PreconditionMismatchException` maps to 400 (`ApiExceptionAdvice.java:208-213`).
4. PUT and the transition POST return 428 when neither a body version nor `If-Match` is present (`ObjectsController.java:538-540`; `ApiExceptionAdvice.java:194-200`).
5. DELETE does not require a version. Without `If-Match`, the controller passes no expected version (`ObjectsController.java:382`). Its Javadoc says it then deletes the version currently stored (`ObjectsController.java:361-362`). The delete annotation documents 409 for a version that is not current (`ObjectsController.java:371-374`). The released delete logic is not in this snapshot, so the 409 rule for a differing version is not confirmed here.
6. A stored version that differs from the expected version gives 409 with the problem type `stale-object`, when the released service raises `StaleObjectException`. The advice maps that exception to 409 (`ApiExceptionAdvice.java:180-186`). Its Javadoc says the exception escapes from `BusinessObjectService#edit` and `#delete` (`ApiExceptionAdvice.java:174-177`). The exception class and the service code are not in this snapshot.
7. POST returns the `ETag` of the created version (`ObjectsController.java:309-310`). The method Javadoc says that this version is always 1 (`ObjectsController.java:285`).
8. The signal POST neither reads nor returns a version. It has no `If-Match` parameter (`ObjectsController.java:526-531`). It returns 202 with no `ETag` (`ObjectsController.java:533`).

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
    Received --> VersionMissing: PUT or transition POST with no body version and no If-Match (428)
    Received --> VersionMismatch: body version differs from If-Match (400)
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

The OpenAPI document is generated at runtime by springdoc. It reads the registered handler mappings (`ApiPathPrefixConfiguration.java:29-31`). Its path is `/v3/api-docs` (`ApiPathPrefixConfiguration.java:22`; `sequeless-app/src/test/java/org/sequeless/app/ApiPathPrefixTest.java:152` requests it).

The starter is declared at `sequeless-app/pom.xml:188-191`. Its version comes from the root `pom.xml:136-140`, through `${springdoc.version}`.

`origin/main` sets no springdoc path override in `application.yaml`. The comment at `sequeless-app/src/main/resources/application.yaml:6-8` says that springdoc and Actuator are never affected by `sequeless.api.base-path`.

## Discovery documents

The discovery routes are `/api/entrypoint` and `/api/doc` when the base path is `/api`, which is the default of `sequeless.api.base-path`. Further: see docs/configuration.md for the base path property. `DiscoveryController` serves both routes (`sequeless-app/src/main/java/org/sequeless/app/rest/hydra/DiscoveryController.java:53`, `:64`). The entry point document links to the ApiDocumentation document, which describes the types of the current schema. `ApiDocumentationMapper` builds both documents as plain maps (`sequeless-app/src/main/java/org/sequeless/app/rest/hydra/ApiDocumentationMapper.java`).

Both routes produce `application/ld+json` first and then `application/json` (produces order, JSON-LD first).

Not built: collections and paging, Hydra operations, object-level JSON-LD (an object resource served as `application/ld+json`), Accept negotiation for object resources, and the property `sequeless.api.base-iri`. Object resources are not served as JSON-LD.

The keys below are the ones `ApiDocumentationMapper.java` emits. Each row cites the first mapper line that emits the key. A key that the mapper emits on more than one line has one row.

| Key | Where it sits | Mapper line |
|---|---|---|
| `hydra` | `@context` prefix, both documents | `ApiDocumentationMapper.java:62` |
| `rdf` | `@context` prefix, both documents | `ApiDocumentationMapper.java:63` |
| `rdfs` | `@context` prefix, both documents | `ApiDocumentationMapper.java:64` |
| `xsd` | `@context` prefix, both documents | `ApiDocumentationMapper.java:65` |
| `@context` | top level, both documents | `ApiDocumentationMapper.java:33` |
| `@id` | top level, both documents; also in each supported class, in each `hydra:property` object and in each reference object | `ApiDocumentationMapper.java:34` |
| `@type` | top level, both documents; also in each supported class, supported property and `hydra:property` object | `ApiDocumentationMapper.java:35` |
| `hydra:title` | top level, both documents; also in each supported class and supported property | `ApiDocumentationMapper.java:36` |
| `hydra:entrypoint` | top level, ApiDocumentation document | `ApiDocumentationMapper.java:37` |
| `hydra:supportedClass` | top level, ApiDocumentation document | `ApiDocumentationMapper.java:39` |
| `hydra:apiDocumentation` | top level, entry point document | `ApiDocumentationMapper.java:55` |
| `hydra:supportedProperty` | inside each `hydra:supportedClass` entry | `ApiDocumentationMapper.java:82` |
| `hydra:property` | inside each `hydra:supportedProperty` entry | `ApiDocumentationMapper.java:93` |
| `hydra:writable` | inside each `hydra:supportedProperty` entry | `ApiDocumentationMapper.java:97` |
| `rdfs:range` | inside each `hydra:property` object | `ApiDocumentationMapper.java:117` |

Two keys are conditional, so they have no row. `rdfs:subClassOf` sits in a supported class and is emitted only when the type has at least one super type (`ApiDocumentationMapper.java:74-76`). `hydra:required` sits in a supported property and is emitted, with the value `true`, only when the property's minimum cardinality is above 0 (`ApiDocumentationMapper.java:94-95`).

## Link header

Handlers in `org.sequeless.app.rest` and its subpackages add a `Link` header whose rel is `http://www.w3.org/ns/hydra/core#apiDocumentation`. The target is the ApiDocumentation path. `ApiDocumentationLinkInterceptor` sets it when the handler is a `HandlerMethod` whose bean type is in that package or a child package (`sequeless-app/src/main/java/org/sequeless/app/rest/hydra/ApiDocumentationLinkInterceptor.java:44-53`). Actuator and springdoc handlers are not in that package, so they do not carry the header. `HydraLinkConfiguration` (config package) registers the interceptor (`sequeless-app/src/main/java/org/sequeless/app/config/HydraLinkConfiguration.java:27`).
