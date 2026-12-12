# sequeless-mcp

A prototype MCP server over the Hydra discovery documents of a Sequeless API. It runs over stdio and has no build step. The decision to write it in plain JavaScript is in [ADR 0003](../docs/adr/0003-plain-javascript-mcp-prototype.md). The operations it lists come from the entry point described in [ADR 0002](../docs/adr/0002-hydra-operations-through-entry-point-links.md).

## Terms

- **MCP server**: the process started by `src/cli/main.js`. It speaks the Model Context Protocol over stdio and offers three tools to a client.
- **Catalogue**: the list of operations that the server builds by following the entry point, its apiDocumentation link and the ApiDocumentation. It is kept for `SEQUELESS_MCP_CATALOGUE_TTL` seconds, and an unknown operation name rebuilds it once.
- **Input shape**: the JSON Schema that `describe_operation` returns for an operation's input. It lists the template variables and the writable properties of the operation's expected class. The server validates the body, not this package.

Operations are defined in [GLOSSARY.md](../GLOSSARY.md).

## Run

Node 24 or later is required. From the repository root:

```sh
cd sequeless-mcp && npm ci && cd ..
SEQUELESS_API_ENTRYPOINT=http://localhost:8080/api/entrypoint node sequeless-mcp/src/cli/main.js
```

## Tools

| Tool | Input | Returns |
|---|---|---|
| `discover_operations` | `text`, `readOnly`, `cursor` (all optional) | `operations` (name, title, description, readOnly, destructive) and `nextCursor`. A page holds 50 operations. |
| `describe_operation` | `name` | The operation summary, with `input`, `returns` and `outcomes`. |
| `call_operation` | `name`, `input` (optional) | `{ok: true, result}`, or `{ok: false, error}` where the error has a `title` and an optional `detail`. |

## Environment variables

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `SEQUELESS_API_ENTRYPOINT` | yes | none | The entry point URL, `http` or `https`. |
| `SEQUELESS_API_TOKEN` | no | none | A bearer token. It is sent only to the origin of the entry point. |
| `SEQUELESS_MCP_CATALOGUE_TTL` | no | 300 | Seconds that a catalogue is kept. |
| `SEQUELESS_MCP_TIMEOUT` | no | 30 | Seconds before a request times out. |
| `SEQUELESS_MCP_MAX_RESULT_BYTES` | no | 262144 | The largest response body kept for a call. A longer body is returned as text and marked `truncated`. |

The numeric values must be positive whole numbers. A missing required value, or an invalid one, makes the process exit with code 2 and name the variable on stderr.

## Fixtures

The fixtures in `test/fixtures/` were written from the code and the spec, not captured from a running server, so they can drift from one. The end-to-end step adds captured copies, `real-entrypoint.json` and `real-apidoc.json`, which the catalogue test reads once they exist. See [test/fixtures/README.md](test/fixtures/README.md).

## Configure a client

Claude Code reads a project `.mcp.json` file. This configuration runs the server from the repository root:

```json
{"mcpServers": {"sequeless": {"command": "node", "args": ["sequeless-mcp/src/cli/main.js"], "env": {"SEQUELESS_API_ENTRYPOINT": "http://localhost:8080/api/entrypoint", "SEQUELESS_API_TOKEN": "${SEQUELESS_API_TOKEN}"}}}}
```

Claude Code expands `${SEQUELESS_API_TOKEN}` from the environment.

## Test

From `sequeless-mcp`:

```sh
npm test
```
