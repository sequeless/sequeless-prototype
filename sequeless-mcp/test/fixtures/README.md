# Test fixtures

The discovery fixtures in `discovery/` stand for the documents the prototype serves at its
entry point and its ApiDocumentation. They were written from the code and the spec, not captured
from a run, so they can drift from a running server. The end-to-end step adds captured copies
(`real-entrypoint.json` and `real-apidoc.json`), which `catalogue-real.test.js` reads once they exist.

Every file carries an inline `@context` for `hydra`, `rdf`, `rdfs`, `xsd`, `api` and `ref`. Remote
contexts are refused (S1). `@id`s are path-only unless the file names an absolute IRI. In the
absolute fixtures the token `__BASE__` is replaced by the test with a fake origin before parsing.

Ontology properties use `ref:<name>`. The envelope's own properties use `api:<Class>.<name>`.

| File pair | What it covers |
|---|---|
| `entrypoint-main.json` / `apidoc-main.json` | Today's shape: no operations. The catalogue is `[]`. |
| `entrypoint-ops.json` / `apidoc-ops.json` | Four operations for `Project` (browse, read, edit, delete), with the request class, the property kinds and the possible statuses. |
| `entrypoint-absolute.json` / `apidoc-absolute.json` | One read operation, with every path-only IRI under `__BASE__`. |
| `entrypoint-clash.json` / `apidoc-clash.json` | `Thing.edit` clashes with a writable request property and is dropped. `Thing.read` is duplicated, and the second copy is dropped. |
| `entrypoint-unsupported.json` / `apidoc-unsupported.json` | `Thing.raw` has an unsupported template and is dropped. `Thing.ghost` has no IRI template on the entry point and is dropped. |
| `entrypoint-cycle.json` / `apidoc-cycle.json` | Two types that reference each other. The catalogue builds, and the class cache returns the same model object. |
| `entrypoint-remote-context.json` | A remote `@context`. Expansion fails, and no further request is made. |

The `ops` fixtures are the ones the four-operation assertions use. The `real-*.json` files
are created by the end-to-end step and are not owned by the fixture author.
