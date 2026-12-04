# End-to-end tests

The Playwright suite under `sequeless-ui/e2e` is opt-in and never runs in `verify` or CI. Its browsers must be
pre-installed out of band; the config never downloads them. Set these to point it at a running stack:

- `E2E_BASE_URL` (default `http://localhost:4200`; use `http://localhost:8080` for the fat jar)
- `E2E_OBJECT_TYPE` (default `Project`), `E2E_SIGNAL_TYPE` (default `Project`), `E2E_SIGNAL_NAME` (default `reopen`)

Start the shell or the API jar first. Then run `npm run e2e` from the repo root.

`E2E_SKIP_BROWSER_CHECK=1` skips the browser check. Use it only for `npx playwright test --list`.

## Run results

### 2026-12-04

Command: `npx playwright test --trace off` from `sequeless-ui`, with `E2E_BASE_URL=http://localhost:4201`.

- Full suite, first run: 6 passed, 1 failed (7 tests, Chromium build `chromium-1248` from the Playwright cache).
- Failing test: `e2e/objects-stale-conflict.spec.ts` "a stale save shows the conflict dialog and reapply saves once".
  Error: `toHaveURL` expected `/objects/Project/<id>` after Create, but the page stayed on `/objects/Project/new` for 5 seconds.
- Rerun of that spec alone, same command: 1 passed. The first failure did not reproduce.
- The machine was short of memory during the run, and the API log shows thread starvation. Treat the first failure as unexplained, not as a confirmed product defect.

Setup deviations for this run:

- `npm run e2e -- --trace off` does not pass `--trace` through. The root `e2e` script runs npm again, and npm reads `--trace` as its own flag. The same Playwright command was run from `sequeless-ui` instead.
- Port 8080 and port 4200 were already in use by another project. The API ran on port 8090. The dev server ran on port 4201, with a proxy config that points `/api` at 8090.
- Docker Desktop did not forward host port 5432. The API connected to the PostgreSQL container's network address with `--spring.datasource.url` and `--sequeless.persistence.url` overrides.
