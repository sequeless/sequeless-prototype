# Architecture overview


## In plain language

The shape of the data is itself data. An OWL ontology, stored as Turtle and loaded into Apache Jena,
describes which business object types exist. The ontology describes the properties, relationships, cardinalities, SHACL
validation shapes, display hints, facets, indexing hints, state machines and derivation rules of those object types.
Concepts OWL lacks are expressed with a small custom annotation vocabulary (`sq:`) inside the same
ontology.

The domain core never sees Jena. It defines immutable **schema, behaviour and automation** records
and reads them through read ports. The Jena adapter parses the ontology, runs Jena's built-in OWL
reasoner over the type level, resolves imports and the `sq:` vocabulary, and returns those records.
Business object instances live in PostgreSQL in one generic JSONB table. Every type gets Browse (with facets), Read,
Edit, Add and Delete through a generic REST API. Any type can declare derived properties and a state
machine. Transitions are interpreted in the core, guarded by JEXL expressions behind an expression
port. Transition actions are recorded in a transactional outbox. And Temporal executes the transition actions durably.

Every external concern is a port in the SPI packages with one default adapter.
A configuration property selects that adapter, Spring Boot auto-configuration discovers it, and a shared
contract test kit verifies it. ArchUnit and Maven dependencies enforce the boundaries.

## The hexagon

```mermaid
flowchart LR
  subgraph inbound[Inbound adapters]
    REST[REST API<br/>sequeless-app]
  end
  subgraph core[Domain core]
    UC[Use cases:<br/>Browse Read Edit Add Delete<br/>Transition, Derive]
    SM[State machine interpreter]
    DV[Derivation planner]
  end
  subgraph spi[Ports + value types]
    P1[OntologyAdministration, SchemaSource,<br/>BehaviourSource, AutomationSource]
    P2[ValidationPort]
    P3[ObjectStorePort]
    P4[QueryPort]
    P5[ExpressionPort]
    P6[AutomationPort]
    P7[AuthorizationPort]
    P8[DerivationPlugin]
  end
  subgraph adapters[Default adapters]
    A1[Jena + OWL reasoner + SHACL]
    A3[PostgreSQL JSONB + Flyway]
    A5[Commons JEXL]
    A6[Temporal]
    A7[Permit-all]
  end
  REST --> UC
  UC --> SM
  UC --> DV
  core --> spi
  P1 -.-> A1
  P2 -.-> A1
  P3 -.-> A3
  P4 -.-> A3
  P5 -.-> A5
  P6 -.-> A6
  P7 -.-> A7
```

Dotted lines are runtime bindings chosen by `sequeless.<port>.adapter` properties. Solid lines are
compile-time dependencies.

## Maven module layout

| Module | Responsibility | Can depend on |
|---|---|---|
| `sequeless-prototype` | Root POM: parent `sequeless-build-parent` (from `sequeless-build`), versions, convergence pins, module list, japicmp config | none |
| `sequeless-app` | Spring Boot application: REST inbound adapter, wiring, Actuator, OpenAPI, the host-side adapters and SPI types (`org.sequeless.adapter.*`, `org.sequeless.store.postgres`, `org.sequeless.spi`), ArchUnit tests, end-to-end tests with Testcontainers | the released kernel, ontology, store, query, expression and automation artifacts (see its `pom.xml`) |

The released artifacts are versioned and published from their own repositories; this repository consumes them.

Rules enforced by ArchUnit in `sequeless-app` and by Maven scopes:

- The SPI packages (`org.sequeless.spi`, `org.sequeless.store.spi` and `org.sequeless.store.api`) import only `java.*`, the kernel (`org.sequeless.kernel`), and the released ontology packages (`org.sequeless.ontology.api`, `.spi`, `.schema`, `.behaviour` and `.automation`).
- `org.sequeless.store.core` imports only `java.*`, the SPI packages, the kernel, the released ontology packages, the expression and filter `api` packages, `jackson-databind` and `slf4j-api`.
- No adapter imports another adapter or `org.sequeless.store.core`.
- Only `sequeless-app` can reference Spring MVC. And within `sequeless-app`, only the REST and config packages, plus a few named admin, query and automation classes, can reach the core use cases.
- Lombok is banned from the SPI packages and `org.sequeless.store.core`.

Inbound use-case interfaces live in the `…core.api` packages (for example `org.sequeless.store.core.api` in `sequeless-store`), not in the SPI. The SPI is
for adapter writers; inbound adapters are rarer and can depend on core.

## Port catalogue

| Port | Purpose | Default adapter | Plausible alternatives | Property |
|---|---|---|---|---|
| `OntologyAdministration`, `SchemaSource`, `BehaviourSource`, `AutomationSource` | Parse, reason, resolve and activate the ontology; import/export Turtle; read the Schema, Behaviour and Automation halves of the active version. One adapter bean implements all four | `jena` | `rdf4j`, external DL reasoner, static YAML for tests | `sequeless.ontology.adapter=jena` |
| `ValidationPort` | Validate a business object against shapes | `shacl` (Jena adapter in `sequeless-app`) | `noop`, JSON Schema | `sequeless.validation.adapter=shacl` |
| `ObjectStorePort` | Atomic commit of object mutations plus outbox rows; read by id; ontology document storage | `postgres` | `inmemory`, MongoDB, Neo4j | `sequeless.persistence.adapter=postgres` |
| `ReadPort`, `BrowsePort`, `IndexPreparationPort`, `QueryPort` | Read one object by id; filtered, sorted, paged browse with facet counts and text search. Prepare query indexes after an ontology activation; aggregations for rollups | `postgres` | OpenSearch, SPARQL endpoint | `sequeless.query.adapter=postgres` |
| `ExpressionPort` | Evaluate guard expressions against an object context | `jexl` | SpEL, GraalJS | `sequeless.expression.adapter=jexl` |
| `AutomationPort` | Durably execute transition actions and timers, and handle change triggers, from outbox rows ingested as Store events (object-lifecycle and `TransitionFired`). External signals are applied in the request, not through this port | `temporal` | `inprocess` | `sequeless.automation.adapter=temporal` |
| `AuthorizationPort` | Decide whether a principal can do an operation on a type, object or field | `permit-all` | Spring Security + OIDC | `sequeless.authz.adapter=permit-all` |
| `DerivationPlugin` | Named code derivation used when a rule declares `sq:Plugin` | none (registry) | any | discovered by ServiceLoader, named in ontology |
| `ClockPort`, `IdGenerator` (neither type exists on origin/main) | Deterministic time and ids for tests | core defaults | none | none |

Illustrative signatures (final shape is decided in the phase that introduces the port):

```java
public interface SchemaSource {
    Schema schema(TenantId tenant);                          // reasoned, imports resolved
}

public interface BehaviourSource {
    Behaviour behaviour(TenantId tenant);                    // state machines and derivations
}

public interface AutomationSource {
    Automation automation(TenantId tenant);                  // transition actions
}

public interface OntologyAdministration {
    OntologyReport reload(Scope scope);                      // rebuilds from the source
    OntologyDocument export(Scope scope, OntologyFormat format);
    ImportReport importDocument(Scope scope, OntologyDocument document, ImportMode mode);
}

public interface ObjectStorePort {
    CommitResult commit(Scope scope, ChangeSet changes);     // mutations + outbox rows, atomic
    Optional<BusinessObject> find(Scope scope, TypeRef type, ObjectId id);
}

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

public interface AutomationPort {
    void ingest(Scope scope, StoreEvent event);              // idempotent by event id
}
```

## SPI approach

**Discovery.** Each adapter module ships a Spring Boot auto-configuration registered in
`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, guarded by
`@ConditionalOnProperty(name = "sequeless.<port>.adapter", havingValue = "<name>")`. This is the
recommended mechanism: it gives conditional wiring, property binding and startup failure analysis
for free. Each adapter also registers an `AdapterDescriptor` (name, port, SPI version range) through
`META-INF/services`. So the app can list available adapters and a non-Spring harness can find them.
Startup fails with a clear message if a property names an adapter that is not on the classpath.

**Registration.** Exactly one bean per port must exist. `sequeless-app` contains a
`PortRegistry` check that fails fast on zero or multiple candidates.

**Versioning.** The SPI types in `sequeless-app` (`org.sequeless.spi`) expose a `SpiVersion` constant,
and descriptors declare a compatible range. The released artifacts version independently of the app.
japicmp is configured in the root POM, but no module declares it at present.

**Compliance.** The released testkits (for example `store-testkit` in `sequeless-store`) publish one abstract contract test
class per port (for example `ObjectStoreContract` and `AuthorizationContract`). An
adapter test extends the class and supplies a factory. Contracts cover the reference domain,
optimistic locking, atomicity of commit with outbox rows, facet counts, and idempotent dispatch.
An adapter is compliant when it passes the kit.

## Runtime and operations defaults

Java 25, Spring Boot 4.1.x, Maven multi-module, PostgreSQL 18, Temporal server through Docker Compose.
Flyway, Testcontainers, Micrometer and OpenTelemetry through Actuator, springdoc OpenAPI in the app.
