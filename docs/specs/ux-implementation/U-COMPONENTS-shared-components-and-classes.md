# U-COMPONENTS: shared ui-kit components and component classes

- Repository: sequeless-prototype (`sequeless-ui`, project `ui-kit`).
- Issues: `Refs #290`.
- Wave: 2.
- Depends on: U-TOKENS (it creates the empty barrel `KIT/components/index.ts`, the empty `sq-components` mixin and the token names the styles read).
- Can run in parallel with: U-GRAPH, U-CORE, U-E2E. U-SHELL, U-FORMS-KIT, U-OBJ-LAND and U-AUTO-LAND wait for this unit.

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred.
`PROTO` is commit `3020595` of the prototype branch. Read a file with `git show 3020595:<path>`. `KIT/` is `sequeless-ui/projects/ui-kit/src/lib/`.

## Goal

The pieces that the judged pages draw more than once exist on main in `@sequeless/ui-kit`: five components, one function, the breadcrumb, the landing grid and card, and the global component classes. Later page units use them and write no copy of their own. The prototype switcher and its helpers do not come across. Serves D4 and D1. D11 is not affected.

## Owned files

- new `KIT/components/notice.ts`, `page-header.ts`, `change-card-frame.ts`, `breadcrumbs.ts`, `landing.ts` (holds `SqLandingGrid` and `SqLandingCard`), `logo-mark.ts`, `scroll-page-to-top.ts`, and one spec each: `notice.spec.ts`, `page-header.spec.ts`, `change-card-frame.spec.ts`, `breadcrumbs.spec.ts`, `landing.spec.ts`, `logo-mark.spec.ts`, `scroll-page-to-top.spec.ts`.
- new `KIT/components/components-exports.spec.ts` (part first; U-FORMS-KIT adds its keys as part second).
- edit `KIT/components/index.ts` (part second; U-TOKENS made it empty; U-FORMS-KIT adds `field` and `dialog` as part third).
- edit `sequeless-ui/projects/ui-kit/src/styles/_sq-components.scss` (part second: every family below except the form and dialog rules that U-FORMS-KIT adds as part third).

Not owned, do not edit: `field.ts`, `dialog.ts`, `public-api.ts`, `public-api.spec.ts` (U-TOKENS), `KIT/design-system/**` (U-DESIGN).
Reads only: `PROTO` files below, `KIT/theme/**` and `_sequeless-theme.scss` (from U-TOKENS).

## Contract

### Visual reference (PROTO)

`sequeless-ui/projects/ui-kit/src/lib/components/{notice,page-header,change-card-frame}.ts`; `.../lib/design-system/logo-mark.ts`; `.../lib/prototype-switcher/prototype-crumbs.ts` (crumbs, `landingCrumb`, `scrollPageToTop`) and `prototype-landing.ts` (`PROTO_LANDING_STYLES`); `.../styles/_sq-components.scss` (241 lines, mixin `components` at line 7) [C]. The living reference is the "Components" part of the design-system page (U-DESIGN).

### Components (rewrite, do not promote; drop every "PROTOTYPE" comment)

| Selector, class | Inputs and slots | Behaviour to keep |
|---|---|---|
| `sq-notice`, `SqNotice` | `kind` (`'info' \| 'attention' \| 'success' \| 'error'`, default `info`), `title`, `summary`; slot `[sqNoticeActions]` | host class `k-<kind>`; role `alert` for `error`, else `note`; with `summary` the projected text folds behind a "more" button below 901px (`aria-expanded`). Export `type SqNoticeKind`. |
| `sq-page-header`, `SqPageHeader` | `title` (required), `lead`, `crumbs: readonly SqCrumb[]`; slots `[sqTitleExtra]`, `[sqActions]`, default | `h1.sq-h1`; breadcrumb above it when `crumbs` is non-empty; `lead` as `p.lead`. A view switch is a `.sq-seg` inside `[sqActions]`, as PROTO's raw and automation pages do [C]; there is no extra input. |
| `sq-change-card-frame`, `SqChangeCardFrame` | `dirty`, `pending`, `note`; default slot for the buttons | `strong[data-change-status]` shows `pending` when dirty, else "No pending changes"; host class `dirty`. |
| `sq-breadcrumbs`, `SqBreadcrumbs` | `crumbs` (required) | `nav[aria-label="Breadcrumb"]`; links for all but the last; the last has `aria-current="page"` and is cut with an ellipsis; one line, never wraps. |
| `sq-landing-grid`, `SqLandingGrid` | none; default slot | one column, gap 12px; from 901px `repeat(auto-fill, minmax(320px, 1fr))`, gap 16px. |
| `sq-landing-card`, `SqLandingCard` | `title` (required), `link: string \| unknown[] \| null` (default null; no query parameters); slots `[sqCardBadge]`, default (the page units put `dl.sq-stats`, `ul.sq-tags`, `ul.sq-ways` and `div.sq-actions` in the default slot) | `article.sq-card` (flex column, gap 12px); `h3.sq-h3` holds an `a[routerLink]` when `link` is set. |
| `sq-logo-mark`, `SqLogoMark` | none | the SVG of PROTO; reads `--sq-brand-mark`, `-ink`, `-dot`; 30px square. |
| `scrollPageToTop(): void` | none | scrolls `mat-sidenav-content` to the top. Guard: do nothing when the element or its `scrollTo` method is missing (jsdom has none) [I]. |

`export interface SqCrumb { label: string; link?: string | unknown[]; queryParams?: Record<string, string> }` lives in `breadcrumbs.ts` (index 5.6). `queryParams` is used with a string or array `link`; U-OBJ-1's "back to results" crumb carries the saved query through it (decision 33). No `UrlTree` link.

Rebuilt for real: breadcrumbs (`SqPrototypeCrumbs` and `landingCrumb` become `SqBreadcrumbs` and plain `{label: 'Objects', link: '/objects'}` entries; PROTO's `queryParams` stays as the optional member above; PROTO's `UrlTree` link is dropped because no crumb used it [C]), landing grid and card (replace `PROTO_LANDING_STYLES`), `scrollPageToTop`. Dropped, never to reach main: `SqPrototypeSwitcher`, `PrototypeVariant`, `ORIGINAL_VARIANT`, `resolveVariant`, `variantParam`, `injectVariant`, `landingCrumb`, `PrototypeCrumb`, `SqPrototypeCrumbs`, `PROTO_LANDING_STYLES`. The `mock` notice kind, its `tag` input and `.sq-badge.mock` are dropped too (index 5.6): they mark made-up or browser-joined data, which main never has.

Every page component calls `scrollPageToTop()` once on creation; each page unit says so. This unit adds no caller.

### Class families in `_sq-components.scss`

Rename the mixin `components` to `sq-components` (index name, set up by U-TOKENS) and fill it with PROTO lines 8-240, with these changes: remove the `.sq-badge.mock` rule (PROTO line 79 and its comment line 78); keep PROTO lines 132-148 (the older `.sq-field` and `.sq-check` rules) as they are, because U-FORMS-KIT extends them; keep comments short and without "PROTOTYPE". Families, with PROTO line ranges [C]:

- Text 8-23: `.sq-h1 .sq-h2 .sq-h3 .sq-label .sq-hint .sq-link`.
- Card 25-30: `.sq-card` (`.quiet`, `.flush`), `a.sq-card`.
- Buttons 32-67: `.sq-btn` (`.primary .quiet .danger .icon .sm .block`), `.sq-actions`, `.sq-back`, `.sq-sheet-head`.
- Badges 69-77: `.sq-badge` (`.state .accent .brand .attention .danger .outline`).
- Stats and key/value 81-97: `.sq-stats`, `.sq-kv` (`.rows`).
- Pills, tabs, segmented 99-117: `.sq-pills .sq-pill .sq-tabs .sq-seg` (with `.on`).
- Menu 119-130: `.sq-menu .sq-pop`.
- Form fields 132-148: `.sq-field .sq-field-label .sq-input .sq-check` (`.boxed`).
- Table 150-159: `.sq-table-wrap .sq-table` (`.num .pick .on`).
- List 161-168: `.sq-list` (`.quiet`).
- Empty and pager 170-181: `.sq-empty .sq-pager`.
- Code 183-188: `.sq-code` (`.bare`), `.sq-pre`.
- Chips 190-196: `.sq-chips .sq-chip`.
- Disclosure 198-203: `.sq-more`.
- Material button bridge 205-240: the `html { --mat-button-* }` blocks.
- New, from `PROTO_LANDING_STYLES`: `.sq-line` (with `.dim`), `.sq-tags`, `.sq-ways` (rows: `a` as a two-column grid with `strong`, `span`, `i`), and the rules `sq-landing-card .sq-actions { margin-top: auto }` and `sq-landing-card .sq-actions .primary { flex: 1 1 auto }`. Values come from PROTO `prototype-landing.ts` lines 13-28 [C]. Index 5.6: class names stay as at PROTO except these three, which are prefixed because the rules are global (PROTO `.line`, `.tags`, `.ways`); U-AUTO-LAND already uses the new names.

Everything reads `--sq-*` role tokens and the 4/8/12/16/24 space scale. The 901px breakpoint is the one wide rule.

## Steps

1. Create the seven component files from the table. Check: each spec below passes; selectors start with `sq-` (ui-kit lint rule).
2. Write `KIT/components/index.ts` (part second): `export * from` each of the seven files. Check: `components-exports.spec.ts`.
3. Fill `sq-components` from PROTO as described, remove `.sq-badge.mock`, add the landing family. Check: the shell production build compiles the SCSS (D4). `git grep -n "mock" -- sequeless-ui/projects/ui-kit/src/styles` returns nothing.
4. Write the specs.
5. Confirm no import of `prototype-switcher`: `git grep -n "prototype" -- sequeless-ui/projects/ui-kit/src/lib/components`. Check: no output.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`; D4). No Playwright change.

- `notice.spec.ts`: `renders the title and projected text`; `sets role alert only for error`; `adds the k- class for each kind`; `folds the rest behind more when summary is set`; `more toggles aria-expanded`.
- `page-header.spec.ts`: `renders the title as an h1`; `shows the lead only when given`; `projects sqActions and sqTitleExtra`; `renders breadcrumbs only when crumbs are given`.
- `change-card-frame.spec.ts`: `shows No pending changes when clean`; `shows the pending text and the dirty class when dirty`; `projects buttons`.
- `breadcrumbs.spec.ts` (provide `provideRouter([])`): `links all but the last`; `marks the last with aria-current`; `renders a separator between crumbs`; `accepts a command array as link`; `passes queryParams to the link`.
- Page units (U-OBJ-LAND, U-ONT-LAND, U-AUTO-LAND, U-OBJ-1, U-RES-1, U-FORMS-ONT) use only the inputs and slots in the table above: `sq-page-header` (`title`, `lead`, `crumbs`, `sqActions`, `sqTitleExtra`), `sq-notice` (`kind`, `title`, `summary`, `sqNoticeActions`), `sq-change-card-frame` (`dirty`, `pending`, `note`), `sq-landing-grid`, `sq-landing-card`. If a page unit needs another input, it works around it and says so (R3).
- `landing.spec.ts`: `grid projects its cards`; `card title links when link is set`; `card title is plain text without link`; `card projects badge and body`.
- `logo-mark.spec.ts`: `renders an svg with three circles and the brand-mark fill`.
- `scroll-page-to-top.spec.ts`: `scrolls mat-sidenav-content to the top`; `does nothing when the element is missing`; `does nothing when scrollTo is missing`.
- `components-exports.spec.ts`: `exports exactly SqNotice, SqPageHeader, SqChangeCardFrame, SqBreadcrumbs, SqLandingGrid, SqLandingCard, SqLogoMark, scrollPageToTop` (`Object.keys` of the barrel, sorted, equals the list; type-only exports are not keys). U-FORMS-KIT appends its keys.
- `public-api.spec.ts` is U-TOKENS's and needs no edit: it reads the barrel keys.

## Acceptance checks

- `git grep -nE "SqPrototype|PROTO_LANDING|landingCrumb|injectVariant" -- sequeless-ui/projects/ui-kit`: pass exit 1, no output. Fail exit 0.
- `git grep -c "sq-landing-grid" -- sequeless-ui/projects/ui-kit/src/lib/components/landing.ts`: pass 1 or more. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "^  .sq-btn {" -- sequeless-ui/projects/ui-kit/src/styles/_sq-components.scss`: pass exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- D1 command from the index: pass exit 1.
- D4 passes. Fail: any non-zero exit.

## Not in this unit

- `sq-field`, `sq-dialog`, `SqConfirmDialog`, `openConfirm`, the form and dialog classes, `.sq-form*`, `.sq-duration`, `.sq-multi`: U-FORMS-KIT.
- The design-system page that shows these: U-DESIGN. Theme registry: U-TOKENS. Shell nav and the theme picker: U-SHELL.
- The landing pages themselves (they use `sq-landing-grid`): U-OBJ-LAND, U-ONT-LAND, U-AUTO-LAND.
- Deleting the old `mat-*` markup in pages: the page units.

## Rollback

Revert the PR. No published artifact. Revert later units first if they already import these names.

## If blocked

- A page spec author already used `kind="mock"`: keep the kind out; the page unit should use `attention` or `info`. Do not re-add it.
- `sq-landing-card` styles exceed the 4 kB warning: they should not (the gate is the 8 kB error); if the rows do not fit the card, move them to the global families above (already done for `.sq-ways`).
- U-TOKENS has not merged: stop; the barrel and mixin do not exist yet.
- Lint rejects the empty-slot selectors: use attribute selectors exactly as in PROTO (`select="[sqActions]"`).
