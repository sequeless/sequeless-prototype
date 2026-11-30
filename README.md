# Sequeless

Sequeless is a platform for business objects. An Ontology defines the object types, their properties, relationships and rules. The platform keeps the state of the objects and serves Browse, Read, Edit, Add and Delete for every type. You do not write code for each type.

This repository is the Sequeless API, a Spring Boot application. It loads the Ontology, checks each object against its rules and stores objects in PostgreSQL. It serves them over REST under `/api`. Each outbound port uses one adapter, which you choose by configuration.

See [docs/architecture/](docs/architecture/) for the full design.

## Prerequisites

- JDK 25
- Maven 3.9+
- Docker: for the local infrastructure in `docker-compose.yml` (PostgreSQL 18, which the app uses by
  default, and a Temporal dev server, which only `sequeless.automation.adapter=temporal` uses), and
  for the Testcontainers tests

## Build

```
mvn -B verify
```

`mvn -B verify` alone builds an API-only jar. To serve the UI from the same jar, build the UI first:

```
npm run build:ui && mvn -B verify
```

The full UI gate (clean install, lint, tests, shell build) is `npm run ci:ui`; `npm run ci:combined` runs it before `mvn verify`.

### Build notes

- The root POM's parent is `org.sequeless:sequeless-build-parent` 0.1.2 (GitHub Packages). Its
  dependency analysis and JaCoCo read Java 25 class files; 0.1.1 needed two version overrides for that.
  The root is `sequeless-prototype`, formerly `sequeless-parent`.
- The prototype is not released or deployed (`maven.deploy.skip`).
- `sequeless-app` skips `dependency:analyze`. It depends on its adapters only so their auto-configuration
  runs, and no app code names them. Its boundaries are guarded by `ArchitectureTest`.
- The root pins `commons-io`, `guava` and `error_prone_annotations`. Jena, Temporal and gRPC disagree on
  these versions, so the pins move the host to 2.22.0, 33.6.0-jre and 2.50.0.

## End-to-end tests

The Playwright suite under `sequeless-ui/e2e` is opt-in and never runs in `verify` or CI. Its browsers must be
pre-installed out of band; the config never downloads them. Set these to point it at a running stack:

- `E2E_BASE_URL` (default `http://localhost:4200`; use `http://localhost:8080` for the fat jar)
- `E2E_OBJECT_TYPE` (default `Project`), `E2E_SIGNAL_TYPE` (default `Project`), `E2E_SIGNAL_NAME` (default `reopen`)

Run with `npm run e2e` from the repo root.

## Run

```
mvn -pl sequeless-app spring-boot:run
```

```
$ curl localhost:8080/api/whoami
{"tenant":"default","principal":"anonymous","displayName":"anonymous","roles":[],"decision":{"allowed":true,"reason":"permit-all adapter: all requests are allowed"}}

$ curl localhost:8080/actuator/health
{"groups":["liveness","readiness"],"status":"UP"}
```

No inbound identity provider is wired up yet, so every request is reported against the default
tenant and an anonymous principal — that's expected, not a bug.

### Develop the UI

The API module has no sibling modules in this repository, and its Sequeless dependencies are released
artifacts that Maven resolves, so the first run needs no prior install. To install the module into your
local Maven repository anyway:

```
mvn -B -DskipTests install
```

Maven reads the parent, `sequeless-build-parent`, from GitHub Packages. That needs a `read:packages` token
even though the package is public. Add a `github` server entry to `~/.m2/settings.xml` once (skip this if
you already have one):

```xml
<settings>
  <servers>
    <server>
      <id>github</id>
      <username>YOUR_GITHUB_USER</username>
      <password>YOUR_READ_PACKAGES_TOKEN</password>
    </server>
  </servers>
</settings>
```

Without that entry, Maven cannot download the parent.

Then run the API and the Angular dev server in two terminals. The dev server proxies `/api`, `/actuator`
and `/v3/api-docs` to the API on port 8080 (`sequeless-ui/proxy.conf.json`). The API needs PostgreSQL
on `localhost:5432` (`docker compose up -d`):

```
npm start           # Angular dev server on http://localhost:4200
npm run start:api   # the API on http://localhost:8080
```

## Swapping an adapter by property

Each outbound port is bound to an adapter at startup by a `sequeless.<port>.adapter` property. These
are the properties this application wires and the adapters each accepts:

| Property | Adapters | Notes |
|---|---|---|
| `sequeless.authz.adapter` | `permit-all` | checked at startup |
| `sequeless.ontology.adapter` | `jena` | checked at startup |
| `sequeless.validation.adapter` | `shacl` | checked at startup; requires the `jena` ontology adapter |
| `sequeless.persistence.adapter` | `postgres` | checked at startup |
| `sequeless.query.adapter` | `postgres` | defaults to `postgres` when unset; only with `sequeless.persistence.adapter=postgres` |
| `sequeless.outbox.adapter` | `postgres` | defaults to `postgres` when unset; only with `sequeless.persistence.adapter=postgres` |
| `sequeless.expression.adapter` | `jexl` | set in `application.yaml` |
| `sequeless.automation.adapter` | `inprocess`, `temporal` | optional; unset wires no automation adapter |

The port registry checks the four properties marked "checked at startup" when the context starts: each
must be set, must name a known adapter compatible with the SPI, and must match exactly one bean. The
examples below use `sequeless.authz.adapter`.

The property can be set the same way as any Spring Boot property — pick one:

**`application.yaml`** (this is what ships in `sequeless-app/src/main/resources/application.yaml`
today):

```yaml
sequeless:
  authz:
    adapter: permit-all
```

**Command line:**

```
mvn -pl sequeless-app spring-boot:run -Dspring-boot.run.arguments=--sequeless.authz.adapter=permit-all
```

**Environment variable** (Spring's relaxed binding maps `SEQUELESS_AUTHZ_ADAPTER` to
`sequeless.authz.adapter`):

```
SEQUELESS_AUTHZ_ADAPTER=permit-all java -jar sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT-exec.jar
```

Naming an adapter that isn't on the classpath fails startup fast, with a Spring Boot failure
analysis report instead of a raw stack trace. Actual output from
`java -jar sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT-exec.jar --sequeless.authz.adapter=missing`:

```
***************************
APPLICATION FAILED TO START
***************************

Description:

Property 'sequeless.authz.adapter' is set to 'missing', which is not a known AuthorizationPort adapter. Available adapters: [permit-all]

Action:

Set 'sequeless.authz.adapter' to one of: permit-all
```

### Writing an adapter

1. Implement the port interface. The port is in a released artifact (for example `org.sequeless.store.spi`)
   or in `org.sequeless.spi.query` in `sequeless-app`; the [port catalogue](docs/architecture/01-overview.md#port-catalogue)
   names each one.
2. Ship a Spring `@AutoConfiguration` class, guarded by
   `@ConditionalOnProperty(name = "sequeless.<port>.adapter", havingValue = "<name>")`. Leave out
   `matchIfMissing` for a port the registry checks at startup: the port registry, not Spring,
   decides what happens when its property is absent or ambiguous. Add `matchIfMissing = true` only
   where the adapter is the default when the property is unset, as the Postgres query and
   outbox adapters do.
3. Register that class in
   `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.
4. Register an `AdapterDescriptorProvider` in
   `src/main/resources/META-INF/services/org.sequeless.spi.AdapterDescriptorProvider`, so the
   adapter is discoverable by `ServiceLoader` outside of Spring too.
5. Extend the matching abstract contract test in the released testkit, for example `AuthorizationContract`
   in `store-testkit` — an adapter is considered compliant once it passes the kit.

The permit-all adapter, `org.sequeless.adapter.authz.permitall` in `sequeless-app`, is a complete, minimal
example of all five steps.

## Module map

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

See [docs/architecture/01-overview.md](docs/architecture/01-overview.md) for the full port catalogue
and the boundary rules ArchUnit enforces.

## Local infrastructure

```
docker compose up -d
```

Starts PostgreSQL 18 (port 5432) and a Temporal dev server (gRPC on 7233, UI on 8233). The application
uses PostgreSQL by default: `application.yaml` sets `sequeless.persistence.adapter` to `postgres` and
points it at `localhost:5432`. It uses the Temporal server only when `sequeless.automation.adapter`
is set to `temporal`, which `application.yaml` does not do. `docker compose down -v` tears both down
along with their volumes.

## Documentation

- [Overview index](docs/overview/index.md): the reading map for the project overview.
- [Ontology](docs/overview/ontology.md): the business concepts and how they map to technical terms.
- [SPI contract](docs/overview/contracts/spi.md): the ports, their adapters and their test coverage.
- [REST API contract](docs/overview/contracts/rest-api.md): the endpoints, the ETag rules and the errors.
- [Repository landscape](docs/overview/repository-landscape.md): the repositories and how they depend on each other.
- [Direction](docs/overview/direction.md): the current state of the project and its open work.
