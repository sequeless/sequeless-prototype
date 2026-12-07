# The `QueryPort`


## In plain language

`ObjectStorePort` (DR-04) commits and reads one object at a time. Listing a type is a different access pattern with its own indexing and query-planning concerns, so it is its own port:
`QueryPort`. The listing takes filters, sorting, facet counts, and free-text search across an abstract type's concrete subtypes.
`01-overview.md`'s port catalogue lists the read, browse, index-preparation and aggregate ports as one row.
The default adapter is `postgres`, with OpenSearch or a SPARQL endpoint as plausible alternative adapters.
DR-13 decided full-text search will live inside the default query adapter (`tsvector` over `sq:searchable` properties).
Full-text search does not sit behind a separate search-index port from day one.
A dedicated search adapter comes only "if facet queries
prove too slow". This document describes the shape that decision was built against.
The last section sketches what a future OpenSearch adapter would look like without changing that shape.

This document reflects the shipped query implementation. Its parts are the SPI records in
`sequeless-app/src/main/java/org/sequeless/spi/query`, the browse use case in
`sequeless-app/src/main/java/org/sequeless/app/query/DefaultObjectQueryService.java`, the
REST layer in `sequeless-app/src/main/java/org/sequeless/app/rest/ObjectsController.java`.
And the default adapter is in
`sequeless-store/store-postgres-jsonb-adapter/src/main/java/org/sequeless/store/postgres/PostgresQueryStore.java`.

## Shapes

`org.sequeless.spi.query` (module `sequeless-app`; `Criterion`, `Operator` and `QueryPort` are in `org.sequeless.store.spi` in `sequeless-store`):

```java
public record Query(
    Set<String> types,              // resolved, concrete-only type IRIs
    List<Criterion> criteria,       // ANDed
    Optional<String> text,          // free-text search term
    List<Sort> sorts,               // applied in list order
    Page page,
    List<String> facetProperties,   // property IRIs, must be sq:facet=true
    boolean includeDeleted) {}      // core always passes false in phase 3

public record Criterion(String property, Operator operator, Optional<Value> value) {}

public enum Operator { EQ, NE, IN, LT, LTE, GT, GTE, CONTAINS, STARTS_WITH, IS_NULL, NOT_NULL }

public record Sort(String property, Direction direction) {}
public enum Direction { ASC, DESC }

public record QueryResult(List<ObjectView> items, long total, Map<String, List<FacetBucket>> facets) {}
public record FacetBucket(String value, long count) {}

public interface ReadPort {
    Optional<ObjectView> read(Scope scope, ReadRequest request);
}

public interface BrowsePort {
    QueryResult browse(Scope scope, Schema schema, Query query);
}

public interface IndexPreparationPort {
    boolean prepare(Scope scope, OntologyVersion version, Schema schema);
}

public interface QueryPort {
    AggregateResult aggregate(Scope scope, Schema schema, AggregateRequest request);
}
```

`Criterion` deliberately reuses `org.sequeless.kernel.values.Value`, rather than inventing a parallel query-value type. The reused type is the same sealed value type that
`BusinessObject` properties already use. Its variants are `TextValue`, `IntegerValue`, `DecimalValue`, `BoolValue`,
`DateValue`, `DateTimeValue`, `ReferenceValue`, and `ListValue`, built through `Value.text(...)`, `Value.integer(...)`, and so on through
`Value.list(...)`.
The shape of `Criterion.value` depends on `operator`:

- `IS_NULL` / `NOT_NULL`: `value` is `Optional.empty()`. Neither operator compares against
  anything.
- `IN`: `value` is present and wraps a `ListValue` of candidate scalar values.
- every other operator (`EQ`, `NE`, `LT`, `LTE`, `GT`, `GTE`, `CONTAINS`, `STARTS_WITH`): `value` is
  present and wraps a scalar `Value` matching the property's datatype.

`Criterion`'s own javadoc is explicit that it does *not* enforce this coherence itself.
`Criterion` does not check that an `IN` criterion's value really is a `ListValue`, or that `value` is empty for
`IS_NULL`. That check is core's job, and core runs it before any `Criterion` reaches a
`QueryPort`. Likewise, `Operator`'s javadoc notes which datatypes each constant is "typically
meaningful for" only informationally. Core enforces operator/datatype coherence (see
"REST filter grammar" below), and the SPI types do not.

`Query.types()` is a **resolved, concrete-only** set of type IRIs, not a single type reference and
not something the port resolves itself. When a request names an abstract type (`WorkItem` in the
reference domain), core expands it to its concrete subtypes (`Task`, `Project`). Core uses the
`Schema`'s type hierarchy *before* constructing the `Query`. The port never sees an
abstract type IRI and never does hierarchy reasoning. `BrowsePort`'s interface-level javadoc is
explicit that `types()` is a union. A matching object's type is any one of the listed IRIs, not
every one at once. The same union semantics `ObjectStorePort#browse`'s `Set<TypeRef>` parameter
already has.

`QueryResult.facets()` is keyed by property **IRI**, matching the IRIs in the originating
`Query.facetProperties()`. The REST layer re-keys this to short names (see below).

## REST filter grammar

```text
GET /api/objects/{type}?filter[property][op]=value&q=...&sort=...&facets=...&page=&size=
```

See also the [REST contract](../overview/contracts/rest-api.md) for the `filter` text, `expand` and the `state` field.

Implemented by `ObjectsController#browse`. `filter[<property>][<op>]=<value>` entries are picked out
of the full `MultiValueMap<String,String>` of query parameters. `ObjectsController#browse` binds the query parameters as `allParams`, since Spring's
native bracket-map binding is too fragile to rely on for this. The regex is:

```java
private static final Pattern FILTER_KEY = Pattern.compile("filter\\[([^\\]]+)\\]\\[([^\\]]+)\\]");
```

| REST `<op>` token | `Operator` constant |
|---|---|
| `eq` | `EQ` |
| `ne` | `NE` |
| `in` | `IN` |
| `lt` | `LT` |
| `lte` | `LTE` |
| `gt` | `GT` |
| `gte` | `GTE` |
| `contains` | `CONTAINS` |
| `startswith` | `STARTS_WITH` |
| `isnull` | `IS_NULL` |
| `notnull` | `NOT_NULL` |

The use case, `DefaultObjectQueryService.parseOperatorToken` (`sequeless-app`), parses `<op>` tokens and matches them case-insensitively.
The controller regex does not match the `<op>` tokens itself;
it only splits the key into a property and a raw token. `<property>` is a short name or full IRI, resolved
against the browsed type's (and its subtypes') properties.

- `in` takes a single comma-separated value (`filter[status][in]=Open,InProgress`), split and
  trimmed by the use case; blank tokens are rejected.
- `isnull` / `notnull` ignore any value part. `filter[assignedTo][isnull]=anything` behaves
  identically to `filter[assignedTo][isnull]=`.
- Multiple filters on **different** properties AND together (the normal case).
- Multiple filters on the **same** property also AND together. This is how range queries are
  expressed, such as `dueDate[gte]=2026-01-01&dueDate[lte]=2026-03-31`. There is no OR combinator.
- `sort=<property>` or `sort=-<property>` (a leading `-` means descending), comma-separated for
  multiple keys, such as `sort=-priority,dueDate` (descending priority, then ascending due date,
  applied in that order).
- `facets=<property1>,<property2>`: comma-separated short names (or IRIs).
- `page`/`size` are unchanged from the existing paging convention: 0-based, default `0`/`20`, size
  silently capped at `200` (`Math.min(size, 200)`, never rejected outright).

An invalid filter/sort/facet property or operator raises `InvalidQueryException`,
carrying one `Violation` per problem, mapped by `ApiExceptionAdvice` to a 400 `ProblemDetail`.
The cases are an unknown property, an operator not applicable
to the property's datatype (such as `contains` on an integer property, `gt` on a boolean).
A facet property that is not `sq:facet=true` is invalid, as is a sort or filter property that is multi-valued.

### Response shape

```json
{
  "items": [ ... ],
  "page": 0,
  "size": 20,
  "totalItems": 137,
  "totalPages": 7,
  "facets": {
    "status": [ { "value": "Open", "count": 42 }, { "value": "Done", "count": 95 } ]
  }
}
```

`QueryResultResponse(items, page, size, totalItems, totalPages, facets)`. `facets` is
`Map<String, List<FacetBucketResponse(value, count)>>`, keyed by property **short name**. Keying by short name is a translation, not a passthrough.
The SPI's `QueryResult.facets()` is keyed by property IRI.
But every other REST-facing shape (object properties, filter/sort/facet request parameters) already uses short names as its wire convention.
So `FacetResponseMapper.toShortNameKeyed` re-keys the map for consistency at the REST boundary
before it ever reaches the client. The mapper resolves each facet
IRI against the *browsed type's own* `properties()` list, falling back to the IRI's own local name.
The fallback applies when a facet property is not found there.
The fallback follows the same rule `Schema` uses for short names generally.
`DefaultObjectQueryService.browse` (`sequeless-app`) validates facet/filter/sort properties against a wider set than `requestType.properties()`.
That set holds every property attributed to the resolved type *or any of its transitive subtypes*,
through `TypeHierarchy.typeAndSubtypes` (`sequeless-store`).
So a facet declared only on a concrete subtype (not on an abstract type being browsed) can validly appear in `QueryResult.facets()`
without appearing in `requestType.properties()`. If there is no fallback, such a facet's key is silently dropped from the response.

## Facet counting: conventional multi-select

`BrowsePort`'s interface-level javadoc states the rule precisely:

> For a facet property `P` in `query.facetProperties()`, the bucket counts returned for `P` are
> computed against every criterion in `query.criteria()`. *Except* any criterion whose `property` is
> `P` itself.

In other words, selecting one bucket of a facet adds a matching `Criterion` for that property.
That selection does not zero out the counts of that facet's sibling buckets. The selection narrows only *other* facets.
`PostgresQueryStore.buildWhere` implements this directly through an `excludingProperty`
parameter that skips any criterion on the property currently faceted.

Worked example, using the reference domain: browsing `Task` with `filter[priority][gte]=3` and
`facets=status`. The main query (and `totalItems`) reflects both the priority filter and whatever
`status` filter is also present, if any. But the `status` facet's own bucket counts are computed
with the priority filter still applied and *any existing `status` filter dropped*. So if the
request also carries `filter[status][eq]=Open`, the `status` facet still shows non-zero counts for
`InProgress` and `Done`. Those counts show how many high-priority tasks are in each other status,
not only `Open`. Only the `priority` filter narrows every facet uniformly, since nothing
facets on `priority` here.

Reference-typed facets (such as `assignedTo`, a `Person` reference on `Task`) resolve to the target
object's `sq:displayLabel`-marked property value rather than a raw id. `FacetBucket`'s own javadoc
is explicit that `value` "is always a display string, never a raw identifier." `sq:displayLabel`
(`docs/architecture/sq-vocabulary.md`) is a boolean annotation marking a datatype property as its
owning type's display label. The reference ontology sets `sq:displayLabel` on `Person.name` and
`WorkItem.title`. So both relationship targets in the domain (`Person` through `assignedTo`,
`Project`/`Task` through any work-item reference) resolve to readable text. `computeReferenceFacet`
joins `sq_object` to itself on the reference's `::uuid` cast and groups by the target type's
`sq:displayLabel` property expression. If the target type declares no `sq:displayLabel` property,
`computeReferenceFacet` falls back to the target id as text (`target.id::text`). The reference
domain never does so, after this vocabulary addition.

## Text search

`q=<text>` matches against every property marked `sq:searchable=true` on the browsed type (in the
reference domain, `WorkItem.title` and `WorkItem.description`, inherited by `Task` and `Project`).

Rather than a single `GENERATED ALWAYS AS` `tsvector` column, `sq_object` carries a plain
`search_vector tsvector` column maintained by a `BEFORE INSERT OR UPDATE` trigger
(`sq_object_update_search_vector`, `V6__search_vector_command.sql` in `sequeless-store`). A generated column's
expression is fixed at DDL time. The expression cannot depend on a dynamic, ontology-driven set of searchable
properties that changes as the ontology is re-imported. The trigger instead reads a registry table,
`sq_searchable_property (tenant_id, property_iri)`, and recomputes `search_vector` by concatenating
the `'text'`-tagged value of every registered property for the row's tenant:

```sql
SELECT string_agg(NEW.props -> sp.property_iri ->> 'text', ' ')
INTO combined
FROM sq_searchable_property sp
WHERE sp.tenant_id = NEW.tenant_id;

NEW.search_vector := to_tsvector('simple', COALESCE(combined, ''));
```

Querying does `search_vector @@ plainto_tsquery('simple', :searchText)` (the `'simple'` text search
configuration (no stemming/stopword removal), used consistently by the trigger, the query, and the
backfill). When `query.sorts()` is empty and `query.text()` is present, results are ordered by
`ts_rank(search_vector, plainto_tsquery('simple', :searchText)) DESC`, then `created_at`, then `id`
as a stable tiebreak (`PostgresQueryStore.buildOrderBy`). See "Default ordering" below for how this
interacts with `BrowsePort`'s own default-order contract.

## `prepare` and the index registry

`IndexPreparationPort.prepare(scope, version, schema)` does two things, both idempotent, both driven by hint flags already
on the `Schema`'s properties:

- For every property with `sq:indexed=true` not already present in `sq_index_registry`
  `(tenant_id, property_iri, index_name, created_at)` (PK `(tenant_id, property_iri)`): runs
  `CREATE INDEX IF NOT EXISTS <name> ON sq_object ((<cast-expression>))`, then registers the row.
  The statement uses the same datatype-aware cast expression that `browse`'s own `WHERE`/`ORDER BY` clauses use.
  `castExpressionLiteral` is a DDL-time twin of `castExpression`, with the property IRI embedded as an escaped literal instead of
  a bind parameter. The literal form is needed because `CREATE INDEX` cannot take bind parameters.
  Index names are deterministic hashes (`"sq_idx_"` plus 16 hex characters of an MD5 digest of
  `tenantId + "|" + propertyIri`). The names are chosen to stay well under PostgreSQL's 63-byte identifier limit
  regardless of how long the property IRI is.
- For every property with `sq:searchable=true` not already present in `sq_searchable_property`:
  inserts it, and `prepare` returns `true` if any new searchable property was registered.
  The host then runs the Command-side backfill of `search_vector` for every existing row of the tenant.
  The backfill runs in the same transaction, through `SearchVectorBackfillPort` (`sequeless-store`; implemented by `PostgresObjectStore`).
  So the registry rows and the backfill commit or roll back together. Its statement stays in sync with the trigger's logic.

Both loops skip already-registered properties, so a repeat call with an unchanged `Schema` is a
no-op beyond the registry lookups. And a `Schema` with no `sq:indexed`/`sq:searchable` properties at
all does nothing.

The host use case `IndexPreparation.prepare` in `sequeless-app` is called from two places (#24):

- `IndexPreparingOntologyAdministration`, right after a successful `importDocument` or `reload` call
  on the admin port (`POST /api/ontology`, `POST /api/types/reload`), using the `Schema` the delegate
  activates (`schemaSource.schema(scope.tenantId())`). `importDocument`'s contract is to
  either return an accepted `ImportReport` or throw, so reaching the index preparation call always
  means the import succeeded.
- `OntologyStartupValidator`, once at startup, for the ontology the application booted with (the
  stored active document, or the one seeded from `sequeless.ontology.source`). It reads
  `schemaSource.schema(TenantId.DEFAULT)` and passes the tenant and the activated version to index preparation, which re-reads the Schema. An application
  that never calls the import or reload endpoint therefore still gets its expression indexes and
  searchable-property registry. `QueryEndToEndTest`'s search and facet assertions depend on this call.

**Operational note.** Phase 3 shipped without the startup call and recorded the missing index
preparation as an open gap. Spec 10 closed it. Startup prepares `TenantId.DEFAULT` only, which is the
only tenant the REST controllers use today.

## Default ordering

When `query.sorts()` is empty:

- and `query.text()` is absent: ascending by `created_at`, then `id` (a stable tiebreak). This
  matches the default order that `ObjectStorePort#browse` documented before spec 13 step P6a and the
  "Result order" item in `BrowsePort`'s javadoc.
- and `query.text()` is present: descending by `ts_rank(search_vector, plainto_tsquery('simple',
  :searchText))`, then ascending by `created_at`, then `id`. This is what `PostgresQueryStore`
  actually implements and what the `BrowseContract` test suite's (`query-testkit`, `sequeless-query`) `textSearchRanksBestMatchFirst`
  exercises, and `textSearchBreaksRankTiesByCreatedAtThenUnsignedId` pins the
  `created_at`, then `id` tie-break. `BrowsePort`'s javadoc ("Result order") states the same
  precedence: explicit sort wins; otherwise relevance; otherwise `(createdAt, id)` ascending.

Any explicit `Sort` in `query.sorts()` always wins over both defaults; `id` is still appended as a
final, stable tiebreak after every explicit sort key.

Ids compare in unsigned byte order of the 16-byte UUID, PostgreSQL's native `uuid` order (DR-21).
Missing sort-key values sort last ascending and first descending.

## A non-SQL adapter sketch

DR-13 allows a separate search index adapter if facet queries prove too slow; the OpenSearch example
below is a sketch, not a recorded decision. Nothing about `QueryPort`'s shape is Postgres-specific.
So an OpenSearch-backed implementation sits behind the exact same interface without
`sequeless-store` (or any use case calling `BusinessObjectService.browse`) ever knowing the
difference:

- **`browse(scope, schema, query)`**: translate `query.criteria()` into a `bool` query's `filter` clauses: `EQ`/`IN` as `term`/`terms`,
  `LT`/`LTE`/`GT`/`GTE` as `range`, `CONTAINS`/`STARTS_WITH` as `wildcard`/`match_phrase_prefix`.
  `IS_NULL`/`NOT_NULL` map to `must_not exists`/`exists`. Translate `query.text()` into a `match` query over a tenant- and type-scoped set of the type's
  `sq:searchable` fields. OpenSearch's own relevance score stands in for `ts_rank`.
  Translate `query.facetProperties()` into `terms` aggregations, one per requested facet.
  Build each aggregation the same "conventional multi-select" way the Postgres adapter builds its per-facet `WHERE` clause.
  The aggregation for facet `P` runs inside a `filter` aggregation (or a sibling query) that includes every criterion in `query.criteria()` except any on `P` itself.
  That is the same exclusion rule, expressed as an aggregation-level filter instead of a SQL `WHERE`.
  A reference-typed facet still needs the *target* object's `sq:displayLabel` value as its bucket key.
  OpenSearch cannot join that value at query time, the way a self-join can in Postgres.
  The practical answer is to denormalize the target's display-label value
  onto the referencing document at index time.
  Update the value whenever the target's label-bearing property changes,
  rather than resolving it per-query.
- **`prepare(scope, version, schema)`**: rather than one Postgres expression index per `sq:indexed`
  property, create or update an OpenSearch index template/mapping keyed off the Schema's types and properties.
  Map each `sq:indexed` property to an appropriately-typed, indexed field (such as `keyword`
  for exact-match/facet-friendly strings, `date`, numeric types).
  Concatenate every `sq:searchable` property into a `text` field
  analyzed for full-text search (OpenSearch's analogue of `search_vector`).
  Idempotence here means checking the current mapping before attempting to add a field that OpenSearch rejects as a conflicting redefinition.
  Reindex existing documents when a property's mapping needs to change in an incompatible way.
  OpenSearch, unlike Postgres's `ALTER TABLE ADD COLUMN`, cannot always evolve a mapping in place.

Because `Query`/`QueryResult`/`Criterion`/`FacetBucket` never mention SQL, JSONB, or any
Postgres-specific concept, this OpenSearch adapter is a genuine drop-in.
Swapping `sequeless.query.adapter=postgres` for `sequeless.query.adapter=opensearch` (once such an adapter
module exists) changes nothing above the port boundary. This is the proof-of-concept the port's
shape was designed to satisfy, not an aspiration.

## Known limitations (phase 3 scope)

- **Multi-valued properties are out of scope for filter/sort/facet/index.** A property with
  cardinality `max > 1` (or unbounded) cannot be filtered, sorted, faceted, or indexed in this phase.
  The reference domain's only such property, `hasTask` (`Project` → `Task`, unbounded), is never
  filtered/sorted/faceted by any Phase 3 acceptance criterion, and `DefaultObjectQueryService`'s (`sequeless-app`)
  property resolution explicitly rejects a multi-valued property used in a filter/sort/facet
  position. This can be revisited in a later phase (for example, `CONTAINS`-style "any element matches"
  semantics over an array-valued extraction).
- **Startup index preparation covers the default tenant only.** `OntologyStartupValidator` calls
  index preparation for `TenantId.DEFAULT` alone (see "`prepare` and the index registry" above).
  Every REST controller uses that tenant today, so this matters only once a second tenant exists.
- **OpenAPI schema quality for the bracket-map filter parameter is inherently degraded.** The `filter[<property>][<op>]=<value>` parameters are bound
  as a single raw `MultiValueMap<String, String>` (`allParams` in `ObjectsController#browse`). The OpenAPI generator can only render that map
  as an untyped object.
  OpenAPI's parameter model has no native way to express a bracket-map parameter family like `filter[x][y]`.
  The parameter's `@Parameter(description = ...)` text documents the grammar instead.
  This is an accepted trade-off, not a bug.
  Modeling `filter[x][y]` faithfully in OpenAPI 3.x requires either a non-standard extension or an unreadably
  generic `additionalProperties` schema.
