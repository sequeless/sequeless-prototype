# 0001. One response body that is plain JSON and JSON-LD

- Status: accepted
- Date: 2026-12-07

## Context

DR-37 made the Hydra discovery surface additive and left object-level JSON-LD and `Accept` negotiation for a later slice. The UI needs plain JSON. Integration clients and language-model tools want a graph. A separate RDF endpoint would duplicate every route.

## Decision

We will serve one body per resource. It stays plain JSON and gains `@context`, `@id` and `@type`, so it is also JSON-LD. A per-type context document uses `@nest` for `properties` and `references`. `Accept: text/turtle` returns the same graph as Turtle, converted inside the app. Jena stays out of the `rest` packages; one converter in `org.sequeless.app.config` does the Turtle conversion. The flag `sequeless.api.json-ld.enabled` turns the feature off. Identifiers are relative until `sequeless.api.base-iri` is set.

## Consequences

- The app adds no SPARQL endpoint and no RDF store. Turtle is a view of one response.
- A relationship value appears twice in the graph: as a bare id literal, and as a node with an `@id`.
- A property whose name matches an envelope term is left out of the context, except `label`, where the property wins.
- The Turtle base is the request URL when no base IRI is set, and those responses carry `Cache-Control: no-store`.
- DR-37 decisions (a) and (b) hold. Decision (c) is partly built: `hydra:search` and Operations are not built. Its "Not implemented on main" note is out of date, and the DR log is not edited (`docs/agents/domain.md`).

Reversal: dedicated RDF endpoints.
