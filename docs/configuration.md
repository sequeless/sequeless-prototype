# Swapping an adapter by property

Each outbound port has a `sequeless.<port>.adapter` property that sets its adapter at startup. These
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

The port registry checks the four properties marked "checked at startup" when the context starts.
Each property must be set, must name a known adapter compatible with the SPI, and must match exactly one bean. The
examples below use `sequeless.authz.adapter`.

The property can be set the same way as any Spring Boot property. Pick one:

**`application.yaml`** (the shipped `sequeless-app/src/main/resources/application.yaml` sets it this way):

```yaml
sequeless:
  authz:
    adapter: permit-all
```

**Command line:**

```bash
mvn -pl sequeless-app spring-boot:run -Dspring-boot.run.arguments=--sequeless.authz.adapter=permit-all
```

**Environment variable:**

```bash
SEQUELESS_AUTHZ_ADAPTER=permit-all java -jar sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT-exec.jar
```

Naming an adapter the registry does not know fails startup fast. Spring Boot's failure analysis
reports the problem instead of a raw stack trace. Run
`java -jar sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT-exec.jar --sequeless.authz.adapter=missing`.
The description and the action are:

```text
Property 'sequeless.authz.adapter' is set to 'missing', which is not a known AuthorizationPort adapter. Available adapters: [permit-all]

Set 'sequeless.authz.adapter' to one of: permit-all
```

See also [Writing an adapter](writing-an-adapter.md).

## API base path

The discovery routes are `/api/entrypoint` and `/api/doc` when the base path is `/api`, which is the default of `sequeless.api.base-path`.

The property `sequeless.api.base-path` has the default `/api` (`sequeless-app/src/main/resources/application.yaml:9`). It prefixes the REST routes; see `ApiPathPrefixConfiguration`. A blank value means no prefix is applied (`ApiPathPrefixConfiguration.java:78-79` returns before registering a prefix; see also `application.yaml:6-8`). This property predates the discovery documents (commit 8396bb2). This section covers a property that is not an adapter property.

The same property feeds the SPA reserved-prefix list: the append is at `SpaWebConfiguration.java:139-140`, and the check is at `SpaFallbackResourceResolver.java:118-126`, which does not read the property.

The discovery routes have no switch: `DiscoveryController` has no conditional on any property (`DiscoveryController.java`); it only reads `sequeless.api.base-path` through `@Value` (line 44).

A user sets the value as a path such as `/api`. A trailing slash is not normalised in the prefix path (`ApiPathPrefixConfiguration.java:81` trims only) or in the SPA path (`SpaWebConfiguration.java:139`), while `HydraPaths.normalize` strips one trailing slash (`HydraPaths.java:22-23`). The SPA check at `SpaFallbackResourceResolver.java:123` does not strip a trailing slash either.

## API options

| Key | Default | Effect |
|---|---|---|
| `sequeless.api.json-ld.enabled` | `true` | Adds `@context`, `@id` and `@type` to object, page and type bodies, serves `GET /api/types/{type}/context` and accepts `Accept: text/turtle`. `false` removes all three, and `text/turtle` then answers 406. |
| `sequeless.api.base-iri` | unset | Makes `@id` values and the `@context` of objects absolute, and sets the Turtle base. Unset gives path-only identifiers, and the Turtle base is the request URL. Set it for a deployment that serves RDF to other clients. |
| `sequeless.ontology.require-if-match` | `false` | When `true`, `POST /api/ontology` without `If-Match` answers 428. |

`GET /api/settings` shows a fixed subset of the settings, and never a credential; of the three keys above, only `sequeless.api.json-ld.enabled` appears.
