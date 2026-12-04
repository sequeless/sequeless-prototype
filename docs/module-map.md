# Module map

The root reactor has one module, `sequeless-app`. It is a Spring Boot application. The `sequeless-bom` import in the root `pom.xml` sets the versions of the released artifacts below.

`sequeless-app` depends on these released artifacts of the `org.sequeless` group, grouped by artifact prefix:

| Prefix | Artifacts |
|---|---|
| `kernel-*` | `kernel-identity`, `kernel-values` |
| `ontology-*` | `ontology-core`, `ontology-jena-adapter`, `ontology-testfixtures` (test scope) |
| `store-*` | `store-core`, `store-postgres-jsonb-adapter`, `store-testkit` (test scope) |
| `query-*` | `query-core`, `query-field`, `query-schema-adapter`, `query-postgres-jsonb-adapter`, `query-spring-boot-autoconfig`, `query-testkit` (test scope) |
| `automation-*` | `automation-api`, `automation-core`, `automation-contract`, `automation-inprocess-adapter`, `automation-temporal-adapter`, `automation-spring-boot-autoconfig` |
| `expression-*` | `expression-api`, `expression-spring-boot-autoconfig` |
| Other | `schema-contract`, `behaviour-contract` |

See [architecture/01-overview.md](architecture/01-overview.md) for the full port catalogue
and the boundary rules ArchUnit enforces.
