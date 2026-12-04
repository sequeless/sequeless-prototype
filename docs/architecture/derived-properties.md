# Derived properties

Status: class and module references checked against the code at ab89665 (sequeless-prototype), c1e8c23 (sequeless-store), 5354979 (sequeless-ontology) and d714430 (sequeless-query). Behaviour not re-checked.

## In plain language

DR-08 says a type can declare properties that are *computed* rather than *stored*. A computed
property is either a declarative roll-up over a related type (`sq:Rollup`), or a named plug-in implemented in code (`sq:Plugin`).
Every property a caller saw before DR-08 was a stored property. `ValueCoercer` coerced it in,
`PostgresObjectStore` wrote it to `sq_object.props`, and reads handed it straight back. A derived
property never goes through that path in either direction: it is computed fresh on every `GET
/api/objects/{type}/{id}` and every page of `GET /api/objects/{type}`. And a write naming it is rejected
before it ever reaches the store.

DR-08 adds these vocabulary terms: `sq:derivedBy`, `sq:Rollup`, `sq:Plugin`, `sq:Criterion`,
`sq:function`, `sq:over`, `sq:via`, `sq:of`, `sq:filter`, `sq:property`, `sq:operator`, `sq:value`,
and `sq:pluginName`. They also include the five function individuals (`sq:count sq:sum sq:min sq:max sq:avg`) and
the eleven operator individuals mirroring `org.sequeless.store.spi.Operator`. The
`docs/architecture/sq-vocabulary.md` table "Terms in use (phase 4)" lists them. This document describes the
shapes and code paths built on top of them, following the same plain-language-then-shapes structure
as `docs/architecture/query-port.md`.

Outcome: reading or browsing a `Project` returns `openTaskCount` and `totalEstimatedHours` computed
from its `Task`s, with nothing stored in `props`. A sample plug-in computes `Person.workload`.
Writing a derived property returns a 400 naming it. An unknown plug-in name fails at ontology activation,
including application startup.

Out of scope: filtering or sorting on non-materialised derived values, state
machines, events. Materialised derived values are shipped in phase 6 (DR-08) for `RollupRule` only
(`sq:materialised true`); a `sq:Plugin` cannot be materialised. See "Known limitations" below and
`automation.md` §11.

## SPI shapes

`org.sequeless.ontology.behaviour.api` (`AggregateFunction` is in `org.sequeless.ontology.schema.api`):

```java
public sealed interface DerivationRule permits RollupRule, PluginRule {

    boolean materialised();        // sq:materialised, implemented by each record below
}

public record RollupRule(
    String sourceTypeIri,          // sq:over
    String viaIri,                 // sq:via — relationship on the source pointing back
    AggregateFunction function,    // sq:function
    Optional<String> ofPropertyIri,// sq:of
    List<Criterion> criteria,      // sq:filter, already resolved to SPI criteria
    boolean materialised)          // sq:materialised, declared last (phase 6)
    implements DerivationRule {}

public record PluginRule(String pluginName, boolean materialised) implements DerivationRule {}

public enum AggregateFunction { COUNT, SUM, MIN, MAX, AVG }
```

`Behaviour.derivation(propertyIri)` returns `Optional<DerivationRule>`. `SnapshotMapper` forces
`readOnly = true` on a property that carries a derivation, regardless of any `sq:readOnly`
assertion. So `ValueCoercer`'s existing read-only rejection path covers writes (see "Write
rejection" below for the more specific message a derived property gets).

`org.sequeless.store.spi` (`sequeless-store`) gains an aggregation capability on `QueryPort`:

```java
public record AggregateRequest(
    Set<String> sourceTypes,       // the rule's sq:over plus its concrete subtypes
    String viaIri,
    Set<ObjectId> targetIds,
    AggregateFunction function,
    Optional<String> ofPropertyIri,
    List<Criterion> criteria) {}

public record AggregateResult(Map<ObjectId, Value> values) {}

// QueryPort gains:
AggregateResult aggregate(Scope scope, Schema schema, AggregateRequest request);
```

`AggregateRequest` carries `Set<String> sourceTypes` rather than a single `sourceType`. Subtype
expansion is core's job (`TypeHierarchy.concreteTypeAndSubtypes`, the same helper `browse` already
uses), so the port never does hierarchy reasoning. `Criterion` is the same record `QueryPort.query`
already uses. A rule's `sq:filter` criteria are resolved to SPI `Criterion`s once, at ontology
mapping time, coerced against the criterion property's own declared range.

Density contract (`QueryPort.aggregate`'s interface-level javadoc, honoured by both
`PostgresQueryStore` and every `FakeQueryPort` test double): `COUNT` is dense and zero-filled for
every requested target id. `SUM`/`MIN`/`MAX`/`AVG` are simply absent from the result map for a
target with no matching source rows, so "no tasks" stays distinguishable from "tasks totalling
zero."

`org.sequeless.store.spi` holds the plug-in SPI (spec 18):

```java
public interface DerivationPlugin {
    String name();
    Map<ObjectId, Value> derive(DerivationContext context, List<BusinessObject> objects);
}
public record DerivationContext(Scope scope, Schema schema, QueryPort queryPort) {}
```

`DerivationPlugin` is the direct `ServiceLoader` service type: no wrapper interface. `ServiceLoader` discovers a plug-in through
`META-INF/services/org.sequeless.store.spi.DerivationPlugin`, and `sq:pluginName` dispatches to the plug-in.
`DerivationContext` gives a plug-in `QueryPort` access. That is precisely what lets it
follow the same "one request per rule per page" discipline a declarative `sq:Rollup` gets for free. See `WorkloadDerivationPlugin` below.

## Vocabulary shape (reference ontology)

```turtle
ex:openTaskCount
    a owl:DatatypeProperty ;
    rdfs:domain ex:Project ;
    rdfs:range xsd:integer ;
    sq:derivedBy [
        a sq:Rollup ;
        sq:function sq:count ;
        sq:over ex:Task ;
        sq:via ex:belongsToProject ;
        sq:filter ( [ a sq:Criterion ;
                      sq:property ex:status ;
                      sq:operator sq:ne ;
                      sq:value "done" ] ) ] .

ex:totalEstimatedHours
    a owl:DatatypeProperty ;
    rdfs:domain ex:Project ;
    rdfs:range xsd:decimal ;
    sq:derivedBy [
        a sq:Rollup ;
        sq:function sq:sum ;
        sq:over ex:Task ;
        sq:via ex:belongsToProject ;
        sq:of ex:estimatedHours ] .
```

Both carry an `owl:maxCardinality 1` restriction on `ex:Project` so they render as scalars, the same
way `ex:status` does on `ex:WorkItem`. In DR-08, `ex:estimatedHours` gained `owl:maxCardinality 1` on
`ex:Task` specifically so the Postgres `sum()` below can extract it directly as a bare
tagged JSONB value (`{"decimal": n}`). That avoids unnesting a JSON list.

The plug-in form ships only in the `reference-plugin.ttl` fixture of sequeless-ontology's
`ontology-testfixtures`. The production `sequeless-app/.../ontology/reference.ttl` deliberately
carries no `sq:Plugin`, since the sample plug-in (`WorkloadDerivationPlugin`) lives in
`store-testkit` in `sequeless-store`, a test-scope dependency. If the production ontology references the plug-in form,
`spring-boot:run` fails at startup by design:

```turtle
ex:workload
    a owl:DatatypeProperty ;
    rdfs:domain ex:Person ;
    rdfs:range xsd:decimal ;
    sq:derivedBy [ a sq:Plugin ; sq:pluginName "workload" ] .
```

Each rule-shape error below produces an ERROR `OntologyIssue` on the derived property's own IRI:

- unknown function
- missing `sq:over`/`sq:via`
- `sq:of` missing for `sum`/`min`/`max`/`avg`, or present for `count`
- `sq:via` not a relationship on the source type
- a malformed `sq:filter` criterion
- a `sq:lt`, `sq:lte`, `sq:gt` or `sq:gte` criterion whose `sq:property` is not a number (integer, long, decimal, double) data property
- an unresolvable `sq:pluginName`
- both `sq:Rollup` and `sq:Plugin` on the same node

Activation merges each one into `MappingResult.issues`, exactly like every other activation error: unknown imports, reserved terms, and so on. DR-08 renamed `warnings` to `MappingResult.issues`, and the field can now carry `ERROR` severity. An unresolved `sq:pluginName` fails with exactly:

```text
sq:pluginName 'NAME' has no registered DerivationPlugin on the classpath.
```

This check runs in `JenaOntologyPort.buildStateFrom` (`sequeless-ontology`, module `ontology-jena-adapter`).
`JenaOntologyPort.buildStateFrom` makes a fresh `ServiceLoader` lookup on every call, with no caching on the port.
So the check fires on all three activation paths with no new wiring: startup (`OntologyStartupValidator`'s eager `ApplicationRunner` call), `reload()`, and
`importDocument`. `sq:derivedBy` no longer asserts `rdfs:range sq:Rollup`. That assertion was a leftover: under the app's `reasoner: owl` setting, the assertion entailed `rdf:type sq:Rollup` onto *every* derivation node (including `sq:Plugin` nodes), tripping the mutual-exclusion check. Because of that, a plug-in
form activates cleanly under the real reasoner configuration, not only under `reasoner: none`.

## Planner batching strategy

`org.sequeless.store.core.derivation.DerivationPlanner(QueryPort, DerivationPluginRegistry)` (`sequeless-store`):

```java
List<BusinessObject> apply(Scope, Schema, Behaviour, TypeDefinition requestType, List<BusinessObject> objects)
```

`read` calls this with a singleton list, so it shares exactly the same code path and the same bound
as `browse`. The steps:

1. Collect every derived property declared on the resolved type of each object in the page. A
   browse page can mix concrete subtypes. So the planner walks each object's own type, which already includes every
   inherited property, rather than a single shared type.
2. **Group by rule, not by property or object**. `RollupRule`/`PluginRule` are records, so two
   properties (possibly on different types) carrying an identical rule collapse into one
   `AggregateRequest` (or one plug-in call). The planner then sends the result again to every property IRI
   that shares the rule. `targetIds` is every object whose type declares that property. So a page
   of 50 `Project`s issues exactly two aggregates (one `count`, one `sum`), never 50 or 100. A core
   unit test pins this bound directly against a counting `QueryPort` double.
3. The planner groups `PluginRule`s by plug-in name and calls each plug-in once per page with all of
   its target objects, through `DerivationPluginRegistry.fromServiceLoader()`. `DerivationPluginRegistry.fromServiceLoader()`
   is an eager, built-once `ServiceLoader` factory. `.get(name)` throws `IllegalStateException` for an unregistered name.
   That error cannot occur in practice, since the activation-time check already rejects an
   ontology naming an unregistered plug-in before any object is ever read.
4. Merge into a copy of each object's property map. The planner drops any stored value ever found under a derived
   property's IRI first. The drop is defensive: nothing ever writes one, but it makes the guarantee unconditional rather than incidental.
   `COUNT` defaults to `0` for every target. The planner simply omits other functions when the aggregate returned no value for that target.

The planner groups derived properties by rule, so each rule makes one call per page.

```mermaid
flowchart TD
    A["Collect derived properties of each object in the page"] --> B["Group by rule, not by property or object"]
    B --> C["RollupRule: one aggregate call per page"]
    B --> D["PluginRule: one plug-in call per page"]
    C --> E["Send the result to every property that shares the rule"]
    D --> E
```

`DefaultBusinessObjectService` (`sequeless-store`) gained a 7-arg constructor that takes the planner directly. The existing
6-arg constructor delegates to it with a `ServiceLoader`-backed planner. So `CoreConfiguration` and
every pre-existing caller stay unchanged.

`WorkloadDerivationPlugin` (`sequeless-store`, module `store-testkit`, `org.sequeless.testkit.derivation`) demonstrates the pattern a real plug-in must follow.
The plug-in does not load every `Task` assigned to any target `Person` into memory and sum them in Java.
Instead, the plug-in issues one `QueryPort.aggregate` call (`SUM` of `estimatedHours` over `Task` through `assignedTo`) for the whole batch of target ids at once.
Querying once per object, or pulling an unbounded working set into memory, defeats the entire point of routing plug-ins through `DerivationContext.queryPort()`. That routing exists instead of ad hoc storage access.
Plug-ins must self-bound their own `QueryPort` usage the same way the planner self-bounds its own aggregate calls. Nothing enforces this for a plug-in author.

## PostgreSQL aggregate SQL shape

One `GROUP BY` per `AggregateRequest`. The aggregate SQL reuses `PostgresQueryStore`'s existing
`castExpression(...)`/`criterionSql(...)` helpers, the same ones `query()` already uses to resolve
property IRIs into JSONB extraction expressions. The aggregate SQL also uses `PostgresQueryStore`'s
existing `indexProperties(schema, sourceTypes)` helper to resolve `PropertyDefinition`s for `ofPropertyIri` and every criterion
property. No new snapshot-walking method was needed:

```sql
SELECT (props -> :via ->> 'ref')::uuid AS target_id, count(*)        -- or sum/min/max/avg of the
FROM sq_object                                                       -- :of cast expression
WHERE tenant_id = :tenantId
  AND type_iri IN (:sourceTypes)
  AND deleted_at IS NULL
  AND (props -> :via ->> 'ref')::uuid IN (:targetIds)
  AND <criteria>
GROUP BY 1
```

`COUNT` returns `IntegerValue`; `SUM`/`MIN`/`MAX`/`AVG` return a `Value` matching the `sq:of`
property's own datatype. The `WHERE` clause filters only on the *source* row's own `tenant_id`.
The clause never joins to or inspects the target's tenant. Even though a source row can (in principle) point at a target in another tenant, there is no cross-tenant leak path through the `via` reference.
No new migration was needed: `sq_object_props_gin_idx` and the per-property indexes `ensureIndexes` already creates cover this access pattern.
Those indexes cover `query()`'s own `WHERE`/`ORDER BY` clauses in the same way.

Postgres's planner chooses between `GroupAggregate` and `HashAggregate` as a cost decision depending
on data volume. The contract test's `EXPLAIN`-based bounded-query proof accepts either, rather than
pinning one. `AVG(numeric)` returns a `NUMERIC` with expanded scale beyond either input's own scale.
Any test comparing an `AVG` result compares numerically (`compareTo`/`isEqualByComparingTo`), never
by `DecimalValue` object equality.

## REST surface

`GET /api/types/{name}`. `TypeResponseMapper` appends a `derivation` field as the last entry on each
attribute/relationship property. The value is `null` for an ordinary property, or a `{"kind": ..., "summary": ...}` object for a derived one:

```json
{
  "name": "openTaskCount",
  "iri": "https://sequeless.dev/ns/ref#openTaskCount",
  "readOnly": true,
  "derivation": { "kind": "rollup", "summary": "count(Task via belongsToProject where status ne 'done')" }
}
```

Exact summary strings, verified against the real reference ontology:

- `Project.openTaskCount` → `count(Task via belongsToProject where status ne 'done')`
- `Project.totalEstimatedHours` → `sum(Task via belongsToProject of estimatedHours)`
- a plug-in-backed property → `plugin(<pluginName>)`, such as `plugin(workload)`

The criterion operator token inside a rollup summary uses the same mapping REST filters use
(`TypeResponseMapper.OPERATOR_TOKENS`, confirmed identical to
`DefaultObjectQueryService.parseOperatorToken` in `sequeless-app`): `eq ne in lt lte gt gte contains startswith isnull notnull`. `readOnly` required no mapper change beyond the existing pass-through. The reason is that a
derived property's `PropertyDefinition.readOnly()` was already forced `true` at the snapshot level.

`GET /api/objects/{type}/{id}` and `GET /api/objects/{type}` (browse). The object payload shape does not change.
Merged derived values flow through `ObjectPropertyMapper` like any other property, keyed by short name. So a client cannot tell from the object payload alone whether a value is stored or computed.
Nothing is ever present in `props` for a derived property's IRI. Browsing or reading the same
`Project` twice recomputes both roll-ups from the current state of its `Task`s each time.

`POST`/`PUT /api/objects/{type}`. Naming a derived property in the request body is rejected with a 400
`ProblemDetail`, `source: "structural"`. The error uses the same `ValidationException.Source` a plain
`readOnly=true` violation carries, since `ValueCoercer.coerce` is what raises this, not `StructuralValidator`. A violation names the property:

```json
{
  "source": "structural",
  "violations": [
    {
      "property": "openTaskCount",
      "propertyIri": "https://sequeless.dev/ns/ref#openTaskCount",
      "message": "Property 'openTaskCount' is a derived property and cannot be set directly"
    }
  ]
}
```

This is a more specific message than a plain read-only property gets (`"...is read-only"`).
`ValueCoercer.coerce` checks `behaviour.derivation(property.iri()).isPresent()` to choose between the two wordings.
`StructuralValidator` carries its own defensive canary (`assertNoDerivedPropertyPresent`). The canary guards against a derived IRI ever reaching the store, even if `ValueCoercer` were bypassed some other way.
The canary is confirmed dead code on every tested path today, since `ValueCoercer`'s all-or-nothing
coercion always short-circuits first.

## Known limitations

- **Materialised rollups exist (DR-08), but only for `RollupRule`**. A rollup marked
  `sq:materialised true` is kept correct in `sq_object.props` from domain events (see
  `automation.md` §11 for the full recompute design). But `sq:materialised true` on a `sq:Plugin`
  node is a mapping *error*. A `PluginRule` has no `sourceTypeIri`/`viaIri` a recomputer can use
  to resolve which objects a given change affects. So there is no generic way to recompute
  a plug-in-backed property. A materialised derivation rule is therefore always a `RollupRule`.
- **Materialisation never changes what a read returns.** `GET`/browse still always return the
  freshly recomputed aggregate, by design, exactly as before Phase 6. A materialised value's stored
  copy exists purely so `QueryPort` can filter and sort on it, never as a cache a read path
  consults. A page of many objects sharing a roll-up still costs one aggregate query per rule per
  request when read, same as an unmaterialised one.
- **Recompute is commit-only-if-changed, with retry on staleness**. Re-reading and re-aggregating from scratch on every relevant domain event keeps a materialised value correct. The commit happens only when the freshly computed value differs from the stored value. The commit-only-if-changed rule is both a correctness guarantee under concurrency and the mechanism that terminates the recompute-triggers-another-recompute loop. On a `StaleObjectException`, the whole read-recompute-commit cycle is retried (default 8 attempts, ~20ms base delay, both configurable: `sequeless.automation.recompute.retry.*`). See `automation.md` §11 for the full design. The relay runs the recompute synchronously, before it dispatches the row to the automation port. Each store commit it makes runs in its own `REQUIRES_NEW` transaction when the `sequelessPersistenceDataSource` bean exists. The in-process concurrency modes (`retry-only`, `serialize`, `coalesce`) are gone. The Temporal adapter has no mode either: its one recompute per change event is a stated scope reduction.
- **Filtering, sorting, or faceting on a *non*-materialised derived property is now a `400`, not a
  silent no-match**. `Query`/`Criterion`/`Sort`/`facetProperties` still address only stored
  properties. Naming an unmaterialised derived property on either side of a
  `filter[...]`, `sort=`, or `facets=` request parameter is rejected outright with a `400`. The earlier behaviour silently matched nothing. Marking the property
  `sq:materialised true` (§ "Materialised rollups exist" above) is what makes it queryable. There is
  no other way to opt a derived property into filter/sort/facet support.
- **Known defect, out of scope: `ex:totalEstimatedHours` throws when a Task has no `estimatedHours`**.
  `ex:totalEstimatedHours` is a non-materialised `sq:sum` Rollup. When a `Project`'s Tasks include one with no `estimatedHours` value, Postgres's `SUM()` over an all-`NULL` group returns SQL `NULL`.
  And `DecimalValue`'s constructor rejects `null`, so `GET /api/objects/Project/{id}` throws a `NullPointerException`. The defect predates materialisation. The end-to-end and load tests for materialisation found the defect (not fixed).
  So they had to deliberately set `estimatedHours` on every Task they created, to avoid tripping the defect. A real fix would either have `SUM` coalesce `NULL` to `0`, or have the aggregate omit the key entirely from the response rather than crash.
  The fix is follow-up work, and materialisation does not address it.
- **Plug-ins must self-bound their own `QueryPort` usage**. Nothing in `DerivationPlanner` or
  `DerivationContext` prevents a plug-in from issuing one query per object. Nothing prevents a plug-in from loading an unbounded working set into memory instead of pushing the aggregation down to `QueryPort`. The planner enforces the "one call per rule per page" bound for itself. A plug-in author must also follow that discipline by hand. `WorkloadDerivationPlugin` explicitly demonstrates the correct pattern, not the simplest one.
- **A derived property's own datatype/cardinality restrictions are declarative only**. Nothing
  checks at activation time that a roll-up's computed value will actually satisfy the property's
  own `rdfs:range`/cardinality restriction. One example is a `SUM` over a property whose range does not match
  the derived property's declared range. If a mismatch occurs, it surfaces only as a mapping oddity in the
  wire response, not an activation error.
