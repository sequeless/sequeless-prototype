# U-TOKENS: design tokens, theme registry, barrels, fonts and favicon

- Repository: sequeless-prototype (`sequeless-ui`, projects `ui-kit` and `sequeless-shell`).
- Issues: `Refs #290`. The theme editor (#289) is out of scope.
- Wave: 1.
- Depends on: none.
- Can run in parallel with: every wave 1 unit (U-CORE, U-GRAPH, U-E2E, libraries, A-BOM1). It shares no file with them.

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred.
`PROTO` is commit `3020595` of the prototype branch. Read a file with `git show 3020595:<path>`.

## Goal

Main has the Sequeless token set as CSS custom properties, five colour themes held as data with Amber as the one default, a service that applies and remembers the choice, three empty barrels for the later ui-kit units, the new fonts, and a favicon in the default brand colour. Serves D11 (themes as data; contrast pairs; default is `amber`) and D4. It also keeps D1 and D2 true (no switcher, no dev-server change).

Today main has none of this: the shell `styles.scss` is the stock Material theme (39 lines), `ui-kit` has no `styles/` folder, and `public-api.ts` has 28 export lines [C].

## Owned files

`UI/` is `sequeless-ui/projects/`, `KIT/` is `UI/ui-kit/src/lib/`, `SHELL/` is `UI/sequeless-shell/src/`.

- new `UI/ui-kit/src/styles/_sequeless-theme.scss` (from PROTO, with Amber as the base, see Contract).
- new `UI/ui-kit/src/styles/_sq-components.scss`: part first. Only the empty mixin `sq-components`. U-COMPONENTS fills it (part second), then U-FORMS-KIT (part third).
- new `KIT/theme/themes.ts`, `KIT/theme/theme.service.ts`, `KIT/theme/base-colours.ts`, `KIT/theme/index.ts`, and specs `KIT/theme/themes.spec.ts`, `KIT/theme/theme-contrast.spec.ts`, `KIT/theme/theme.service.spec.ts`, `KIT/theme/theme-exports.spec.ts`.
- new `KIT/components/index.ts` and `KIT/design-system/index.ts`: empty barrels, part first. Later: U-COMPONENTS then U-FORMS-KIT own `components/index.ts`; U-DESIGN owns `design-system/index.ts`.
- edit `UI/ui-kit/src/public-api.ts` and `UI/ui-kit/src/public-api.spec.ts` (only this unit edits them, index 5.9).
- edit `SHELL/styles.scss`, `SHELL/index.html`.
- edit `UI/sequeless-shell/public/favicon.svg` (new on main; PROTO has it) [C: main has only `favicon.ico`].

Reads only: `UI/ui-kit/package.json` (`"sideEffects": false` [C]), `sequeless-ui/angular.json` (do not edit; D2), `PROTO:sequeless-ui/projects/sequeless-shell/src/styles.scss`.

## Contract

### Visual reference (PROTO files)

- `sequeless-ui/projects/ui-kit/src/styles/_sequeless-theme.scss` (209 lines): mixins `tokens` (line 16), `material-bridge` (98), `primitives` (138).
- `sequeless-ui/projects/ui-kit/src/lib/design-system/themes.ts` and `theme.service.ts`: the registry and service to rewrite into `KIT/theme/`.
- `sequeless-ui/projects/sequeless-shell/src/styles.scss`, `index.html`, `public/favicon.svg`.

### Tokens (names do not change; additions are allowed)

All 65 `--sq-*` names of `tokens` at PROTO [C]:

| Group | Names |
|---|---|
| Hues (13) | `iris-700 iris-600 iris-200 iris-100 iris-50`, `mint-700 mint-600 mint-100`, `amber-700 amber-500 amber-100`, `rose-700 rose-100` |
| Brand role (8) | `brand-700 brand-600 brand-200 brand-100 brand-50 brand-mark brand-mark-ink brand-mark-dot` |
| Accent role (3) | `accent-700 accent-600 accent-100` |
| Ink (4), line (1) | `ink-900 ink-700 ink-500 ink-300`, `line` |
| Paper (5) | `paper-0 paper-50 paper-100 paper-200 paper-300` |
| Status roles (6) | `success success-container warning warning-container danger danger-container` |
| Code (2) | `code-bg code-fg` |
| Font (3) | `font-brand font-body font-mono` |
| Text size (7) | `text-xs text-sm text-md text-h3 text-lg text-xl text-2xl` |
| Space (6) | `space-1 space-2 space-3 space-4 space-6 space-8` |
| Radius (4) | `radius-sm radius-md radius-lg radius-pill` |
| Shadow (2), focus (1) | `shadow-1 shadow-2`, `focus-ring` |

Each is written `--sq-<name>`. The `material-bridge` mixin maps 35 `--mat-sys-*` variables to them; copy it unchanged. The `primitives($scope)` mixin is copied unchanged.

### SCSS change: Amber becomes the base (decision 20)

PROTO's base is Iris and Amber is a TypeScript overlay, so two sources of truth exist [C]. In the new `_sequeless-theme.scss`, copy PROTO and set these tokens to the Amber values (everything else stays):

- `brand-700: #7a4700`, `brand-600: #9a5a00`, `brand-200: #f6cf85`, `brand-100: #fdeccb`, `brand-50: #fef7e8`.
- `brand-mark: var(--sq-amber-500)`, `brand-mark-ink: var(--sq-ink-900)`, `brand-mark-dot: #ffffff`.
- `warning: var(--sq-iris-700)`, `warning-container: var(--sq-iris-100)`.
- `paper-50: #fcfaf5`, `paper-100: #f6f1e6`, `paper-200: #eee7d8`, `paper-300: #e4dbc8`, `line: #e2d9c6`.

Rewrite the header comment (PROTO lines 1-14): remove "PROTOTYPE" and "By default Iris is the brand"; say Amber is the default, the other themes are data in `KIT/theme/themes.ts`, and there is no theme SCSS. The `tokens` mixin stays included under `html` (shell styles), so inline custom properties set on `documentElement` by the service win.

`_sq-components.scss` at this unit: `@mixin sq-components { }` with a one-line comment. [PROTO names it `components`; the index names it `sq-components`. Use the index name.]

### Theme registry (`KIT/theme/themes.ts`)

```ts
export type SqThemeToken =
  | `--sq-brand-${'700' | '600' | '200' | '100' | '50' | 'mark' | 'mark-ink' | 'mark-dot'}`
  | `--sq-accent-${'700' | '600' | '100'}`
  | `--sq-${'success' | 'warning' | 'danger'}${'' | '-container'}`
  | `--sq-paper-${'0' | '50' | '100' | '200' | '300'}`
  | `--sq-ink-${'900' | '700' | '500' | '300'}`
  | '--sq-line' | '--sq-code-bg' | '--sq-code-fg';
export interface SqTheme {
  readonly id: string;
  readonly label: string;
  readonly swatch: string;        // the picker dot (index 5.5, decision 20)
  readonly description?: string;  // PROTO calls it `note`
  readonly tokens: Readonly<Partial<Record<SqThemeToken, string>>>;
}
export const SQ_THEMES: readonly SqTheme[];   // order: amber, iris, paper, mint, rose
export const DEFAULT_THEME_ID = 'amber';
export const DEFAULT_THEME: SqTheme;          // the entry with id 'amber'
```

The five themes. `IRIS_BASE` is the object that puts back the Iris values the SCSS no longer holds, so Iris, Paper, Mint and Rose keep today's look:

```ts
const IRIS_BASE = {
  '--sq-brand-700': 'var(--sq-iris-700)', '--sq-brand-600': 'var(--sq-iris-600)',
  '--sq-brand-200': 'var(--sq-iris-200)', '--sq-brand-100': 'var(--sq-iris-100)',
  '--sq-brand-50': 'var(--sq-iris-50)', '--sq-brand-mark': 'var(--sq-iris-600)',
  '--sq-brand-mark-ink': '#ffffff', '--sq-brand-mark-dot': '#b8f2e6',
  '--sq-warning': 'var(--sq-amber-700)', '--sq-warning-container': 'var(--sq-amber-100)',
  '--sq-paper-50': '#fbfaf7', '--sq-paper-100': '#f4f2ec', '--sq-paper-200': '#ebe8e0',
  '--sq-paper-300': '#e1ddd3', '--sq-line': '#dedad1',
} as const;
```

| id | swatch | tokens |
|---|---|---|
| `amber` | `#f2a93b` | `{}` (the SCSS base). Description: "The default. Brand in deep amber, the bright amber kept for the mark. Attention moves to Iris." |
| `iris` | `#4b3fd6` | `{ ...IRIS_BASE }` |
| `paper` | `#14162b` | `{ ...IRIS_BASE, ...<PROTO paper overrides> }` |
| `mint` | `#0fa68a` | `{ ...IRIS_BASE, ...<PROTO mint overrides> }` |
| `rose` | `#a81e5f` | `{ ...IRIS_BASE, ...<PROTO rose overrides> }` |

The PROTO overrides are `themes.ts` lines 72-83 (Paper), 90-102 (Mint) and 109-122 (Rose) [C]; copy their keys and values exactly. Copy the PROTO descriptions (`note`). Rule comments of PROTO (lines 6-12) stay as the file header, reworded to "must" sentences.

`KIT/theme/base-colours.ts` exports `SQ_BASE_COLOURS: Readonly<Record<string, string>>`: every colour token above (hues, roles, ink, paper, line, code) without the `--sq-` prefix, with the Amber value or the `var(--sq-x)` alias exactly as in the SCSS. Only the specs use it. A comment says the SCSS is the source and `theme-contrast.spec.ts` checks parity.

### Theme service (`KIT/theme/theme.service.ts`)

`@Injectable({ providedIn: 'root' }) class SqThemeService`:
- `readonly themes = SQ_THEMES;`
- `readonly current: Signal<SqTheme>` (read-only view of an internal signal; PROTO calls it `theme`).
- `select(id: string): void`: unknown id selects the default. It removes the inline custom properties of the previous theme from `document.documentElement`, sets those of the next, sets `dataset['brand'] = id`, writes `sessionStorage['sq-theme']`, updates the signal.
- The constructor selects `sessionStorage['sq-theme'] ?? DEFAULT_THEME_ID`. Wrap every storage access in `try/catch` so a blocked storage never throws [I]. The legacy storage key of the prototype is not read.
- Export `const SQ_THEME_STORAGE_KEY = 'sq-theme';`.

`KIT/theme/index.ts`: `export * from './themes'; export * from './theme.service';` (not `base-colours`).

### Barrels and public API

`KIT/components/index.ts` and `KIT/design-system/index.ts` contain `export {};` and a comment naming the unit that fills them. Append to `public-api.ts` (after line 32): `export * from './lib/theme'; export * from './lib/components'; export * from './lib/design-system';`. The PROTO lines 33-42 (switcher, crumbs, landing, design-system, logo-mark, themes, theme.service, notice, page-header, change-card-frame) are not copied.

Rewrite `public-api.spec.ts`. Keep `EXPECTED_EXPORTS` (lines 27-81) as the legacy list. Import the three barrels (`import * as theme from './lib/theme'` and the two others). The exact-key test (line 84-86) becomes `expect(Object.keys(UiKitPublicApi).sort()).toEqual([...Object.keys(EXPECTED_EXPORTS), ...Object.keys(theme), ...Object.keys(components), ...Object.keys(designSystem)].sort())`. The kind test (line 88-94) stays for the legacy list. Later units add no line here; their barrel specs pin their keys.

### Shell files

- `SHELL/styles.scss`: copy PROTO (lines 1-41) with these changes: keep `@use '../../ui-kit/src/styles/sq-components' as kit;` and `@include kit.sq-components;` (index name); remove the "PROTOTYPE" comment; add `@include sq.primitives('.cdk-overlay-container');` after the `.shell-content` line, so dialogs and overlays inherit the tokens [C: FORMS-REF does this]. Keep `density: -1` and the violet and cyan palettes as in PROTO.
- `SHELL/index.html`: `<title>Sequeless</title>`, `<link rel="icon" type="image/svg+xml" href="favicon.svg" />`, the Google Fonts link for `Inter:wght@400;500;600`, `Space+Grotesk:wght@500;600;700`, `JetBrains+Mono:wght@400;500`; keep the Material Symbols link (PROTO lines 5-18). Keep `favicon.ico` on disk (unused; deleting it is not needed by a check).
- `favicon.svg`: the Amber mark: `rect` fill `#f2a93b`; path stroke `#14162b`; circles at (17, 7.5) and (7, 19.5) fill `#14162b`; middle circle fill `#ffffff`. Same geometry as PROTO (`<svg viewBox="0 0 24 24">`, `rx="6"`).

Contrast pairs the unit test checks. Colours resolve through `SQ_BASE_COLOURS` plus the theme's overrides (follow `var(--sq-x)` aliases). Values below were computed by hand-run arithmetic for the specification, [I] until the test runs:

| Pair (text on surface) | Floor | Lowest value over the five themes |
|---|---|---|
| ink-900 on paper-50; ink-900 on brand-100; ink-700 on paper-50 | 4.5 | 10.14 (ink-700 on paper-50) |
| ink-500 on paper-50 | 4.5 | 4.80 |
| brand-700 on paper-50; brand-700 on brand-100 | 4.5 | 6.61 (Amber, on brand-100) |
| brand-600 on paper-50; brand-600 on brand-100 | 4.5 | 4.70 (Amber, on brand-100) |
| paper-0 on brand-600 (primary button) | 4.5 | 5.47 |
| danger on danger-container; danger on paper-50 | 4.5 | 5.27 |
| warning on warning-container | 4.5 | 4.66 |
| paper-0 on accent-700 | 4.5 | 5.06 |
| brand-mark-ink on brand-mark | 3.0 | 6.10 |
| code-fg on code-bg | 4.5 | 14.31 |
| success on success-container; accent-700 on accent-100 | 3.0 | 4.29 |

The index (5.5, decision 32) fixes this table. There is no `on-accent` token: white on `accent-600` is 3.07:1 in Amber, Iris, Paper and Rose (Mint sets `accent-600` to Iris, about 7.0:1), so the test uses white on `accent-700` (5.06). `success` on `success-container` and `accent-700` on `accent-100` reach only 4.29 in Amber, Iris, Paper and Rose, so the test holds them to 3.0. Lifting them to 4.5 means changing `--sq-mint-700`, which is out of scope (theme editor #289); the owner question is Q9.

## Steps

1. Create `_sequeless-theme.scss` from PROTO with the Amber base and new header comment. Check: `git grep -c "^  --sq-" -- sequeless-ui/projects/ui-kit/src/styles/_sequeless-theme.scss` shows 65 token lines; D11 default is Amber.
2. Create `_sq-components.scss` with the empty `sq-components` mixin. Check: the shell build compiles the `@use`.
3. Create `KIT/theme/themes.ts`, `base-colours.ts`, `theme.service.ts`, `index.ts`. These are rewrites of the PROTO files `design-system/themes.ts` and `theme.service.ts` with these renames: `key` becomes `id`, `note` becomes `description`, `THEMES` becomes `SQ_THEMES`, `theme()` becomes `current()`, storage key `sq-prototype-brand` becomes `sq-theme`. Check: `themes.spec.ts`, `theme.service.spec.ts`.
4. Create the two empty barrels and extend `public-api.ts`. Check: `public-api.spec.ts`, `theme-exports.spec.ts`.
5. Rewrite `public-api.spec.ts` as described. Check: it passes with the barrels in place.
6. Edit `SHELL/styles.scss`, `index.html`, `favicon.svg`. Check: production build of the shell (D4); the page uses Inter and the Amber favicon.
7. Add `theme-contrast.spec.ts`. Check: all pairs pass; if one fails, adjust that theme's own colour by the smallest step and say so in the PR; never lower a floor.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`; D4). `ng test` for project `ui-kit` passes (D11). No e2e spec changes.

- `themes.spec.ts`: `has five themes in the order amber, iris, paper, mint, rose`; `DEFAULT_THEME.id is amber`; `amber overrides nothing`; `ids and labels are unique`; `every override key is a known token name`; `non-default themes override the same Iris base keys`.
- `theme-contrast.spec.ts`: one `it.each` over (theme, pair) with the table above; `SQ_BASE_COLOURS has all 42 colour tokens of the SCSS`; `SQ_BASE_COLOURS matches the SCSS text` (read the SCSS with `node:fs` from `process.cwd()` + `projects/ui-kit/src/styles/_sequeless-theme.scss`; see If blocked).
- `theme.service.spec.ts`: `starts on amber with empty storage`; `restores a stored theme and sets its inline tokens`; `select removes the previous theme's inline tokens`; `an unknown id selects amber`; `stores the id under sq-theme`; `ignores the legacy prototype storage key` (build the key in the test from two string parts, `'sq-' + 'prototype-brand'`, so the literal never appears in `sequeless-ui`; D1 forbids `sq-proto`); `sets data-brand`; `survives a throwing sessionStorage`. Reset `sessionStorage` and `documentElement.style` in `afterEach`.
- `theme-exports.spec.ts`: `exports exactly SQ_THEMES, DEFAULT_THEME, DEFAULT_THEME_ID, SQ_THEME_STORAGE_KEY, SqThemeService`.
- `public-api.spec.ts`: rewritten as described.

## Acceptance checks

- `git grep -n "sq-prototype-brand\|prototype-switcher" -- sequeless-ui` : pass exit 1. Fail exit 0 (D1 leak).
- `git grep -nE "\"allowedHosts\"|\"host\": \"0.0.0.0\"" -- sequeless-ui/angular.json`: pass exit 1 (D2).
- `git grep -n "DEFAULT_THEME_ID = 'amber'" -- sequeless-ui/projects/ui-kit/src/lib/theme`: pass exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- `git ls-files sequeless-ui/projects/ui-kit/src/lib/theme sequeless-ui/projects/ui-kit/src/lib/components/index.ts sequeless-ui/projects/ui-kit/src/lib/design-system/index.ts`: pass lists the new files. EXPECTED TO FAIL BEFORE CHANGE.
- `ng test ui-kit` exits 0 (D11).

## Not in this unit

- Any component or class: U-COMPONENTS (components, classes), U-FORMS-KIT (form classes and components), U-DESIGN (the page).
- The shell frame, theme picker and nav: U-SHELL.
- A theme editor (#289) and `localStorage` persistence (Section 8 item 5).
- The unused `favicon.ico`.

## Rollback

Revert the PR. No published artifact. Later units that import the barrels must be reverted first.

## If blocked

- The parity test cannot read the SCSS (the runner's working directory differs): drop only that one `it`, keep the comment in `base-colours.ts`, and say so in the PR. Do not skip the contrast tests.
- A contrast pair fails for a theme: change that theme's overlay colour by the smallest step that passes; record the new value in the PR.
- The shell build reports a component style over the 8 kB error or an initial bundle over the 1 MB error because of the barrel: leave `angular.json` alone (D2) and tell the reviewer in the PR; the shell import is U-SHELL's concern.
- `export {};` barrels trip lint: add `// eslint-disable-next-line` for the one rule and say why.
