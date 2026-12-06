# U-SHELL: responsive shell with the brand and the theme picker

- Repository: sequeless-prototype (`sequeless-ui`, project `sequeless-shell`).
- Issues: `Refs #290`.
- Wave: 3.
- Depends on: U-TOKENS (theme service, tokens, `styles.scss`); U-COMPONENTS (`SqLogoMark`).
- Can run in parallel with: U-GRAPH, U-CORE. The shell template uses `<sq-logo-mark>`, which U-COMPONENTS creates (index 5.6; decision on dependencies).

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred.
`SHELL/` is `sequeless-ui/projects/sequeless-shell/src/`. `PROTO` is commit `3020595`; read with `git show 3020595:<path>`.

## Goal

Main shows the app in the Sequeless frame: a brand row with the mark, the three nav links, a theme picker with the five themes, a menu that is a side column on wide screens and an overlay on phones, and a top bar with the menu button when the menu is closed. Serves D4 and D11 (the picker reads the registry). The routes do not change.

Main today is a fixed 220px side navigation with a "Sequeless" toolbar and no breakpoint (`app.html:1-20`, `app.scss:1-17`) [C].

## Owned files

- edit `SHELL/app/app.ts` (part first; U-DESIGN adds one nav entry as part second).
- edit `SHELL/app/app.html`, `SHELL/app/app.scss`.
- edit `SHELL/app/app.spec.ts` (part first; currently one "should create" test, lines 5-18 [C]). U-DESIGN adds one test later (part second).
- edit `sequeless-ui/tsconfig.json` only if the bundle error threshold (1 MB) forces it (see If blocked); no other unit owns it.
- edit `SHELL/app/app.config.spec.ts` (comment lines 6-8 and one new test).

Reads only: `SHELL/app/app.config.ts` (no change: `SqThemeService` is `providedIn: 'root'`, and `provideUiKit()` must stay out), `SHELL/app/app.routes.ts` (U-DESIGN), `SHELL/styles.scss` and `SHELL/index.html` (U-TOKENS), `sequeless-ui/angular.json` (budgets: 500 kB initial, 4 kB per component style, lines 41-52 [C]; never edit it, D2).

## Contract

### Visual reference (PROTO)

`sequeless-ui/projects/sequeless-shell/src/app/app.ts` (45 lines), `app.html` (53), `app.scss` (128) [C]. Rewrite them; do not copy the "PROTOTYPE" comments.

### Behaviours to keep, one by one

1. Breakpoint 900px: `BreakpointObserver.observe('(max-width: 900px)')` as the signal `mobile`. Phones and narrow tablets get `mode="over"` and the menu starts closed; wide screens get `mode="side"` and open. An `effect` sets `open` to `!mobile()` whenever the breakpoint changes (PROTO `app.ts:36-38`).
2. Brand row: `a.brand[routerLink="/"]` with `<sq-logo-mark>` and the word `sequeless` in the brand font; a "Collapse the menu" icon button (`aria-label="Collapse the menu"`, icon `menu_open`).
3. Nav: `mat-nav-list` with the entries below, `routerLinkActive="active-link"`. A click closes the menu on a phone (`navigated()`).
4. Theme picker: `div.themes[role="group"][aria-label="Colour theme"]` at the foot of the side column; one button per theme from `SqThemeService.themes`, label `theme.label`, dot colour from `theme.swatch` through the custom property `--dot`, `aria-pressed` true for the current theme, class `on`. A click calls `select(theme.id)`. [Changed from PROTO: `key` becomes `id`, `theming.theme()` becomes `theming.current()`, per U-TOKENS.]
5. Top bar: when the menu is closed, `header.topbar` with an "Open the menu" button and the brand link. Keep the class name `topbar`: U-DESIGN's journey `the shell folds its menu on a phone` locates `header.topbar`. (The automation editor does not measure it: its sheet is `position: fixed; inset: 0`.)
6. Content: `div.shell-content` holds `router-outlet`; padding 16px 12px 96px on phones, 24px 32px 96px from 901px; `max-width: 1480px`; `min-width: 0`. The shared primitives style applies to `.shell-content` (done in `styles.scss`).
7. Host: `display: block; height: 100dvh`.

Nav entries (`navLinks`): `{ path: '/objects', label: 'Objects', icon: 'view_list' }`, `{ path: '/ontology', label: 'Ontology', icon: 'schema' }`, `{ path: '/automation', label: 'Automation', icon: 'bolt' }`. [Dropped from PROTO: the `/design-system` entry; U-DESIGN adds it with its route.]

Imports in `app.ts`: `BreakpointObserver` (`@angular/cdk/layout`), `RouterOutlet`, `RouterLink`, `RouterLinkActive`, `MatSidenavModule`, `MatListModule`, `MatIconModule`, `MatButtonModule`, `SqLogoMark` and `SqThemeService` from `@sequeless/ui-kit`. Remove `MatToolbarModule` and the `mat-toolbar` markup [C: main `app.ts:3,14`, `app.html:13-15`].

Styles: copy the structure of PROTO `app.scss` (mobile first, one `@media (min-width: 901px)` block). It reads only `--sq-*` tokens. Keep the file under 4 kB raw to stay under the component style warning; the 8 kB error is the gate (PROTO's is about 2.6 kB [I]).

Not carried over: the "PROTOTYPE" comments, the nav entry for the design system, any reference to `theme.key` or `sq-prototype-brand`.

Scroll position: the shell scrolls inside `mat-sidenav-content` and keeps its position across navigation. Every page component calls `scrollPageToTop()` (U-COMPONENTS) once on creation. The shell adds no router scroll handling.

## Steps

1. Rewrite `app.ts` with the imports, `navLinks`, `theming`, `mobile`, `open`, the effect and `navigated()`. Check: `app.spec.ts` cases 1-3.
2. Rewrite `app.html` (brand row, nav, picker, top bar, outlet). Check: cases 2-5.
3. Rewrite `app.scss`. Check: the production build of the shell passes the component style budget (D4: no error at 8 kB; stay under the 4 kB warning).
4. Update `app.config.spec.ts`: change the header comment so it says the shell imports only `SqLogoMark` and `SqThemeService` from the ui-kit barrel and still does not apply `provideUiKit()` at the root. Add the test below. Check: it passes.
5. Run the D4 gate. Read the build output: the initial bundle must stay under the 1 MB error, which is the gate, and under the 500 kB warning where it costs nothing (assumption 16 of the index). Check: no budget error for `initial`. See If blocked.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`; D4). No Playwright spec reads the shell frame [R]; nothing in `e2e/` changes. Say "e2e is edited by reading and not run in CI" in the PR if any e2e file changes (none is expected).

`app.spec.ts` (keep `provideRouter([])`; provide a fake `BreakpointObserver` with a `BehaviorSubject<{matches: boolean}>` so a test can flip the breakpoint; reset `sessionStorage` and `documentElement.style` after each test):
1. `should create the app` (kept).
2. `on a wide screen the sidenav is open and in side mode`: read the `MatSidenav` instance through `By.directive`.
3. `on a phone the sidenav is closed, in over mode, with the top bar shown`.
4. `the menu button opens the sidenav and a nav click closes it on a phone`.
5. `lists the Objects, Ontology and Automation links`: check the `href` values. Do not assert that other links are absent: U-DESIGN adds one and edits this spec (part second).
6. `shows five theme buttons and marks Amber pressed`.
7. `clicking a theme button selects it`: Rose becomes `aria-pressed="true"`, and `document.documentElement.dataset['brand']` is `rose`.
8. `the brand link goes to the root`.

`app.config.spec.ts`: add `does not apply provideUiKit at the root`: inject `TURTLE_EDITOR` and `GRAPH_LAYOUT` from `@sequeless/core-api` and expect both `null` (the defaults of `provideSequeless()`, `provide-sequeless.ts:98-104` [C]).

## Acceptance checks

- `git grep -n "MatToolbarModule\|mat-toolbar" -- sequeless-ui/projects/sequeless-shell/src/app`: pass exit 1. EXPECTED TO FAIL BEFORE CHANGE (main matches).
- `git grep -n "sq-logo-mark" -- sequeless-ui/projects/sequeless-shell/src/app/app.html`: pass exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -nE "theme\(\)\.key|theming\.theme|sq-prototype-brand|design-system" -- sequeless-ui/projects/sequeless-shell/src/app/app.ts sequeless-ui/projects/sequeless-shell/src/app/app.html`: pass exit 1.
- `git grep -n "provideUiKit" -- sequeless-ui/projects/sequeless-shell/src/app/app.config.ts`: pass exit 1 (still not applied).
- D2: `git grep -nI -e '"allowedHosts"' -e '"host": "0.0.0.0"' -- sequeless-ui/angular.json` exits 1.
- D4 passes; the build log shows no `initial` budget error.

## Not in this unit

- The `/design-system` nav entry and route: U-DESIGN.
- Tokens, themes, fonts, favicon, `styles.scss`: U-TOKENS.
- Per-page scroll reset: every page component calls `scrollPageToTop` once on creation; the shell adds none.
- A skip link, focus management or a dark mode: not in the judged design.
- The route table and `provideAutomationEditors` removal: U-DESIGN and U-AUTO-EDIT.

## Rollback

Revert the PR. Revert U-DESIGN first if it already merged, because it edits `app.ts` and `app.routes.ts`.

## If blocked

- The `initial` bundle exceeds the 1 MB error (or the 500 kB warning, when the fix costs nothing) because the barrel import pulls the ui-kit into the eager chunk (the lazy `design-system` route imports the same barrel): add three path mappings to `sequeless-ui/tsconfig.json` (`@sequeless/ui-kit/theme`, `@sequeless/ui-kit/components` and `@sequeless/ui-kit/design-system`, each pointing at its `index.ts`), import `SqThemeService` and `SqLogoMark` through the first two in `app.ts`, tell U-DESIGN to import the page through the third, and say so in the PR. This unit owns that file for this case only (index 5.9).
- A phone test cannot read the sidenav mode: assert the `mat-drawer-over` or `mat-drawer-side` host class instead.
- U-COMPONENTS has not merged: wait. Do not inline the SVG.
- Jsdom lacks `matchMedia`: the fake `BreakpointObserver` avoids it; do not patch `window`.
