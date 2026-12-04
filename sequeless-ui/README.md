# sequeless-ui

The Angular workspace for the Sequeless user interface. It holds the `sequeless-shell` application and seven Angular libraries under `projects/`. The shell calls the Sequeless REST API under `/api`.

## Use it

Run the API and the shell in two terminals, then open the shell in a browser:

```bash
npm run start:api   # the API on http://localhost:8080
npm start           # the shell dev server on http://localhost:4200
```

The API needs PostgreSQL on `localhost:5432`. Start it with `docker compose up -d` from the repository root.

The dev server proxies `/api`, `/actuator`, `/v3/api-docs` and `/swagger-ui` to port 8080. The settings are in `proxy.conf.json`.

To serve the shell from the API jar, run `npm run build:ui` before `mvn -B verify`. The build writes the shell into `sequeless-app/src/main/resources/static`.

Import each library by its package name. The path mapping in `tsconfig.json` points each name at the library's `src/public-api.ts`.

## Modules

| Module | Purpose |
|---|---|
| [sequeless-shell](projects/sequeless-shell/) | The application. It mounts the objects, ontology and automation routes and sets up the core-api providers. |
| [core-api](projects/core-api/) | API clients, the HTTP setup with ETag handling, and the injection tokens for the UI slots. |
| [rdf](projects/rdf/) | The ontology as RDF: Turtle parsing and serializing, the store, and edit deltas with an undo journal. |
| [ui-kit](projects/ui-kit/) | Reusable widgets: field renderers, the relationship picker, a Turtle editor and a state machine graph. |
| [objects](projects/objects/) | Screens to browse, create, view and edit business objects. |
| [ontology](projects/ontology/) | Screens to edit types, properties, state machines and the raw Turtle. |
| [automation](projects/automation/) | The state machine view, trigger and guard editors, and the signal catalogue. |
| [testing](projects/testing/) | Test fixtures, such as the Project type detail. |

## End-to-end tests

The Playwright suite lives in `e2e/`. It is opt-in and never runs in `verify` or CI. Its browsers must already be installed. The config never downloads them.

Start the shell or the API jar first. Then run `npm run e2e` from the repository root. These variables point the suite at the running stack:

- `E2E_BASE_URL`: default `http://localhost:4200`, the dev server. Use `http://localhost:8080` for the API jar.
- `E2E_OBJECT_TYPE` (default `Project`), `E2E_SIGNAL_TYPE` (default `Project`) and `E2E_SIGNAL_NAME` (default `reopen`).

`E2E_SKIP_BROWSER_CHECK=1` skips the browser check. Use it only for `npx playwright test --list`.

## Status

Pre-release. `sequeless-ui/package.json` sets version 0.0.0 and `"private": true`. Angular is `^22.2.0` in the same file. Each library gives its own version in its README.

## Build and test

Prerequisites: Node.js and npm. The `engines` field in the root `package.json` sets the minimum Node.js version. Run these commands from the repository root:

```bash
npm run ci:ui                      # clean install, lint, unit tests and the shell build
npm run build:ui                   # shell production build
npm run lint:ui                    # lint
npm run test:ui -- --watch=false   # unit tests, once
npm run e2e                        # opt-in, see End-to-end tests
```

Unit tests run with Vitest through the Angular unit-test builder.

## Documentation

- [Architecture index](../docs/architecture/index.md): the index of the architecture docs and their glossary.
- [Glossary](../GLOSSARY.md): the shared terms, such as Browse, Read and Object view.
- [Decision records](../docs/architecture/02-decision-records.md): the architecture decisions.
- [Angular CLI reference](https://angular.dev/tools/cli): the `ng` commands that this workspace uses.
