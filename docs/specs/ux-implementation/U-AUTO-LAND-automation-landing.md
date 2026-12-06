# U-AUTO-LAND: Automation landing page

- Repository: sequeless-prototype (`sequeless-ui`).
- Issues: `Refs #290`. The PR body starts with `Unit: U-AUTO-LAND`.
- Wave: 3.
- Depends on: U-COMPONENTS (`sq-page-header`, `sq-landing-grid`, `sq-landing-card`, and the classes `.sq-badge`, `.sq-stats`, `.sq-line`, `.sq-tags`, `.sq-actions`, `.sq-btn` from `U-COMPONENTS-shared-components-and-classes.md`), U-CORE (model types only; this unit calls only `TypesClient.list` and `describe`, which exist today).
- Can run in parallel with: U-OBJ-LAND, U-ONT-LAND, U-ONT-SHARED, U-FORMS-KIT.

Nothing was run while specifying: no build, test, server or `ng`. Labels: `[C]` file opened, `[R]` explorer report, `[I]` inferred.

## Goal

`/automation` shows one card per concrete type that has a state machine, then a quieter group for types without one, under a page header. The landing page has no crumb (decision 33; inner pages carry crumbs back to it). The component class stays `SqAutomationTypeList` (selector `sq-automation-type-list`) in the same file, and the route `{ path: '', component: SqAutomationTypeList }` stays untouched [C: `automation.routes.ts:8`]. All data is real: `GET /api/types` and one `GET /api/types/{type}` per type. Nothing is invented: the demo card for `Task` is dropped. Done checks served: D1, D4.

## Owned files

- `sequeless-ui/projects/automation/src/lib/state-machine-view/type-list.ts`: edit (rewrite in place).
- `sequeless-ui/projects/automation/src/lib/state-machine-view/type-list.spec.ts`: edit (rewrite).

Reads only: `automation.routes.ts` and `automation.routes.spec.ts` (U-AUTO-EDIT owns the spec; its `''` test keeps working because `list` returns `[]` there), the ui-kit components barrel (`KIT/components/index.ts`), `UI/core-api/src/public-api.ts`.

## Contract

### Visual reference

`git show 3020595:sequeless-ui/projects/automation/src/lib/prototype/automation-landing-prototype.ts`. Use class `ProtoAutomationLanding` (lines 36-166) as the model. Ignore `SqAutomationLandingPrototype` (lines 168-185): it is the switcher host. The shared layout string `PROTO_LANDING_STYLES` is replaced by `sq-landing-grid` and `sq-landing-card` from U-COMPONENTS (index 5.6). Inputs, as U-COMPONENTS fixes them [C: unit file]: `sq-landing-grid` has no input and projects its cards. `sq-landing-card` takes `title` (required) and `link` (`string | unknown[] | null`); it has the slot `[sqCardBadge]` and a default slot, and renders `h3.sq-h3` with the link around the title. So the card title and link are inputs, not markup in this unit. Put the badge in `[sqCardBadge]`, and the stats, strip, sentence and button in the default slot with the classes `.sq-stats`, `.sq-tags`, `.sq-line`, `.sq-actions`. Read the merged `KIT/components/landing.ts` before writing.

### Behaviours to keep

| # | Behaviour | Prototype lines | Real source |
|---|---|---|---|
| 1 | Header: title "Automation" and the lead sentence "The rules that move an object from one state to the next ... Pick a type to read and edit its rules." No `crumbs`. | `:41` | static copy |
| 2 | Load the type list, drop abstract types, sort by label, then `describe` every type in parallel. | `:136-140` | `TypesClient.list()`, `TypesClient.describe(name)` |
| 3 | A card for each type whose `stateMachine` is not null: `title` the label, `link` `['/automation', name]`, badge "state machine" in `[sqCardBadge]`, stats States, Transitions, By a person, Automatic. | `:43-55` | `stateMachine.states.length`, `transitions.length`, count of `trigger === 'USER_ACTION'`, the rest |
| 4 | States strip in order with arrows between; the initial state marked and titled "Where a new object starts". | `:56-63,151` | `states` sorted by `displayOrder`; initial when `state.name === stateMachine.initialState` |
| 5 | Line "New objects start in X." plus "N of the M transitions have a condition." or "No transition has a condition." (singular "has" for one). | `:64-67,132-134` | `transitions[].hasGuard` |
| 6 | Primary button "Open rules" to the same link. | `:68-70` | none |
| 7 | Empty state "No type has a state machine yet." | `:73-75` | none |
| 8 | Section "Types without rules" with a hint and quiet cards (label and "No state machine."), shown only when such types exist. | `:77-107` | descriptors with `stateMachine === null` |
| 9 | Loading text, and a failure text. | `:108-110` | see "Changes" |

### Changes from the prototype

- Dropped: `DEMO_TYPE`, the "demo rules" badge and the Task card text (`:23-24,89-100`). No type is special.
- The hint in the "without rules" section links "Edit as Turtle" to `/ontology/raw` with `queryParams: { view: 'code' }` (decision 17). The prototype used `variant: 'A'` (`:82`). Until U-TURTLE lands, the page ignores the parameter, which is harmless.
- A failed `list()` shows `<sq-problem-banner [problems]="error">`, as main does [C: `type-list.ts:15-16`], not a bare sentence.
- A failed `describe` for one type must not hide the others. Use per-type error handling: that type shows as a quiet card in the "Types without rules" group, with "Could not be read." instead of "No state machine."
- The word "rules" in titles and buttons stays: it is the judged user-facing copy. The GLOSSARY term is Behaviour; the page text is not changed for it.

## Steps

1. Rewrite `type-list.ts`. Call `scrollPageToTop()` (U-COMPONENTS) when the page is created. Use the template of behaviours 1 to 9, `ChangeDetectionStrategy.OnPush`, signals `cards`, `without`, `failed`, `error`, `loaded`, and a private `load()` as in `:136-166` with per-type `catch`. Check: spec cases 1 to 6.
2. Remove `MatListModule` and `mat-nav-list` from the file [C: `type-list.ts:2,20`]. Check: `git grep -n "@angular/material" -- sequeless-ui/projects/automation/src/lib/state-machine-view/type-list.ts` exits 1.
3. Keep every style small: the component only adds what the shared set lacks (the strip, the arrow). Check: the production build shows no component-style error for this file (error at 8 kB; stay under the 4 kB warning where it costs nothing; `angular.json:48-50`).
4. Rewrite `type-list.spec.ts`; keep the contract comment [AUT-TYPELIST] and update it to the new behaviours. Check: gate below.

## Tests required

Changed file: `type-list.spec.ts` (path above). The old cases are kept in spirit: `a[data-type]` links to `./{name}`, empty message, problem banner. Case names:

1. `lists types with a state machine as cards, sorted by label`: asserts `a[data-type]` order and `href` ending in the type name; abstract types absent.
2. `shows states, transition counts and the initial state`: for a fixture with 3 states, 4 transitions (2 user, 2 automatic, 1 guarded) asserts the four stat values, the strip order, the marked initial state and the sentence "1 of the 4 transitions has a condition."
3. `says when no transition has a condition`.
4. `lists types without a state machine under "Types without rules"`, with the Turtle link `href` ending `view=code`.
5. `says so when no type has a state machine`.
6. `shows a problem banner when the type list fails`.
7. `keeps the other cards when one describe fails`.

The test providers are `provideRouter([])`, `provideNoopAnimations()` and a stub `TypesClient` with `list` and `describe`, as in the current spec [C: `type-list.spec.ts:23-27`]. Add the describe stub.

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E: no Playwright spec touches `/automation` [C]; none is edited.

## Acceptance checks

1. `git grep -nE "DEMO_TYPE|demo rules|variant" -- sequeless-ui/projects/automation/src/lib/state-machine-view/type-list.ts` exits 1. EXPECTED TO PASS BEFORE AND AFTER; it guards the port.
2. `git grep -n "sq-landing-grid" -- sequeless-ui/projects/automation/src/lib/state-machine-view/type-list.ts` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "mat-nav-list" -- sequeless-ui/projects/automation` exits 1. EXPECTED TO FAIL BEFORE CHANGE.
4. D1 command from the index exits 1.
5. D4 gate exits 0.

## Not in this unit

- The editor page and its reading view: U-AUTO-EDIT.
- Run counts and waiting counts on the cards: not in the prototype; U-AUTO-RUNS shows them on the editor page only.
- A button to create a state machine: types get one through "Edit as Turtle" (decision 17).
- The shared card components themselves: U-COMPONENTS.

## Rollback

Revert the PR. Nothing is published.

## If blocked

- `sq-landing-card` has other inputs than listed: follow the merged `KIT/components/landing.ts` and say so in the PR.
- `describe` for one type is slow: leave it parallel; do not add caching.
