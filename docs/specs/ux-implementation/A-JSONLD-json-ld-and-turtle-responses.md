# A-JSONLD: object, page and type responses as JSON-LD, and Turtle on request

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Refs #290` (owner decision 3, index decision 12).
- Wave: 6.
- Depends on: A-RELATED, A-STATE and A-TLABEL. They finish the shape of `BusinessObjectResponse` (`references`, `related`), the page and the descriptor, and they hand over `sequeless-app/pom.xml` (part order: A-FILTER, then this unit).
- Can run in parallel with: A-HIST, A-DRYRUN, A-IMPORT.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server. The Turtle and the context document below are derived by hand from the JSON-LD 1.1 rules `[I]`.

## Goal

The body of `GET /api/objects/{type}/{id}`, `GET /api/objects/{type}` and `GET /api/types/{type}` is still the plain JSON of today, and it is also JSON-LD. A client that ignores keys starting with `@` sees no change. A client that reads JSON-LD gets a context document per type. `Accept: text/turtle` returns the same graph as Turtle. One configuration key switches the feature off. Serves D3.

## Who reads this (the four kinds of client) `[I: the index names no list]`

1. The Angular UI: sends `Accept: application/json`, ignores `@` keys.
2. An integration client: plain JSON, ignores `@` keys, keeps working unchanged.
3. A JSON-LD client: sends `Accept: application/ld+json`, follows `@context`.
4. An RDF client, including a language-model tool: sends `Accept: text/turtle`, wants triples and no context fetches.

## Design (DR-37 and the ArchUnit rules)

- DR-37 stays valid `[C]`: additive only; `sequeless.api.base-iri` empty means path-only `@id`; no Jena in the `rest` packages. No DR-NN section is added (A-DOCS writes ADR 0001).
- No controller and no response record changes. The three `@` keys are added to the serialised body by a `ResponseBodyAdvice` for JSON media types, and by the Turtle converter for `text/turtle`. Both use one pure class, `JsonLdDecorator`, that works on a `Map`.
- Jackson is Jackson 3 (`tools.jackson`) in Spring Boot 4.1.1 `[C: spring-boot-starter-jackson 4.1.1 is the starter of spring-boot-starter-web; read from the local Maven cache]`. The advice takes the auto-configured `tools.jackson.databind.json.JsonMapper` and calls `convertValue(body, Map)`. Do not use Jackson 2 classes for this.
- Jena is used only in `APP/config` (the Turtle converter), never in `org.sequeless.app.rest..` (`HydraArchitectureTest` bans it in `rest.hydra` `[C]`; step 8 adds the same rule for all of `rest`). The Turtle path inlines every context, so the Jena parser never fetches a URL.

## Owned files

| Path | Action |
|---|---|
| `APP/config/JsonLdConfiguration.java` | new (conditional beans; `WebMvcConfigurer.extendMessageConverters`) |
| `APP/config/JsonLdTurtleConverter.java` | new |
| `APP/rest/jsonld/JsonLdDecorator.java`, `TypeContexts.java`, `JsonLdIris.java`, `JsonLdResponseAdvice.java`, `JsonLdNotAcceptableAdvice.java`, `package-info.java` | new |
| `APP/rest/TypeContextController.java` | new |
| `sequeless-app/pom.xml` | edit (part, second): add `org.apache.jena:jena-arq` and `jena-core`, no version (both managed in the root `pom.xml` `[C]`) |
| `sequeless-app/src/main/resources/application.yaml` | edit (only A-JSONLD edits it) |
| `APPT/rest/jsonld/JsonLdDecoratorTest.java`, `TypeContextsTest.java`, `JsonLdArchitectureTest.java`, `JsonLdResponseAdviceOrderTest.java` | new |
| `APPT/config/JsonLdTurtleConverterTest.java` | new |
| `APPT/JsonLdEndToEndTest.java`, `APPT/JsonLdDisabledEndToEndTest.java` | new |
| `APPT/WireCompatibilityTest.java` | edit (part, third: A-LABELS first, A-RELATED if it changes keys, then this unit) |

Reads only: `APP/rest/hydra/ApiDocumentationLinkInterceptor.java` and `HydraPaths.java` (package-private; copy the base path rule), `APP/config/HydraLinkConfiguration.java` (pattern for a config `WebMvcConfigurer`), `APP/config/ApiPathPrefixConfiguration.java`, `APPT/rest/hydra/HydraArchitectureTest.java`, `docs/architecture/02-decision-records.md` (DR-37), the three response records.

## Contract

Keys and flag (index 5.1). `sequeless.api.json-ld.enabled` (default `true`, read with `@ConditionalOnProperty(..., matchIfMissing = true)`). `sequeless.api.base-iri` (default unset). When the flag is `false`: no `@` keys, no converter, `text/turtle` on these routes gives 406, and `GET /api/types/{type}/context` gives 404.

IRIs. `iri(path)` is `<base-iri without trailing slash><context path><base path><path>`; with no base IRI it is `<context path><base path><path>`, which is relative. The base path is `sequeless.api.base-path` (blank allowed). IRIs never come from the `Host` header, except the Turtle base below.

| Body | Added keys (first, in this order) |
|---|---|
| Object (`BusinessObjectResponse`) | `@context`: string `iri("/types/{type}/context")`; `@id`: `iri("/objects/{type}/{id}")`; `@type`: the `typeIri`. Every entry of `references` gains `@id` of the target, `iri("/objects/{entry.type}/{entry.id}")`, as its first key. |
| Page (`QueryResultResponse`) | `@context`: inline map (below); `@id`: `iri("/objects/{type}")` without the query string; `@type`: `hydra:Collection`. Each item is decorated as an object. |
| Type detail (`TypeDetailResponse`) | `@context`: inline map (below); `@type`: `api:Type`. The key `iri` is an alias of `@id`. |

Never decorated: arrays (`GET /types`), `ProblemDetail`, `ErrorResponse`, the discovery documents (already JSON-LD), `GET /api/ontology`, the transitions list, and every other body. Existing keys keep name, value and order.

Page context: `{"@version":1.1,"hydra":"http://www.w3.org/ns/hydra/core#","api":"https://sequeless.dev/ns/api#","items":{"@id":"hydra:member","@container":"@set"},"totalItems":"hydra:totalItems","page":"api:page","size":"api:size","totalPages":"api:totalPages","facets":{"@id":"api:facets","@type":"@json"}}`.

Type-detail context: `{"@version":1.1,"@vocab":"https://sequeless.dev/ns/api#","api":"https://sequeless.dev/ns/api#","rdfs":"http://www.w3.org/2000/01/rdf-schema#","iri":"@id","label":"rdfs:label"}`.

`GET /api/types/{type}/context` (short name only; `TypeContextController`, in `org.sequeless.app.rest`, so it gets the base path and the `Link` header). Status 200, `application/ld+json`, header `ETag` with the Ontology version, `Cache-Control: no-cache`; 404 for an unknown type or when the flag is off. The document is built from the live type (`MetaModelService.describeType`) by `TypeContexts`:
- `"@version": 1.1`, `xsd`, `api` prefixes.
- Envelope terms: `id`, `type`, `typeIri`, `state`, `label` map to `api:` terms; `version` to `api:version` typed `xsd:long`; `audit` to `api:audit` with a scoped context for `createdAt`, `createdBy`, `updatedAt`, `updatedBy` (so an ontology property called `createdAt` does not clash); `properties` and `references` are `"@nest"`; `related` is `api:related` typed `@json`.
- One term per property short name mapped to its property IRI. Attributes: `@type` is `xsd:integer`, `xsd:long`, `xsd:decimal`, `xsd:double`, `xsd:boolean`, `xsd:date`, `xsd:time`, `xsd:dateTime`, `xsd:duration`, `xsd:anyURI` by `Datatype`; `STRING` has no `@type`. Relationships: no `@type`, because the value in `properties` is a bare id, not an IRI.
- A property whose short name equals an envelope term (`id`, `type`, `typeIri`, `version`, `state`, `audit`, `properties`, `references`, `related`) is left out; the envelope term wins. `label` is the exception: the property wins. The test `propertyNamedLikeAnEnvelopeTermIsOmitted` pins this.

Accept handling (kinds 1 to 4):

| `Accept` | Object, page, type detail | Other bodies |
|---|---|---|
| absent, `*/*`, `application/json` | JSON with `@` keys | unchanged |
| `application/ld+json` | same body, `Content-Type: application/ld+json` | unchanged |
| `text/turtle` | Turtle of the decorated body | 406, except `GET /api/ontology` |
| any other type | 406 problem `https://sequeless.dev/problems/not-acceptable` | same |

Turtle details. The decorator runs in inline mode: each `@context` URL is replaced by the context map, so no document is ever fetched. The converter serialises the map with `JsonMapper`, parses it with Jena's JSON-LD 1.1 reader (`Lang.JSONLD11`) against a base, and writes Turtle with prefixes `api`, `hydra`, `xsd` and the ontology namespace. Base: `base-iri` if set; else the request URL (`HttpServletRequest.getRequestURL()`), which is what a client would resolve the relative IRIs against. When no `base-iri` is set the response also carries `Cache-Control: no-store`. A deployment that serves RDF to other parties sets `base-iri` (owner question Q7).

### Worked example: Project (`sequeless-app/src/main/resources/ontology/reference.ttl`)

Context document, `GET /api/types/Project/context`:

```json
{"@context":{"@version":1.1,
 "xsd":"http://www.w3.org/2001/XMLSchema#","api":"https://sequeless.dev/ns/api#",
 "id":"api:id","type":"api:type","typeIri":"api:typeIri","state":"api:state","label":"api:label",
 "version":{"@id":"api:version","@type":"xsd:long"},
 "audit":{"@id":"api:audit","@context":{"createdAt":{"@id":"api:createdAt","@type":"xsd:dateTime"},"createdBy":"api:createdBy","updatedAt":{"@id":"api:updatedAt","@type":"xsd:dateTime"},"updatedBy":"api:updatedBy"}},
 "properties":"@nest","references":"@nest","related":{"@id":"api:related","@type":"@json"},
 "title":"https://sequeless.dev/ns/ref#title","description":"https://sequeless.dev/ns/ref#description",
 "status":"https://sequeless.dev/ns/ref#status",
 "createdAt":{"@id":"https://sequeless.dev/ns/ref#createdAt","@type":"xsd:dateTime"},
 "hasTask":"https://sequeless.dev/ns/ref#hasTask","owner":"https://sequeless.dev/ns/ref#owner",
 "openTaskCount":{"@id":"https://sequeless.dev/ns/ref#openTaskCount","@type":"xsd:integer"},
 "totalEstimatedHours":{"@id":"https://sequeless.dev/ns/ref#totalEstimatedHours","@type":"xsd:decimal"}}}
```

The same object as JSON (`GET /api/objects/Project/3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11`, no base IRI, base path `/api`):

```json
{"@context":"/api/types/Project/context",
 "@id":"/api/objects/Project/3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11",
 "@type":"https://sequeless.dev/ns/ref#Project",
 "id":"3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11","type":"Project",
 "typeIri":"https://sequeless.dev/ns/ref#Project","version":3,"state":"Active",
 "properties":{"title":"Alpha","status":"open","owner":"9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933","openTaskCount":4,"totalEstimatedHours":12.5},
 "references":{"owner":{"@id":"/api/objects/Person/9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933","id":"9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933","type":"Person","label":"Ann"}},
 "audit":{"createdAt":"2026-12-01T09:30:00Z","createdBy":"anonymous","updatedAt":"2026-12-02T14:05:00Z","updatedBy":"anonymous"}}
```

The same object with `Accept: text/turtle` (request URL on `https://example.org`; lexical forms of numbers may differ in the real output, so tests compare graphs, not text):

```turtle
@prefix api: <https://sequeless.dev/ns/api#> .
@prefix ex:  <https://sequeless.dev/ns/ref#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

<https://example.org/api/objects/Project/3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11>
    a ex:Project ;
    api:id "3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11" ;
    api:type "Project" ;
    api:typeIri "https://sequeless.dev/ns/ref#Project" ;
    api:version "3"^^xsd:long ;
    api:state "Active" ;
    api:audit [ api:createdAt "2026-12-01T09:30:00Z"^^xsd:dateTime ; api:createdBy "anonymous" ;
                api:updatedAt "2026-12-02T14:05:00Z"^^xsd:dateTime ; api:updatedBy "anonymous" ] ;
    ex:title "Alpha" ;
    ex:status "open" ;
    ex:openTaskCount 4 ;
    ex:totalEstimatedHours 12.5 ;
    ex:owner "9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933" ,
             <https://example.org/api/objects/Person/9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933> .

<https://example.org/api/objects/Person/9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933>
    api:id "9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933" ;
    api:type "Person" ;
    api:label "Ann" .
```

`ex:owner` has two values by design: the bare id literal from `properties` (the plain JSON contract stays) and the link from `references`. A client that wants links uses the IRI value.

## Steps

1. Write `JsonLdIris` (the `iri` rule above). Check: `JsonLdDecoratorTest.objectIdUsesBaseIriWhenSet`, `objectIdIsRelativeWhenBaseIriUnset`, `contextPathIsIncludedInIds`, `blankBasePathGivesRootRelativeIds`.
2. Write `TypeContexts` and `TypeContextController`. Check: `TypeContextsTest` (cases in the tests list) and `JsonLdEndToEndTest.contextEndpointReturnsLdJsonWithNest`.
3. Write `JsonLdDecorator` with modes `LINKED` and `INLINE` and three operations (object, page, type). Check: its unit tests.
4. Write `JsonLdResponseAdvice` as `@ControllerAdvice(basePackages = "org.sequeless.app.rest")` with `@ConditionalOnProperty` (same condition). Annotate it `@Order(200)`. A-LABELS' `ReferenceResponseAdvice` carries `@Order(100)` and fills `references`; it must run first, because it ignores a body that is already a `Map`. A lower number runs first. The test `JsonLdResponseAdviceOrderTest` asserts that both numbers exist and that 100 is lower than 200. It acts only when the body class is one of the three and the selected media type is compatible with `application/json` or `application/*+json` and is not `application/problem+json`. Check: `defaultAcceptReturnsJsonWithAtKeys`.
5. Write `JsonLdTurtleConverter` (`HttpMessageConverter<Object>`, supports `text/turtle`, writes only the three classes, reads nothing) and register it in `JsonLdConfiguration.extendMessageConverters` at the end of the list `[C: WebMvcConfigurer has extendMessageConverters in Spring 7.0.9]`. Check: `JsonLdTurtleConverterTest`, `turtleForObjectContainsTypeAndProperties`.
6. Handle 406: the class `APP/rest/jsonld/JsonLdNotAcceptableAdvice` with a handler for `HttpMediaTypeNotAcceptableException` that sets the request attribute `HandlerMapping.PRODUCIBLE_MEDIA_TYPES_ATTRIBUTE` to `application/problem+json` and returns a `ProblemDetail` of type `not-acceptable`. It is the class `JsonLdNotAcceptableAdvice` (`@RestControllerAdvice(basePackages = "org.sequeless.app.rest")`, not conditional on the flag). Do not edit `ApiExceptionAdvice`. Check: `unsupportedAcceptIs406Problem`.
7. Edit `pom.xml` and `application.yaml`: under `sequeless.api` keep `base-path`, add `json-ld.enabled: true` and a commented `base-iri` line.
8. Add `JsonLdArchitectureTest` (no class in `org.sequeless.app.rest..` depends on `org.apache.jena..`, plus a non-vacuity look-up of `JsonLdDecorator`). Do not edit `ArchitectureTest.java` or `HydraArchitectureTest.java`.
9. Edit `WireCompatibilityTest`: add `@context`, `@id`, `@type` to the expected key sets of `browseEnvelopeHasExactlyTheQueryResultKeys`, `readBusinessObjectHasExactlyTheObjectKeysAndAnEtag` (A-LABELS added `references` earlier) and `typeDetailHasExactlyTheTypeDetailKeys` (the type detail gains `@context` and `@type`; `iri` stays). The error-body test is unchanged.

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (D3). Docker is needed for the end-to-end classes.

- `JsonLdDecoratorTest`: the four IRI cases; `referencesEntriesGetAtId`, `repeatableReferencesGetAtIdEach`, `pageGetsInlineContextAndCollectionType`, `pageItemsAreDecoratedAsObjects`, `typeDetailGetsInlineContextAndType`, `inlineModeEmbedsTypeContextInsteadOfUrl`, `noContextUrlSurvivesInlineMode`, `existingKeysAndOrderAreKept`.
- `JsonLdResponseAdviceOrderTest`: `adviceCarriesOrder200`, `labelsAdviceCarriesOrder100AndRunsFirst`.
- `TypeContextsTest`: `mapsEachPropertyToItsIri`, `datatypesGetXsdCoercion` (all 11 `Datatype` values), `relationshipHasNoTypeCoercion`, `propertiesAndReferencesAreNest`, `envelopeTermsAreDefined`, `auditHasScopedContext`, `propertyNamedLikeAnEnvelopeTermIsOmitted`, `contextIsDeterministic`.
- `JsonLdTurtleConverterTest`: `turtleIsIsomorphicToTheJsonLdGraph` (parse both with Jena and compare), `relationshipHasLiteralAndLink`, `writesNothingForOtherBodyClasses`.
- `JsonLdEndToEndTest` (`@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-jsonld")`): `defaultAcceptReturnsJsonWithAtKeys`, `referencesEntriesCarryAtId` (pins the advice order), `applicationJsonLdReturnsTheSameBodyWithLdContentType`, `contextEndpointReturnsLdJsonWithNest`, `turtleForObjectContainsTypeAndProperties`, `turtleForPageHasCollectionMembers`, `pageHasContextAndCollectionType`, `typeDetailHasContext`, `unsupportedAcceptIs406Problem`, `errorBodiesAreNotDecorated`, `typesListIsNotDecorated`, `ontologyExportIsStillTurtleText`.
- `JsonLdDisabledEndToEndTest` (`sequeless.api.json-ld.enabled=false`): `bodiesHaveNoAtKeys`, `contextEndpointIs404`, `turtleAcceptIs406`.
- `WireCompatibilityTest`: edited as in step 9. `DiscoveryEndToEndTest` and `LinkHeaderEndToEndTest` must stay green without edits.
- E2E (Playwright) is not touched; edited by reading only elsewhere and not run in CI.

## Acceptance checks

1. `git grep -n "org.apache.jena" -- sequeless-app/src/main/java/org/sequeless/app/rest` exits 1. Fail: any line.
2. `git grep -ln "org.apache.jena" -- sequeless-app/src/main/java/org/sequeless/app/config` prints exactly one path, `.../config/JsonLdTurtleConverter.java`. Pass: one line, that file. Fail: no line, or any other file (Jena outside the converter).
3. `git grep -n "json-ld" -- sequeless-app/src/main/resources/application.yaml` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
4. `git grep -n "getServerName\|X-Forwarded\|getHeader(\"Host\")" -- sequeless-app/src/main/java/org/sequeless/app/rest` exits 1: ids in JSON never use the host.
5. D3 gate exits 0.

## Not in this unit

- Hydra `Operation`s, `hydra:search`, links between resources, a link from the entry point to collections (DR-37 later slices).
- SPARQL, an RDF store, a Turtle request body.
- The `Link` header stays as it is; no new link format.
- Documentation (A-DOCS).

## Rollback

Revert the PR, or set `sequeless.api.json-ld.enabled=false`. Only added keys disappear.

## If blocked

- `references` entries lack `@id` in the end-to-end test: the advice order is wrong. Check that A-LABELS merged `@Order(100)` on `ReferenceResponseAdvice`; if it did not, stop and report (do not edit that file).
- `ResponseBodyAdvice` does not fire for a `ResponseEntity` body (index assumption 26): wrap the decoration in the Jackson converter that `extendMessageConverters` sees (decorate inside `write`) and say so in the PR.
- The `JsonMapper` bean has another type: read `spring-boot-jackson` 4.1.1 and inject that type; keep Jackson 2 out.
- Titanium rejects `"@type":"@json"` or the scoped `audit` context: replace that term by a plain `api:` term and say so in the PR. Keep the rest.
- A 406 problem body cannot be written for an unwritable `Accept`: return the empty 406 Spring gives and note it in the PR.
- Jena dependency convergence fails: use the Jena version of the root `pom.xml` after A-BOM2; do not add exclusions.
