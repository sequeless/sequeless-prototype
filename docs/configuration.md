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
