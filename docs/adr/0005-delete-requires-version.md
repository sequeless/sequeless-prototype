# 0005. A delete requires a version, as an edit does

- Status: proposed
- Date: 2026-12-30

## Context

A delete does not need a version. `ObjectsController.delete` reads one only from an optional `If-Match` header, and without it deletes whatever version is stored. The discovery documents do not mention a version for delete, so a client that follows them can delete a change it has never seen. [ADR 0004](0004-hydra-operations-production-decisions.md) records this under "Gaps between the spec and the shipped code" and asks for an owner decision: model `If-Match` for delete, or give delete a body.

The forces are these:

- Delete has no body, so the body form that decision 3 of ADR 0004 relies on does not reach it.
- Hydra Core has no term for a request header, so `If-Match` cannot be described in the document.
- Some proxies drop the body of a DELETE, so a body is not a safe place for the version.
- The MCP client builds each request from the template variables of an operation and needs no new template form for a query variable.

## Decision

We will require a version on delete, as an edit does. The version travels in a query variable, which the discovery document describes, and `If-Match` still works in its place.

1. The delete template becomes `/objects/T/{id}{?version}`, with `version` marked `hydra:required: true`.
2. `If-Match` still works in place of `version`, as it does for edit. A request that sends both must send the same value.
3. The server answers a delete as follows.

| The caller sends | The API answers |
|---|---|
| The current version | 204, deleted |
| An old version | 409 `stale-object`, nothing deleted (as today with `If-Match`) |
| No version | 428, as for edit (new) |
| `version` and `If-Match` that differ | 400, as for edit (new) |

4. After a 409 the caller reads the object again and decides whether to delete it. It does not retry by itself with the new version.
5. The delete description says: "Send the version you read. If it is stale, read the object again and confirm before you delete."

## Consequences

- A delete that carries no version fails with 428 instead of deleting whatever version is stored. Clients written to the old contract must send a version before they delete. The owner confirms that there are no such clients, so no migration period is necessary.
- We accept that a caller that does not know the version must read the object one more time before a delete.
- We accept two ways to send the version. `If-Match` is the standard HTTP way. The query variable exists because Hydra cannot describe a header. The server refuses a request in which the two values differ.
- The callers in this repository send a version. The UI sends `If-Match` on a delete when it knows the version, and its detail page reads the object before it deletes. The end-to-end cleanup reads each object and sends the version it read.
- `version` is a template variable of the delete operation and a body key of the edit operation. They never meet in one operation, because delete has no request class. The disjointness test in `ApiDocumentationMapperTest` therefore still holds. Decision 9 of ADR 0004 lists the template variables as a fixed set. That set gains `version` for delete only.
- The delete status table gains 400 and 428. `StatusTableMatchesControllerTest` pins the codes to the annotations of `ObjectsController.delete`.
- The core `BusinessObjectService#delete` still accepts an empty expected version. The rule lives at the HTTP boundary, so an internal caller that bypasses the controller can still delete without one. A later change may narrow the service signature if no such caller remains.
- This record resolves the two delete gaps listed under "Gaps between the spec and the shipped code" in ADR 0004: the delete operation has no version in the contract, and its description does not ask for one. This record also revises decisions 3 and 9 of ADR 0004, for delete only. ADR 0004 is otherwise unchanged.
