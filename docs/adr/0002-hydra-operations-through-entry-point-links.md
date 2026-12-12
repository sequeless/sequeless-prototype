# 0002. Hydra operations through entry point links

- Status: proposed
- Date: 2026-12-11

## Context

DR-37 decision (c) asks the discovery surface to describe the operations a client can run, not only the types. The operations are the list, read, add, edit, delete and fire actions of each type, and each one needs its own variables, method and body. The operations contract for this slice is kept outside this repository; this record states what the code does and where it differs from that contract.

The discovery documents are built by `ApiDocumentationMapper` and served by `DiscoveryController`. The entry point links to the ApiDocumentation, which describes the classes. Nothing in the documents said which requests a client could send.

## Decision

We will describe each operation as a templated link on the entry point, and describe the wire envelope of its requests as classes in the ApiDocumentation.

1. Links on the entry point, one per operation. Each operation has its own variables, so each has its own IRI template. The key is `api:<Type>.<verb>`, for example `api:Project.edit`, and its value is a `hydra:TemplatedLink` with a `hydra:IriTemplate`.
2. Request classes describe the wire envelope. `api:<Type>.AddRequest` and `api:<Type>.EditRequest` carry `properties`, and the edit also carries `version`. `api:<Type>.Properties` lists the writable properties of the type.
3. `api:name` is the operation name and the wire key. It is unique in the document.

The following deviations from the operations contract are part of this decision.

- Discovery `@id`s and templates stay path-only (D27). The discovery code ignores `sequeless.api.base-iri`, so with the base IRI set, object `@id`s are absolute and discovery paths are not. Reading the base IRI in discovery would change the discovery `@id`s, the `hydra:entrypoint` and `hydra:apiDocumentation` references and the template prefix together; that is a separate change.
- One `api:FireRequest` class is emitted once per document and every fire operation refers to it (D29). It is emitted even when no type has a user transition.
- Every property of a request class is marked `hydra:writable: true` (D33). The contract marks no request-class property writable. The MCP's input check accepts only writable keys, so without the flag every write would be rejected.
- The entry point returns 200 with the static document and no links when reading the schema or the state machines throws. The ApiDocumentation returns 200 without its operations when reading the state machines throws (D35). Reading the schema there is not caught, as before. The entry point therefore depends on the metamodel, and this is the fallback that keeps its status unchanged. Propagating the exception would turn `GET /api/entrypoint` into a 500, which the contract forbids.
- The membership test replaces the count test. `DiscoveryEndToEndTest` checks that each reference class is present, that `api:EntryPoint` and `api:FireRequest` are present, and that the request classes of each addable type are present. It no longer counts the classes (D36). The count and the exact ids change because the request classes and `api:EntryPoint` join `supportedClass`.
- The end-to-end test fires `hold` through the fire link on an activated `Project` (D37). The activation runs without an outbound call, because the test context has no automation adapter.
- The browse template does not include `facets`, although `ObjectsController` accepts them. The template follows the contract. Adding the variable later is the reversal.
- `hydra:search` is not on the collection in this slice. DR-37 decision (c) lists it in its minimum subset, and DR-37 is not edited here. The reversal is to add the search link later. It duplicates `T.browse`, so it waits for a use that needs it.
- The server also accepts an `If-Match` header in place of a body `version`. The envelope does not model it in this slice. The transition endpoint accepts a body that is optional. The fire body is therefore optional on the server, and the envelope documents `expectedVersion` as required when a body is sent. `ObjectsEndToEndTest.java:196` sends an edit with no `version`. The end-to-end test here sends `version` in the body.

## Consequences

- Clients can list the operations and build each request from the documents. Each operation's method and expected and returned classes are in the ApiDocumentation.
- The entry point depends on the metamodel. A failure is logged and answered with the fallback, not with an error. A test asserts the 200 for the fallback in `DiscoveryControllerTest`.
- When `sequeless.api.base-iri` is set, object `@id`s are absolute while discovery paths and templates are not. Clients that join the two must not assume they share a prefix.
- The request classes add classes to the ApiDocumentation. Any consumer that counts `supportedClass` entries will see more of them.
- The MCP prototype's catalogue depends on these documents. It drops a template variable that clashes with a writable body key (D22), and it does not check required body keys, which the server validates.

### Open item: scalar acceptance (D34)

The request records take raw values. The store takes a bare value for a single-valued property and a list for a list-valued one, decided by the ontology's cardinality. The contract carries no cardinality, so the request class advertises a datatype or link value inside a nested object as either a scalar or an array of scalars. The end-to-end test sends both forms in one edit: a list for `title` and a bare scalar for `estimatedHours`.

Reversal: add a cardinality marker to the ApiDocumentation, which makes the advertised schema exact. That is a Java change in the mapper and changes the MCP's input shapes.

## Reversal

Reversal of the Java operations as a whole removes the links and the extra classes, which changes no data. It also reverts the `api` prefix in `context()`, the entry point `@type` array form, `api:name` on supported properties, the `hydra:writable` flags on request-class properties and the entry point fallback. This reopens the mapper, the controller, their tests, the rest-api.md section and this record. The MCP prototype has nothing to list without the links, so it is reversed with them.
