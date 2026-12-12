# 0003. A plain-JavaScript prototype for the MCP server

- Status: proposed
- Date: 2026-12-11

## Context

The proposed Sequeless MCP spec describes a TypeScript package in its own repository. The spec is on the unmerged branch `docs/mcp-client-spec` of the home repository, in the file `docs/specs/sequeless-mcp.md`.

The MCP server needs to be tried against a running prototype before its design is settled. It consumes the operations that the Hydra discovery documents list, as decided in [ADR 0002](0002-hydra-operations-through-entry-point-links.md).

## Decision

We will build the prototype as plain JavaScript: ES modules, run directly with `node`, with no build step. It lives in `sequeless-mcp/`, at the root of this repository, and its tests use `node:test`.

## Consequences

- There is no build step, so changes can be tried quickly.
- The repository gains a second language.
- There are no compile-time types. JSDoc typedefs describe the shapes that the code passes around.
- The TypeScript package in the proposed spec is not built here. Whether a later package takes over this code is not decided by this ADR.
