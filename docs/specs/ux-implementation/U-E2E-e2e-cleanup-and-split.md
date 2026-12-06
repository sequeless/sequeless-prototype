# U-E2E: e2e cleanup of shared data, the deep-link split and the e2e notes

- Repository: sequeless-prototype (`sequeless-ui/e2e` and `docs`).
- Issues: `Refs #290`. It is the side fix "e2e stray label" of the index goal.
- Wave: 1.
- Depends on: none.
- Can run in parallel with: every wave 1 unit. It shares no file with them.

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred, `[E]` from the Playwright documentation.
`E2E/` is `sequeless-ui/e2e/`. Line numbers refer to `origin/main` (72f3656).

## Goal

A run of the Playwright suite leaves the shared stack as it found it. The Project ontology no longer keeps the label `E2E Owner <timestamp>` after the label test, whether the test passes or fails, and objects that a spec creates through the API are deleted. The two deep-link tests live in two files, one per page unit, so no later unit edits a file another unit also edits. Serves D7 (`afterEach`, `afterAll` or `finally` appears in `ontology-edit-import.spec.ts`). The e2e suite is still opt-in, edited by reading, and never run in CI.

Cause, by reading [C]: `ontology-edit-import.spec.ts:21-37` writes the label `E2E Owner ${Date.now()}` onto the Project's Owner property and imports it with `POST /api/ontology`. Nothing restores it, and no spec deletes anything (`git grep -nE "afterEach|afterAll|finally|delete" -- sequeless-ui/e2e` finds nothing). The ontology is persisted, and the seed runs only when the store has no active ontology (`JenaOntologyAutoConfiguration.java:58-60` [R]), so a restart does not undo the edit. `automation-signals.spec.ts:12-16` also creates a Person and a Project on every run [C].

## Owned files

- new `E2E/support/ontology-snapshot.ts` and `E2E/support/created-objects.ts`.
- edit `E2E/ontology-edit-import.spec.ts` (part first: cleanup only; U-TYPE later updates its selectors as part second).
- edit `E2E/automation-signals.spec.ts` (part first: cleanup only; U-OBJ-1 later updates its selectors as part second).
- delete `E2E/deep-link.spec.ts`; new `E2E/deep-link-browse.spec.ts` and `E2E/deep-link-ontology.spec.ts`.
- edit `docs/e2e-tests.md`.

Reads only: `E2E/support/test.ts` (the only file that imports the runner; both new support files import types and helpers from it, not from `@playwright/test`), `E2E/support/browser-check.ts`, `sequeless-ui/playwright.config.ts` (no `fullyParallel`, no `webServer`, `retries: 0` [C]), `sequeless-app/src/main/resources/ontology/reference.ttl`, `E2E/objects-stale-conflict.spec.ts` (U-OBJ-1 owns it).
Do not edit `sequeless-ui/playwright.config.ts`, `tsconfig.e2e.json` or any product code.

## Contract

### Support helpers

`E2E/support/ontology-snapshot.ts`:
```ts
import type { APIRequestContext } from './test';

/** The active ontology as Turtle. Throws on a non-2xx answer, so a test never starts without a snapshot. */
export async function exportOntology(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/ontology', { headers: { Accept: 'text/turtle' } });
  if (!response.ok()) throw new Error(`Cannot export the ontology: HTTP ${response.status()}`);
  return response.text();
}

/** Puts `turtle` back as the active ontology. Does nothing when the current export already equals it. */
export async function restoreOntology(request: APIRequestContext, turtle: string): Promise<void> {
  if ((await exportOntology(request)) === turtle) return;
  const response = await request.post('/api/ontology', { headers: { 'Content-Type': 'text/turtle' }, data: turtle });
  if (!response.ok()) throw new Error(`Cannot restore the ontology: HTTP ${response.status()} ${await response.text()}`);
}
```
Both calls use relative URLs, so they follow `baseURL` from the config (`E2E_BASE_URL`) like the existing `request.post('/api/objects/...')` calls [C]. The request context is separate from the page, so the `page.route` mock of the second ontology test does not intercept the restore [E].

`E2E/support/created-objects.ts`:
```ts
export class CreatedObjects {
  private readonly items: { type: string; id: string }[] = [];
  track(type: string, id: string): void { this.items.push({ type, id }); }
  /** Deletes in reverse order of creation. A 404 counts as done; any other failure throws with the status. */
  async deleteAll(request: APIRequestContext): Promise<void>;
}
```
`deleteAll` sends `DELETE /api/objects/{type}/{id}` with both segments `encodeURIComponent`-ed, with no `If-Match` (the server then deletes whatever version exists: `ObjectsController` delete, `@param ifMatch ... or null to delete whatever version is` [C]; the delete is a soft delete). It clears its list when done. U-OBJ-1 may use this class for `objects-stale-conflict.spec.ts`; this unit does not edit that file.

### Cleanup design for `ontology-edit-import.spec.ts`

Export the Ontology before each test, restore it after each test, also when the test fails. Add after line 6 (`const env = e2eEnv();`) and extend the import on line 1:

```ts
import { exportOntology, restoreOntology } from './support/ontology-snapshot';

// Each test exports the ontology first and restores it afterwards, so the label edit does not outlive the run.
// Tests of one file run in order in one worker (the config sets no fullyParallel), so one variable is safe.
let snapshot: string | undefined;

test.beforeEach(async ({ request }, testInfo) => {
  snapshot = await exportOntology(request);
  await testInfo.attach('ontology-before.ttl', { body: snapshot, contentType: 'text/turtle' });
});

test.afterEach(async ({ request }) => {
  const before = snapshot;
  snapshot = undefined;
  if (before !== undefined) await restoreOntology(request, before);
});
```
Playwright runs `afterEach` hooks after a failed or timed-out test [E]. The attachment keeps the snapshot in the test report, so a person can re-import it by hand if the restore itself fails. Replace the file header comment on lines 3-5: it now says the file restores the ontology after each test (keep the sentence about Owner and `property-list.ts:36`). Leave the label `E2E Owner ${Date.now()}` on line 23 as it is: it stays harmless, and U-TYPE changes the selectors in part second. Do not change any selector, locator or assertion in this unit.

### Cleanup for `automation-signals.spec.ts`

Add `const created = new CreatedObjects();` and `test.afterEach(async ({ request }) => { await created.deleteAll(request); });`. In `closedProject` (lines 11-27) call `created.track('Person', owner)` after line 13 and `created.track(env.signalType, id)` after line 17. Creation order is Person then Project, so deletion removes the Project first. No other line changes.

### Split of `deep-link.spec.ts`

Delete the file and create two. Test bodies are copied unchanged (the tests keep their names and selectors, even `.sq-ontology-toolbar` and `h2`, because on main they pass; U-TYPE and U-RES-1 update them when their pages change).

- `E2E/deep-link-ontology.spec.ts`: lines 1-2 reduced to `import { test, expect } from './support/test';` (the file needs no `e2eEnv`), the comment `// Deep link survives a reload (ontology route).`, and the test of lines 6-15 `the ontology view survives a reload`. Owner after the split: U-TYPE.
- `E2E/deep-link-browse.spec.ts`: `import { test, expect, e2eEnv } from './support/test';`, `const env = e2eEnv();`, the comment `// Deep links survive a reload ([OBJ-QSTATE]).` and the test of lines 17-26 `the browse query survives a reload`. Owner after the split: U-RES-1.

The suite keeps 7 tests: `git grep -h "^test('" -- sequeless-ui/e2e/*.spec.ts` prints 7 lines before and after.

### What `docs/e2e-tests.md` says afterwards

Keep lines 1-11 and the "Run results" section (lines 13-29) as they are. Add this section between them:

- Heading "What the suite changes, and how it cleans up".
- `ontology-edit-import.spec.ts` edits the shared Ontology. It exports the Ontology to Turtle before each test and imports it again afterwards, also when the test fails. The export is attached to the test report as `ontology-before.ttl`.
- `automation-signals.spec.ts` creates a Person and a Project through the API per test and deletes both afterwards. A spec that creates objects tracks them with `CreatedObjects` (`e2e/support/created-objects.ts`).
- Objects created through the screen are not tracked unless the spec adds them.
- If a run was killed, the label `E2E Owner <digits>` may remain on the Project's Owner property. Reset it by importing the seed ontology: `curl -sS -X POST -H 'Content-Type: text/turtle' --data-binary @sequeless-app/src/main/resources/ontology/reference.ttl "$E2E_BASE_URL/api/ontology"` (use the API address of the stack). Or import the attached `ontology-before.ttl` of that run.
- The suite lives in `sequeless-ui/e2e/*.spec.ts`, one journey per file. The text names no single spec file, so later units do not have to edit this document.
- State that the suite still never runs in `verify` or CI, and that specs are edited by reading and run by a person against a local stack.

## Steps

1. Add the two support files. Check: they import only from `./test`; `git grep -n "@playwright/test" -- sequeless-ui/e2e` lists only `support/test.ts`.
2. Add the hooks to `ontology-edit-import.spec.ts`. Check: D7 command exits 0.
3. Add the tracker to `automation-signals.spec.ts`. Check: `git grep -n "CreatedObjects" -- sequeless-ui/e2e` lists three files.
4. Split `deep-link.spec.ts`. Check: the test count stays 7.
5. Update `docs/e2e-tests.md`. Check: it contains the new section and the curl reset.
6. Run `E2E_SKIP_BROWSER_CHECK=1 npx playwright test --list` from `sequeless-ui` if the machine allows (this lists 7 tests and proves the files parse). Otherwise state in the PR "Not run".

## Tests required

The suite is the test; no unit specs change. The gate is D4 (`npm run ci:ui` from the repository root), which does not cover `e2e/` (no lint or tsconfig reaches it [R]); the PR therefore says: "e2e edited by reading, not run in CI". Playwright journeys touched: `ontology-edit-import` (2 tests), `automation-signals` (2 tests), `deep-link-ontology` (1), `deep-link-browse` (1). `objects-stale-conflict` is untouched.

## Acceptance checks

- D7: `git grep -nE "afterEach|afterAll|finally" -- sequeless-ui/e2e/ontology-edit-import.spec.ts`: pass exit 0. Fail exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- `git ls-files sequeless-ui/e2e/deep-link.spec.ts`: pass no output (deleted). EXPECTED TO FAIL BEFORE CHANGE.
- `git ls-files sequeless-ui/e2e | grep -c "deep-link-"`: pass 2.
- `git grep -h "^test('" -- sequeless-ui/e2e/*.spec.ts`: pass 7 lines.
- `git grep -n "exportOntology" -- sequeless-ui/e2e`: pass at least two files.
- `git grep -n "e2e-tests.md" -- README.md sequeless-ui/README.md`: pass still three lines: `README.md:130`, `sequeless-ui/README.md:37` and `:52` (the file path is unchanged).
- D2: `git grep -nI -e '"allowedHosts"' -e '"host": "0.0.0.0"' -- sequeless-ui/angular.json` exits 1.

## Not in this unit

- Updating selectors to the new pages (`.sq-server-error`, `h2`, `mat-expansion-panel-header`, `div[role="alert"].sq-problem-banner`): U-TYPE (`ontology-edit-import`, `deep-link-ontology`), U-RES-1 (`deep-link-browse`), U-OBJ-1 (`automation-signals`, `objects-stale-conflict`).
- A new journey for the design-system graph: U-DESIGN.
- Running the suite in CI, a `webServer` entry, `fullyParallel`: left out on purpose (index Section 9).
- Resetting a database that already holds a stray label: a person follows the reset note in the docs once.
- An `If-Match` on the restore: the header is optional (decision 21); if an owner later sets `sequeless.ontology.require-if-match=true`, the restore needs it. Not built now.

## Rollback

Revert the PR. The suite returns to its present state: it again leaves the edited label and the created objects behind. No other unit depends on the helpers except U-OBJ-1, which may use `CreatedObjects`; it must not if this unit is reverted.

## If blocked

- The export and the later restore differ only in serialisation, so the restore runs every time: accept it; it creates one extra Ontology version per test.
- `restoreOntology` gets a 4xx or 5xx: the test fails with the status, and the report holds `ontology-before.ttl`. Do not swallow the error.
- The server refuses to delete a Person that a deleted Project referenced: delete in the order Project, then Person (already the order); if it still refuses, log the status in the thrown message and leave the Person, and say so in the PR.
- `testInfo.attach` is unavailable in the installed Playwright version: drop only the attachment and keep the hooks.
- No stack is available to list the tests: write "Not run" in the PR body.
