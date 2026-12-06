# U-ONT-SAVE: safe saving of the ontology (If-Match, dry run, positioned errors)

- Repository: sequeless-prototype (`sequeless-ui`, project `ontology`, and `e2e`).
- Issues: `Refs #278` and `Refs #279` (the A-IMPORT unit closes them).
- Wave: 8.
- Depends on: A-IMPORT (the endpoint behaviour below); U-TURTLE (`turtle/turtle-code-editor.ts` exists); U-TYPE (fields register controls); U-ONT-LAND (its spec stubs `OntologyClient`, so the stub files are ordered); U-AUTO-EDIT (it merged its specs and its use of `OntologySession` and `ImportFlow`); U-CORE (`OntologyClient.getWithEtag()`, `OntologyClient.import(turtle, options)` with the ETag in an accepted outcome, `OntologyIssueResponse`; `OntologyIssue` stays as an alias).
- Can run in parallel with: U-RES-2, U-OBJ-2, U-AUTO-RUNS.

Nothing was run while specifying this unit: no build, test, server or browser. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

"Review & import" no longer overwrites silently. It asks the server to check the document first (`POST /api/ontology?mode=dryRun`, which sends no `If-Match`), shows the server's answer in the review dialog, and only then imports with the ETag the page loaded with (`If-Match`). A 409 `stale-ontology` shows what the server has now and asks again. A syntax error with `line` and `column` is marked in "Edit as Turtle" and named in the banner. Issues with a subject still reach fields through `ControlRegistry`. Serves D4.

## Today (main) [C]

- `ontology/src/lib/import-result/import-flow.ts:35-77`: `prepareImport()` (client parse), client diff, preview dialog, one `client.import(text)` (no header, no query), 200 rebases (`session.importSucceeded`), 422 goes to `session.setRejection` and `registry.routeIssues` (`:66-67`), the rest to `problems`.
- `ontology/src/lib/session/ontology-session.ts:78-86` loads with `client.load()` (text only); `:157-174` `importSucceeded`; `:176-178` `setRejection`.
- `core-api/src/lib/clients/ontology-client.ts:37-52`: `import(turtle)` posts `text/turtle` and maps a 422 body with `consistent` and `issues` to `{status: 'rejected'}`; nothing sends `If-Match`.
- `ontology/src/lib/issues/control-registry.ts:79-86` `issuesToDiagnostics` places an issue at the first occurrence of its subject IRI, else at offset 0. Main's raw tab found `line N` in the n3 message by regex (`raw-turtle-tab.ts:10-20`).

## Owned files

Paths start at `sequeless-ui/projects/ontology/src/lib/` unless shown.

- `session/ontology-session.ts`, `session/ontology-session.spec.ts`: edit.
- `import-result/import-flow.ts`, `import-result/import-flow.spec.ts`: edit (part 1).
- `import-result/import-bar.ts`, `import-result/import-bar.spec.ts`: edit (part 1; U-FORMS-ONT restyles it afterwards).
- `diff-preview/diff-preview-dialog.ts`, `diff-preview/diff-preview.ts`, `diff-preview/diff-preview.spec.ts`: edit (part 1).
- `diff-preview/server-check.ts`, `diff-preview/server-check.spec.ts`: new (`SqServerCheck`, selector `sq-server-check`).
- `turtle/turtle-code-editor.ts`, `turtle/turtle-code-editor.spec.ts`: edit (part 2, after U-TURTLE): the hooks it left (step 7 of U-TURTLE).
- `issues/control-registry.ts`, `issues/control-registry.spec.ts`: edit (`issuesToDiagnostics` only).
- `sequeless-ui/e2e/ontology-edit-import.spec.ts`: edit, part 3.
- Stubs of `OntologyClient` that still lack `getWithEtag`. U-ONT-LAND, U-TYPE, U-TURTLE and U-AUTO-EDIT (`testing/rules-fixture.ts`) provide both `load` and `getWithEtag` in the stubs they write, so only older ones remain. Find them with `git grep -ln "OntologyClient" -- sequeless-ui/projects` and open each; edit a file only if its stub lacks `getWithEtag` when this unit starts. Likely: `import-result/import-flow.spec.ts`, `session/ontology-session.spec.ts`, `import-result/import-bar.spec.ts`, and `ontology.routes.spec.ts` if it still lacks the member. A stub change in a file of another project is the one allowed exception to rule R3 (index 5.9); name each file in the PR.

Reads only: `diff-preview/ontology-diff.ts` (`ONTOLOGY_DIFF_SOURCE`, `OntologyDiff`), `UI/core-api/src/lib/clients/ontology-client.ts`, `UI/core-api/src/lib/errors/api-error.ts`, `UI/ui-kit/.../notice.ts`.

## Contract

Server side (index 5.2, 5.3.11; unit A-IMPORT). Requests and responses, in full:

- `GET /api/ontology`: `200 text/turtle`, header `ETag: "<ontologyVersion>"`. Client: `OntologyClient.getWithEtag(): Observable<{ turtle: string; etag: string | null }>`; the old `load()` stays unchanged. Read the version of a 409 with `currentOntologyVersion(error)` from `@sequeless/core-api` (U-CORE).
- `POST /api/ontology`: body `text/turtle`; header `If-Match: "<version>"` optional; query `mode=dryRun` optional. Client: `OntologyClient.import(turtle, { ifMatch?: string; dryRun?: boolean })` (U-CORE wraps `ifMatch` in quotes when it has none; omit the option when the ETag is null), resolving `{status: 'accepted', response}` or `{status: 'rejected', report}` as today.
  - 200: `OntologyImportResponse` `{accepted, typeCount, consistent, issues[], dryRun}` and, for a real import, the new `ETag`. With `mode=dryRun` nothing is adopted, `dryRun` is `true`, `accepted` is true when the document would be accepted, and there is no `ETag` header.
  - 422: `OntologyReportResponse` `{consistent, issues[]}`. Issue: `{severity, subjectIri|null, message, code: "SYNTAX_ERROR"|…|null, line: int|null, column: int|null}`; `line` and `column` are 1-based and set for syntax errors.
  - 409: `application/problem+json`, `type` ending `stale-ontology`, member `currentVersion`. `toApiError` yields `{status: 409, kind: 'problem', slug: 'stale-ontology', raw: {currentVersion}}` [C: `api-error.ts:61-80`]. Detect it with `error.status === 409 && error.slug === 'stale-ontology'`.
  - 428 `precondition-required` only when the server sets `sequeless.ontology.require-if-match=true`. The page always sends `If-Match` once it has an ETag, so 428 can only appear if the ETag is unknown; show it in the banner.
- The accepted outcome of `import()` carries the `ETag` header of the new version (decision 6: A-IMPORT sends it, U-CORE returns it as an optional `etag?` beside `response`; read `UI/core-api/src/lib/clients/ontology-client.ts` as merged for the exact property name). Store it with `session.importSucceeded(response, etag)`. Do not re-read it with `getWithEtag()`.

What the user sees (the new flow, `ImportFlow.run()`):

1. Guard (client parse), then client diff: as today; a failure is `blocked` with a banner message.
2. Dry run: `import(text, { dryRun: true })`. It sends no `If-Match`, the server ignores the require flag for it, and it returns no `ETag` (A-IMPORT, ruling 3), so a dry run never gives 409.
   - 422: no dialog. The report goes to the session (`setRejection`); issues with a registered subject land on their fields (first one revealed); positioned issues are marked in "Edit as Turtle" and named in the banner as "Line L, column C: message"; the rest stay in the banner. Result `rejected`. Nothing was imported.
   - Any other error: `blocked` with the `ApiError` in the banner.
3. Review dialog opens with the diff and `sq-server-check`: "The server checked this ontology without changing anything: N types, consistent." plus any warnings with their subject. Cancel gives `cancelled`; the session stays dirty and nothing more is sent. Import posts for real: `import(text, { ifMatch: session.etag() })` (no `ifMatch` option when the ETag is null). 200 rebases the session and stores `outcome.etag` when present (`accepted`); 422 as above (`rejected`); 409 goes to step 4.
4. Stale: fetch `getWithEtag()` (latest text and ETag), parse it, and compute the diff of the user's document against that latest document with `ONTOLOGY_DIFF_SOURCE`. Open the dialog with `sq-server-check` in its stale form: "The ontology changed on the server. Someone imported version N after you loaded it. The changes below are measured against that version. Importing replaces the server's ontology with your document, including anything they changed." Cancel gives `cancelled`. Import posts with the latest ETag and no second dry run. This is the only place a stale ETag is seen. A second 409 gives `blocked` with the banner text "The ontology changed on the server again. Review and import again."

Dialog data: `openDiffPreview(dialog, diff, options?)` where `options = { check?: OntologyImportResponse | null; stale?: boolean; currentVersion?: string | number | null }`. Without `options` the data is the `OntologyDiff` itself, so existing callers and the existing spec assertion `data: DIFF` still hold; with options the data is `{ ...diff, ...options }`.

Session additions: `etag` (read-only signal, set by `load()` and by an accepted import); `rejectedText` (read-only signal: the text that was sent, set by `setRejection` only when some issue has `line`; cleared by any edit, by `importSucceeded`, and by `install`); `importSucceeded(response, etag?)`.

Positions in the code editor: `issuesToDiagnostics(text, issues)` places an issue with `line` at line `line` (clamped to the last line) and column `column` (clamped to the line length), spanning the word that starts there (at least one character, to the end of line at most). An issue without `line` keeps today's rule (subject IRI, else offset 0). The editor applies positioned diagnostics only while its text equals `session.rejectedText()`, because the server counted lines in the text the session serialised, which can differ from what the user typed.

Mock or faked: nothing. Dropped: the sentence in the prototype footer "The server has no validate-only call, and its own parse errors carry no line number" (`turtle-variant-a-workbench.ts:73`).

## Steps

1. `OntologySession`: load with `getWithEtag()`, keep `etag`; add `rejectedText`; extend `importSucceeded(response, etag?)`; after an accepted import the flow passes the ETag of the outcome; clear `rejectedText` in `changed()`, `install()` and `importSucceeded()`. Check: session spec cases below.
2. `issuesToDiagnostics`: add the `line` and `column` rule. Check: control-registry spec cases.
3. `ImportFlow.run()`: implement the four stages above. Keep the result union `'cancelled' | 'accepted' | 'rejected' | 'blocked'`. Map an unmatched issue that has `line` to a message prefixed "Line L, column C: ", unless the message already contains `line L` (case-insensitive). Expose `positioned`, a computed list of the session's rejected issues that have `line`. Check: flow spec cases.
4. Diff dialog: extend `openDiffPreview` and `SqDiffPreviewDialog` with `options`; add `SqServerCheck` and place `<sq-server-check [check] [stale] [currentVersion]/>` above the diff in the dialog. Keep `data-action="import"` and `data-action="cancel"`. Check: dialog and server-check specs.
5. `SqImportBar`: when `flow.positioned()` is not empty and the current URL has no `view=code`, show a link "Show line L in Edit as Turtle" (`data-action="show-in-turtle"`) to `/ontology/raw` with `view=code`. Check: import-bar spec.
6. Code editor (part 2): feed `diagnostics` from `issuesToDiagnostics(text, session.lastRejection())` when the text equals `rejectedText()`; if the editor text differs when a positioned rejection arrives, set the editor to `rejectedText()` once and go to the first positioned issue; list each positioned issue in "Server rejected the last import" with a "Go to line L, column C" button; replace the footer sentence quoted above by "Checked in the browser first. The server checks again when you review and import." Check: editor spec cases.
7. Add `getWithEtag` to each remaining stub (Owned files). Check: open each file listed by `git grep -ln "OntologyClient" -- sequeless-ui/projects`; every stub of `OntologyClient` has `getWithEtag`.
8. E2E by reading: in the second test of `ontology-edit-import.spec.ts` delete the click on the dialog's import button (the 422 now ends the flow at the dry run); the mock keeps matching `POST **/api/ontology`. Add one assertion that the first POST url ends with `mode=dryRun`. Not run in CI.

## Tests required

- `session/ontology-session.spec.ts`: add "load keeps the ETag", "an accepted import stores the ETag of the outcome and does not call getWithEtag", "a rejection with a line keeps the sent text", "an edit clears the sent text", "load without an ETag leaves it null".
- `import-result/import-flow.spec.ts` (rewrite the stub to `import: vi.fn((text, options) => …)`, `getWithEtag: vi.fn(() => of({ turtle, etag }))` (the accepted outcome has an optional `etag?: string | null`, so a literal without it still type-checks)): "the dry run is sent first without If-Match and then the real import with the session ETag"; "no If-Match header option when the ETag is unknown"; "a 422 on the dry run opens no dialog, routes issues to controls and reveals the first"; "unmatched issues stay in the banner and a positioned one is prefixed with line and column"; "cancel after the dry run sends nothing more"; "a 409 on the real import shows the stale dialog measured against the latest document, then imports with the latest ETag"; "a second 409 is blocked with the banner text"; "accepted rebases the session and stores the ETag"; "a transport failure is blocked with the ApiError"; "the guard still blocks text that does not parse"; "positioned lists only issues with a line".
- `diff-preview/server-check.spec.ts`: "success shows type count and consistency"; "warnings list their subjects"; "stale shows the version and the replace warning"; "nothing renders without a check".
- `diff-preview/diff-preview.spec.ts`: "openDiffPreview without options passes the diff as data"; "with options passes the diff plus the options"; the dialog still closes with true and false.
- `import-result/import-bar.spec.ts`: "shows the link to Edit as Turtle when a positioned issue exists and the view is not code"; "hides it on the code view".
- `issues/control-registry.spec.ts`: "an issue with a line is placed at that line and column"; "line and column are clamped"; "an issue without a line keeps the subject rule"; "the span covers the word at the column".
- `turtle/turtle-code-editor.spec.ts`: "marks a positioned server issue while the text equals the sent text"; "shows the sent text when it differs, once"; "stops marking after an edit"; "the Go to button moves the cursor"; "the footer says the server checks again".
- Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E is edited by reading and is not run in CI.

## Acceptance checks

- `git grep -n "getWithEtag" -- sequeless-ui/projects/ontology/src/lib/session/ontology-session.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "dryRun" -- sequeless-ui/projects/ontology/src/lib/import-result/import-flow.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "ifMatch" -- sequeless-ui/projects/ontology/src/lib/import-result/import-flow.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "no validate-only call\|last import wins" -- sequeless-ui/projects`. Pass: exit 1. It passes on main too (both strings exist only in prototype files); it guards against copying them.
- `git grep -n "sq-server-check" -- sequeless-ui/projects/ontology/src/lib/diff-preview`. Pass: exit 0.
- D4 passes.

## Not in this unit

- The server: A-IMPORT, A-BOM2 and the libraries.
- The TypeScript types and client methods: U-CORE.
- Restyling the dialogs and the bar: U-FORMS-ONT (it keeps `sq-server-check` and the `data-*` hooks above).
- Merging the user's edits into a newer server version. The stale path shows the difference and lets the user choose; it does not merge.
- A "reload and drop my edits" button.
- Version lists, migrations, activating an old version (index decision 5, Section 9).

## Rollback

Revert the PR. The server keeps accepting a call without `If-Match` and without `mode`, so the old flow works against the new server. The stub edits in other specs revert with it.

## If blocked

- A-IMPORT has not merged or the server ignores `mode=dryRun` (the response has no `dryRun`): the dry run would adopt the document. Do not merge this unit before A-IMPORT; if you must, set the dry-run call to be skipped when `OntologyClient.import` has no `dryRun` option.
- The server sends no ETag: `session.etag()` stays null, no `If-Match` is sent, the rest works.
- U-CORE names differ (`OntologyIssueResponse`, outcome shape): read `UI/core-api/src/lib/clients/ontology-client.ts` as merged and use its names; keep the behaviour above.
- The editor text cannot be reset without a flush loop: set `ownRevision` to the session revision before `setValue`, as the raw tab did.
