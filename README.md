# sequeless-prototype

This repository is the Sequeless API, a Spring Boot application that serves business objects over REST under `/api`. Sequeless is a platform for business objects, and its Ontology defines the object types, properties, relationships and rules. The platform keeps the state of the objects and serves Browse, Read, Edit, Add and Delete for every type through one generic REST API.

## Use it

Start the API:

```bash
mvn -pl sequeless-app spring-boot:run
```

Check the identity and the health endpoints:

```console
$ curl localhost:8080/api/whoami
{"tenant":"default","principal":"anonymous","displayName":"anonymous","roles":[],"decision":{"allowed":true,"reason":"permit-all adapter: all requests are allowed"}}

$ curl localhost:8080/actuator/health
```

Actuator exposes only the `health` endpoint.

No inbound identity provider is wired up yet, so every request is reported against the default
tenant and an anonymous principal. This is the single-tenant, unauthenticated assumption.

### Local infrastructure

```bash
docker compose up -d
```

Starts PostgreSQL 18 (port 5432) and a Temporal dev server (gRPC on 7233, UI on 8233). The application
uses PostgreSQL by default: `application.yaml` sets `sequeless.persistence.adapter` to `postgres` and
points it at `localhost:5432`. It uses the Temporal server only when `sequeless.automation.adapter`
is set to `temporal`, which `application.yaml` does not do. `docker compose down -v` tears both down
along with their volumes.

### Develop the UI and the API

The API module has no sibling modules in this repository, and its Sequeless dependencies are released
artifacts that Maven resolves. So the first run needs no prior install. To install the module into your
local Maven repository anyway:

```bash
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

Maven uses this entry to download the parent.

Then run the API and the Angular dev server in two terminals. The dev server proxies `/api`, `/actuator`,
`/v3/api-docs` and `/swagger-ui` to the API on port 8080 (`sequeless-ui/proxy.conf.json`). The API needs PostgreSQL
on `localhost:5432` (`docker compose up -d`):

```bash
npm start           # Angular dev server on http://localhost:4200
npm run start:api   # the API on http://localhost:8080
```

## How it works

The API loads the Ontology, checks each object against its SHACL shapes, and stores objects in PostgreSQL. Each outbound port uses one adapter, which you choose by configuration.

## Swapping an adapter by property

Each outbound port has a `sequeless.<port>.adapter` property that sets its adapter at startup. The
[configuration page](docs/configuration.md) lists the properties, the adapters each accepts, the ways to
set a property, and the startup failure for an unknown adapter.

## Writing an adapter

An adapter needs five steps to plug into the application. The [writing an adapter page](docs/writing-an-adapter.md)
lists them. The permit-all adapter is a complete example.

## Module map

The root reactor has one module, `sequeless-app`. The [module map](docs/module-map.md) lists the released
artifacts it depends on, grouped by artifact prefix.

## Status

- The prototype is not released or deployed. The root POM sets `maven.deploy.skip`.
- The root POM is version `0.1.0-SNAPSHOT`. It pins the parent `org.sequeless:sequeless-build-parent` 0.1.2, which comes from GitHub Packages.

## Build and test

Prerequisites:

- JDK 25
- Maven 3.9+
- Docker: for the local infrastructure in `docker-compose.yml` (PostgreSQL 18, which the app uses by
  default, and a Temporal dev server, which only `sequeless.automation.adapter=temporal` uses).
- Docker: for the Testcontainers tests

```bash
mvn -B verify
```

`mvn -B verify` alone builds the API without the UI, and non-API paths return a plain 404. To serve the UI from the same jar, build the UI first:

```bash
npm run build:ui && mvn -B verify
```

The full UI gate (clean install, lint, tests, shell build) is `npm run ci:ui`; `npm run ci:combined` runs it before `mvn verify`.

### Build notes

The [build notes](docs/build-notes.md) cover the parent POM, the dependency analysis and the version pins that the build relies on.

### End-to-end tests

The Playwright suite under `sequeless-ui/e2e` is opt-in and never runs in `verify` or CI. Its browsers must be
pre-installed out of band; the config never downloads them. Set these to point it at a running stack:

- `E2E_BASE_URL` (default `http://localhost:4200`; use `http://localhost:8080` for the fat jar)
- `E2E_OBJECT_TYPE` (default `Project`), `E2E_SIGNAL_TYPE` (default `Project`), `E2E_SIGNAL_NAME` (default `reopen`)

Run with `npm run e2e` from the repo root.

## Documentation

- [Architecture](docs/architecture/index.md): the full design.
- [Overview index](docs/overview/index.md): the reading map for the project overview.
- [Ontology](docs/overview/ontology.md): the business concepts and how they map to technical terms.
- [SPI contract](docs/overview/contracts/spi.md): the ports, their adapters and their test coverage.
- [REST API contract](docs/overview/contracts/rest-api.md): the endpoints, the ETag rules and the errors.
- [Repository landscape](docs/overview/repository-landscape.md): the repositories and how they depend on each other.
- [Direction](docs/overview/direction.md): the current state of the project and its open work.
- [Configuration](docs/configuration.md): the adapter properties, how to set them and the startup failure for an unknown adapter.
- [Writing an adapter](docs/writing-an-adapter.md): the five steps to add an adapter.
- [Module map](docs/module-map.md): the module and the released artifacts it depends on.
- [Build notes](docs/build-notes.md): the parent POM, the dependency analysis and the version pins.

## Related repositories

- `sequeless-build`: the parent POM `sequeless-build-parent` and the BOM `sequeless-bom`.
- `sequeless-kernel`: the `kernel-*` artifacts.
- `sequeless-ontology`: the `ontology-*` artifacts, `schema-contract` and `behaviour-contract`.
- `sequeless-store`: the `store-*` artifacts.
- `sequeless-query`: the `query-*` artifacts.
- `sequeless-automation`: the `automation-*` artifacts.
- `sequeless-expression`: the `expression-*` artifacts.
