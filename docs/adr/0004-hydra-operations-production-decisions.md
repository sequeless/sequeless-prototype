# 0004. Production decisions for the Hydra operations

- Status: proposed
- Date: 2026-12-18

## Context

[ADR 0002](0002-hydra-operations-through-entry-point-links.md) puts the operations on the discovery documents and lists where the prototype differed from the operations contract. The prototype then showed ten findings that production had to settle. This record gives the decision for each finding as the code ships it. The production spec `hydra-operations-production` and the operations contract are kept outside this repository.

The findings came from these forces:

- Object `@id`s follow `sequeless.api.base-iri`, but the discovery IRIs were built from the path alone, so the two rules disagreed when the base IRI was set.
- The MCP client rejects a key that is not `hydra:writable`, and the request classes did not mark their properties writable.
- The server accepts `If-Match` where the envelope carries `version` or `expectedVersion`, and it accepts `facets`, which the Browse template did not list. DR-37 decision (c) asks for `hydra:search`, which the prototype deferred.
- Status codes were written by hand, so a change to the controller could leave the document wrong with no failing test.
- A fault in the reads behind discovery had to leave the entry point reachable, with no operations rather than a 5xx, and a caller had to see only the types it may browse.
- The server accepts a single-element list for a multi-valued property, but no marker told a client which form a value takes.
- The prototype's end-to-end test fired only transitions with no outbound action, so the path through an outbound action had no test, and the MCP client merges template variables and body keys into one input, so a name in both would collide.

## Decision

We will make the following ten choices. Where the shipped code differs from the first wording in the production spec, the choice says what shipped.

1. **Discovery IRIs follow `sequeless.api.base-iri`, like object `@id`.** `JsonLdIris` builds every discovery IRI: the `@id` of both documents, `hydra:entrypoint`, `hydra:apiDocumentation`, every template and the `Link` target. With the base IRI unset they are relative; with it set they are absolute. The base IRI never comes from the `Host` header. This revises the path-only discovery in ADR 0002. [ADR 0001](0001-one-body-for-json-and-json-ld.md) already set this rule for object `@id`s.

2. **Request-class properties are `hydra:writable: true`.** Every property of `api:<Type>.AddRequest`, `api:<Type>.EditRequest`, `api:FireRequest` and `api:<Type>.Properties` is writable and not readable. A read-only property, which includes every derived one, is left out of `api:<Type>.Properties`.

3. **`If-Match` is not modelled. The body form is the contract.** The server still accepts `If-Match` in place of `version` on edit and delete, and in place of `expectedVersion` on fire. Hydra Core has no term for a request header, so we will not add one. The envelope describes the body only. The edit and fire descriptions say "Send the version you read."; the delete description does not. Delete has no body, so the body form does not reach it (see Consequences). Revised for delete by [ADR 0005](0005-delete-requires-version.md): the version is a required `version` query variable, and the delete description asks for it.

4. **The Browse template has `facets`, and every object collection carries `hydra:search`.** The Browse template is `/objects/T{?q,filter,sort,page,size,expand,facets}`. The `T.browse` link on the entry point and the `hydra:search` of each object collection come from one builder, `IriTemplate.browse`, so they cannot differ. The type list at `/types` is not a Hydra collection and carries no `hydra:search`. `hydra:view` paging stays unbuilt.

5. **Status codes are constants per verb, pinned to the controller by a reflection test.** `EntryPointLinks` holds one list of statuses per verb, and each code carries the sentence of its `@ApiResponse` as its title. `StatusTableMatchesControllerTest` reads the annotations of the matching `ObjectsController` method and fails when the codes differ. The builder has no Spring types, so it cannot read the annotations itself.

6. **Discovery answers 200 on a fault in its reads, and shows only browsable types.** A fault while reading the schema, the Behaviour, the automation port or a BROWSE check gives 200 with the static document. It logs one warning per request, and the response carries `Cache-Control: no-store` and no `ETag`. A type appears only for a caller with BROWSE on it. A caller with BROWSE on no type gets the static document with the normal headers and no warning. Every other answer carries `Cache-Control: private` and `Vary: Authorization`, and no `ETag`. The production spec asked for a fallback on any error. The shipped rule covers faults in the reads only: a defect in building the operations is not caught.

7. **`api:multiple` tells a client the form of a value.** Each property of `api:<Type>.Properties` carries `api:multiple`: `true` for a property that takes more than one value, so the client sends a list, and `false` for one that takes at most one, so the client sends a bare scalar. A property is single-valued when `Cardinality.maxIsExactlyOne()` holds, the same test the query code uses.

8. **A test never fires a transition with an outbound action against an outside address.** `HydraOperationsEndToEndTest` fires only transitions that have no outbound action. It sends `hold` to a Draft Project and checks the documented 409. The successful fire of `activate`, which carries a webhook, is in `HydraOperationsOutboundActionEndToEndTest`, which redirects the webhook to an in-process stand-in. Each fire description says when its transition has an outbound action and names the kind, for example "This transition has an outbound action of kind webhook."

9. **A test, not run-time code, keeps template variables and body keys apart.** The template variables come from a fixed set: `id`, `q`, `filter`, `sort`, `page`, `size`, `expand` and `facets`. The body keys come from another fixed set: `properties`, `version` and `expectedVersion`. The properties of a type sit under `properties`, so they never meet a variable. `ApiDocumentationMapperTest` asserts that the two sets are disjoint for every operation. Revised for delete by [ADR 0005](0005-delete-requires-version.md): it adds the variable `version` for delete only. Delete has no body, so the two sets stay disjoint in each operation.

10. **The `Link` relation stays the full Hydra IRI.** The relation is `http://www.w3.org/ns/hydra/core#apiDocumentation`. Its target follows decision 1.

This record revises the deviations in ADR 0002 on discovery IRIs and on `facets` and `hydra:search`. ADR 0002 is otherwise unchanged.

## Consequences

- A client can build every request from the documents. The body shape is exact, and `api:multiple` tells it the form of each value.
- A client cannot tell "no operations because the caller may browse nothing" from "no operations because a read failed" by the body alone. Only the `Cache-Control: no-store` header of a fault separates them.
- Discovery depends on the caller, so caches must vary on `Authorization`. No `ETag` is sent.
- The status table and the controller change together. A drift fails the build.

### Settled open questions

- **Scalar acceptance.** The write path, `DefaultBusinessObjectService` in store-core, calls `ValueCoercer.coerce`. The coercer, as shipped in store-core 0.2.1, rejects a list for a property that takes at most one value ("expected a single value, got a list") and rejects a bare scalar for one that takes more ("expected a list, got a single value"). So `api:multiple` needs no server change. The end-to-end edit sends a list for the unbounded `title` and a bare scalar for `estimatedHours` in one request, and expects a 2xx.
- **In-process stand-in for outbound actions.** The stand-in reuses the `WebhookStandInActionExecutor` pattern. This change moved that pattern out of `TransitionsEndToEndTest` into the `support` test package, so both tests share it.
- **The browse status row.** The `@ApiResponse` annotations of `ObjectsController.browse` are 200, 400 and 404, and the reflection test pins that row.

### Defaults kept for the open items

- **Write operations for every caller (question 2).** Every operation of a type is listed for every caller who may browse the type. A write the caller may not run answers 403, which no operation lists.
- **No degraded marker (question 4).** A fault gives the static document with `Cache-Control: no-store`. No key marks it as degraded.
- **Link property IRIs in `api:` (question 6).** The property IRIs of the entry point and of the request classes stay in the `api:` namespace.

### Gaps between the spec and the shipped code

- **Delete has no version in the contract.** Delete has no body, so no request class describes it. The server reads an optional version only from `If-Match`, which the envelope does not model. A client that follows the document deletes without a version check, and the server accepts that. Decision 3 does not hold for delete. The spec's consequence, that a client which follows the document always sends a version, holds for edit and fire only. An owner decision is needed: model `If-Match` for delete, or give delete a body. Resolved by [ADR 0005](0005-delete-requires-version.md): delete takes a required `version` query variable, and `If-Match` still works in its place.
- **Only the edit and fire descriptions ask for a version.** The delete description does not say "Send the version you read.". Resolved by [ADR 0005](0005-delete-requires-version.md).
- **403 is listed nowhere.** `hydra:possibleStatus` mirrors the `@ApiResponse` annotations, which list no 403, so a denied write is not in any operation's list. The REST contract documents the global 403.
- **No `ETag`.** The spec allowed one when present. None is sent.
- **The type list is not a collection.** The spec named the type collection among the collections that carry `hydra:search`. `/types` is not decorated, so it carries none.
- **The MCP prototype uses absolute IRIs as given.** With `sequeless.api.base-iri` on another origin than the entry point the MCP was given, every template points at that origin. The MCP sends its token only to the entry point's origin, so those calls go without it and fail with 401, with no message that names the cause.

## Reversal

Remove the writable flags on the request classes, `api:multiple`, the `facets` variable, the `hydra:search` key, the status constants and the discovery fallback, and return the discovery IRIs to the path. Clients that read the new keys lose them. No data changes.
