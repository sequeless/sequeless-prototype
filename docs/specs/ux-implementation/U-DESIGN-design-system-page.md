# U-DESIGN: the `/design-system` page, its route, nav entry and graph journey

- Repository: sequeless-prototype (`sequeless-ui`, projects `ui-kit`, `sequeless-shell` and `e2e`).
- Issues: `Refs #290`. It serves the #283 proof: the Playwright journey checks the fixed state graph (D8).
- Wave: 5.
- Depends on: U-COMPONENTS (notice, page header, breadcrumbs, landing, logo mark, change card frame, classes), U-SHELL (nav and `app.ts` part first), U-GRAPH (the graph it shows), U-FORMS-KIT (field, dialog, dynamic fields, duration, banner, conflict dialog), U-PICKER (relationship picker with by-id lookup).
- Can run in parallel with: U-TYPE, U-RES-1, U-TURTLE.

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred.
`KIT/` is `sequeless-ui/projects/ui-kit/src/lib/`, `SHELL/` is `sequeless-ui/projects/sequeless-shell/src/`, `E2E/` is `sequeless-ui/e2e/`. `PROTO` is commit `3020595`; `FORMS-REF` is the prototype branch head (not older than `799563a`; read for this spec at `b75e23d`).

## Goal

Main has a living reference page at `/design-system`, reachable from the nav. It shows the tokens, the five themes with a working picker, every shared component live (including the form parts and the state graph), and a Pages list that links to the final routes with no `variant` parameter. A Playwright journey checks the graph geometry. Serves D4, D8 (journey), D11 (theme section reads the registry) and D1 (no leftovers).

## Owned files

- new `KIT/design-system/design-system-page.ts` (class `SqDesignSystemPage`, selector `sq-design-system-page`) and `design-system-page.spec.ts`.
- new section components in the same folder, each with its own `styles`: `ds-themes.ts`, `ds-foundations.ts` (colour, type, space and shape, status colours, plain HTML controls), `ds-components.ts` (page header, change card, notice, buttons, badges, text, card and stats, pills and tabs, menu, table and list, empty, pager, disclosure, code, landing grid and card, logo mark), `ds-forms.ts` (form field, duration, checkbox, relationship picker, list of values, form and actions bar, validation summary, dialog and sheet, loading and empty and error), `ds-state-graph.ts`, `ds-pages.ts`, `ds-sample-data.ts` (sample data, named `ds-sample-*` by rule: the sample state machine, people and tag property), `ds-demo-styles.ts` (the shared `.demo` and `.stage` layout string).
- edit `KIT/design-system/index.ts` (part second; U-TOKENS made it empty): `export * from './design-system-page';` only. New `KIT/design-system/design-system-exports.spec.ts`.
- edit `SHELL/app/app.routes.ts` and `app.routes.spec.ts` (part first; U-AUTO-EDIT removes `provideAutomationEditors` later as part second).
- edit `SHELL/app/app.ts` (part second: one nav entry) and `SHELL/app/app.spec.ts` (index 6.1: part second after U-SHELL).
- new `E2E/design-system.spec.ts`.

Reads only: `PROTO` and `FORMS-REF` design-system page, `KIT/theme/**`, `KIT/components/**`, `KIT/state-machine-graph/**`, `sequeless-ui/angular.json` (budgets; do not edit, D2).

## Contract

### Visual reference

`git show 3020595:sequeless-ui/projects/ui-kit/src/lib/design-system/design-system-page.ts` (480 lines) for hero, principles, themes, components, colour, type, space, plain controls and pages. `git show origin/prototype/ux-variants:<same path>` for the form parts added by the forms pass (relationship picker, list of values, form and actions bar, validation summary, dialog and sheet, form field states, duration, checkbox, loading and empty and error) [C]. Rewrite; do not copy the "PROTOTYPE" comments, the `PAGES` rows with `?variant=`, or the prototype wording "chosen variants".

Component styles in PROTO measure about 5.2 kB (assumption 17; the 8 kB error is the gate and the 4 kB warning is a target [C: `angular.json:48-51`]). The index (assumption 17) says the page is split into section components: the compiler joins several `styles` entries of one component into one stylesheet [I], so only separate components lower the figure. Each section stays under the 8 kB error and, where it costs nothing, under the 4 kB warning. The sections are internal: only `SqDesignSystemPage` is exported.

### Sections and behaviours to keep

1. Hero: `sq-logo-mark`, `h1` "sequeless", one sentence on the mark (a triple drawn as an S).
2. Principles: the five of PROTO, in plain sentences of 25 words or fewer.
3. Themes (`ds-themes.ts`): one button per `SqThemeService.themes` entry with swatch, label, description and a count of overridden tokens; `aria-pressed`; click calls `select(theme.id)`. The buttons sit in a container with the class `.ds-theme-picker` (the shell nav picker is `div.themes`). An "Adding a theme" text that names `SQ_THEMES` in `projects/ui-kit/src/lib/theme/themes.ts` and shows a sample entry in the new `SqTheme` shape (`id`, `label`, `swatch`, `description`, `tokens`). A rules list that points at the contrast pairs of `theme-contrast.spec.ts`.
4. Components: every item of `ds-components.ts` and `ds-forms.ts`, each as `article.demo` with the name, the selector or class, one sentence on when to use it, and the live stage. Live means the real component, not copied markup: `sq-page-header`, `sq-breadcrumbs`, `sq-change-card-frame`, `sq-notice` (four kinds), `sq-landing-grid` with `sq-landing-card`, `sq-logo-mark`, `sq-field` in the four states (empty, filled, error, disabled) for text, select, date, date and time, number and long text, `sq-duration-field`, `sq-dynamic-field` for one repeatable attribute (`controlFor(property)`), `sq-relationship-picker` with an in-memory lookup provided on `ds-forms` (an object implementing every method of `RelationshipLookup` as U-PICKER left it), `sq-problem-banner` with sample issues, `sq-dialog` inside a frame, and two buttons that call `openConfirm` (plain and destructive) and show the answer.
5. State graph (`ds-state-graph.ts`): `sq-state-machine-graph` on `SAMPLE_STATE_MACHINE` (states Draft, Active, On hold, Closed; five transitions that cover USER_ACTION, a guarded USER_ACTION, ON_CHANGE, TIMER and EXTERNAL_SIGNAL). Wrap it in an element with `data-demo="state-graph"` (the journey locates it). Name the fixture `SAMPLE_STATE_MACHINE`; D1 forbids the strings `demo-data`, `sq-proto` and `Proto<Name>` identifiers, so none appears in any file of this unit.
6. Colour (ramps by role, then hues), Type, Space and shape, Status colours, Plain HTML controls: as PROTO, reading only `--sq-*` tokens. Drop the `mat-chip` demo; keep one row of Material buttons because the `_sq-components.scss` bridge styles them.
7. Pages: a list that links to the final routes with plain `routerLink`, no query parameter named `variant`: Objects `/objects`; New object `/objects/Task/new`; Results `/objects/Task`; Ontology `/ontology`; Type editor `/ontology/Task`; All statements `/ontology/raw`; Edit as Turtle `/ontology/raw` with `view=code`; Automation `/automation`; Rules editor `/automation/Project`; Read all rules `/automation/Project` with `view=rules` (index 5.7). Each row says in one sentence which components the page uses.

### Route and nav

In `SHELL/app/app.routes.ts` insert after the `ontology` route (after line 28 on main) [C]:
`{ path: "design-system", loadComponent: () => import("@sequeless/ui-kit").then((m) => m.SqDesignSystemPage) },`
If U-SHELL added the path mapping `@sequeless/ui-kit/design-system` (its "If blocked"), import that path instead.
In `app.ts` add `{ path: '/design-system', label: 'Design system', icon: 'palette' }` as the last entry of `navLinks`. The nav entry is shown to everyone; no flag.

### Journey (`E2E/design-system.spec.ts`)

Imports only from `./support/test` (the one allowed runner import). Edited by reading; not run in CI.
1. `the state graph draws readable boxes, labels and arrows`: open `/design-system`; wait for `[data-demo="state-graph"] g[data-state]`. Assert: the computed `fill` of every `g[data-state] rect` is neither `rgb(0, 0, 0)` nor `none`; for each state group the bounding box of its `text` lies inside the bounding box of its `rect` (1 px tolerance); every rect lies inside the `svg` bounding box (1 px tolerance); every edge group's first `path` has attribute `marker-end` starting `url(#`; every `text.sq-edge-label` is non-empty.
2. `the theme picker changes the theme`: on a 1280 px viewport click each button of `.ds-theme-picker button` in turn (the container class of the picker in `ds-themes.ts`; the shell nav picker is `div.themes`, so this class keeps the two apart); after each click `html[data-brand]` equals that theme's `id` and the rect fill of the graph is still not `rgb(0, 0, 0)`.
3. `the shell folds its menu on a phone`: set the viewport to 390 x 800; `header.topbar` is visible; clicking "Open the menu" shows the nav; clicking "Design system" closes it (this checks U-SHELL).

## Steps

1. Create the sample data, the demo style string and the section components. Check: `design-system-page.spec.ts`.
2. Create `design-system-page.ts` that composes them; export it through `index.ts`. Check: `design-system-exports.spec.ts`.
3. Add the route and its spec case; add the nav entry and its `app.spec.ts` test. Check: those specs.
4. Add `E2E/design-system.spec.ts`. Check by reading: every selector exists in the files above.
5. Run the D4 gate; read the build output for component style warnings on any `ds-*` component. Check: none.
6. Run the D1 grep from the index. Check: exit 1.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`; D4).

- `design-system-page.spec.ts` (provide `provideRouter([])` and a fake `GRAPH_LAYOUT`): `renders the hero and the section headings`; `shows one theme button per registry entry and marks Amber pressed`; `clicking a theme button selects it`; `renders a swatch for every colour token of the groups`; `renders each shared component live` (one assertion per selector listed in item 4 and the graph); `the pages list links to the final routes`; `no link or text contains "variant"`; `a confirm button opens the confirm dialog`.
- `design-system-exports.spec.ts`: `exports exactly SqDesignSystemPage`.
- `app.routes.spec.ts`: add `loads the design system page lazily` (the route exists, `loadComponent` resolves to `SqDesignSystemPage`). Existing cases stay.
- `app.spec.ts`: add `lists the design system link last`.
- `E2E/design-system.spec.ts`: the three journeys above.

## Acceptance checks

- D1 command from the index: pass exit 1. Fail: exit 0 with matching lines.
- `git grep -nE "variant" -- sequeless-ui/projects/ui-kit/src/lib/design-system`: pass exit 1.
- `git grep -n "design-system" -- sequeless-ui/projects/sequeless-shell/src/app/app.routes.ts sequeless-ui/projects/sequeless-shell/src/app/app.ts`: pass two files. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "data-demo=\"state-graph\"" -- sequeless-ui`: pass at least two files (page and journey). EXPECTED TO FAIL BEFORE CHANGE.
- D2: `git grep -nI -e '"allowedHosts"' -e '"host": "0.0.0.0"' -- sequeless-ui/angular.json` exits 1.
- D4 passes with no component style budget error (the 8 kB error is the gate; no new 4 kB warning where it costs nothing).

## Not in this unit

- Fixing the graph itself: U-GRAPH. Tokens and themes: U-TOKENS. The components and classes: U-COMPONENTS, U-FORMS-KIT, U-PICKER.
- The theme editor (#289) and persistent theme choice (decision 20).
- Removing `provideAutomationEditors` from `app.routes.ts`: U-AUTO-EDIT (part second).
- A visual regression baseline (`toHaveScreenshot`): none exists; not added.

## Rollback

Revert the PR. The route, nav entry, page and journey go together. No published artifact.

## If blocked

- A section still exceeds the 8 kB error: split it again into a child component; do not edit `angular.json`.
- U-PICKER's lookup has more methods than the in-memory one: implement all of them in `ds-sample-data.ts`; keep the sample to five people.
- Sample data on main: `/design-system` shows components with sample data (index goal, ruling 19). It lives only in files named `ds-sample-*.ts` under `KIT/design-system/`, is imported by no other route or library file, and holds no prototype strings. Do not move it elsewhere.
- The lazy import of the barrel pulls the page into the eager chunk: use the path mapping described in U-SHELL "If blocked".
- A shared component's inputs differ from this text: follow the merged component and keep the section's purpose; note the difference in the PR.
- Playwright cannot measure `text` inside the rect because fonts load late: wait for `document.fonts.ready` in the journey before measuring.
