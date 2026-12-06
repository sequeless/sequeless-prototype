# U-ONT-LAND: ontology landing page

- Repository: sequeless-prototype (`sequeless-ui`, project `ontology`).
- Issues: `Refs #290`.
- Wave: 5.
- Depends on: U-ONT-SHARED (`SqChangeCard`); U-CORE (`ObjectsClient` as extended, the models); U-COMPONENTS (`SqPageHeader`, `sq-landing-grid`, `sq-landing-card`, `.sq-card`, `.sq-badge`, `.sq-stats` classes).
- Can run in parallel with: U-TYPE, U-PICKER.

Nothing was run while specifying this unit: no build, test, server or browser. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

`/ontology` shows the overview of the prototype (landing A) on real data: the types as cards in their hierarchy, each with what it is a kind of, its field count, its state machine and its object count, and named ways into the type editor, the automation editor and the objects list; below, two cards for "All statements" and "Edit as Turtle". The class `SqOntologyTypeList` and its route stay. The old Material list and its toolbar are gone. Serves D4.

## Owned files

Paths start at `sequeless-ui/projects/ontology/src/lib/`.

- `type-list/type-list.ts`: edit (rewritten in place; class `SqOntologyTypeList`, selector `sq-ontology-type-list` kept).
- `type-list/type-list.spec.ts`: edit (rewritten).

Reads only: `ontology.routes.ts` and `ontology.routes.spec.ts` (nobody edits the route; decision 1); `shared/change-card.ts`; `UI/ui-kit/src/lib/components/` as merged; `UI/rdf/src/lib/projections.ts` (`readClasses`, `readProperties`, `readStateMachine`); `UI/core-api/src/lib/clients/objects-client.ts`.

## Contract

Visual and behaviour reference: `git show 3020595:sequeless-ui/projects/ontology/src/lib/prototype/ontology-landing-prototype.ts` (256 lines). The class `ProtoOntologyLanding` (`:44-237`) is the winner. The host `SqOntologyLandingPrototype` (`:239-256`) is the switcher and is dropped.

Behaviours to keep, one by one (line numbers in that file):

1. Header: `sq-page-header` with title "Ontology" and the lead "Define the kinds of object your organisation works with: their fields, how they relate, and the rules they follow." No crumbs (`:49`).
2. The change card, `<sq-change-card />`, under the header (`:50`).
3. Section "Types" with the sentence "N types. A type placed under another is a kind of it and has all its fields." (`:53-54`).
4. Cards in hierarchy (`:161-214`): depth first, each type followed by the types that are directly a kind of it; a sub-type is set in from its super-type by `--depth` (`:57,138`); a card with `depth > 0` has a rule on its left (`:139`). Only direct super-types count (`direct()`, `:181-184`): Task is under Work Item, not also under Deliverable. Siblings sort by label (`:187`). A type is placed once (`placed`, `:189`). Roots are placed first, then any leftover (`:211-212`).
5. Card content: the title links to `/ontology/<name>`; the API name in a code span; an "abstract" badge with the title "No objects of this type can be created, only of the types under it." (`:58-63`). Then "A kind of A, B." with links, or "A type of its own." (`:65-73`). For an abstract type: "Abstract: a shared set of fields; objects are created from the N types under it." (`:74-76`).
6. Stats (`:78-93`): "Fields" is own plus inherited, with the split "N own, M inherited" or "all its own"; "State machine" shows the state count or "none" (`readStateMachine(store, iri)?.states.length`); "Objects" appears only for a type that is not abstract.
7. Ways in (`:94-112`), each a row with a title and a sentence: "Fields and settings" to `/ontology/<name>` (`data-way="fields"`); for a type that is not abstract also "Rules" to `/automation/<name>` (`data-way="rules"`) and "Objects" to `/objects/<name>` (`data-way="objects"`).
8. Section "The whole schema" (`:117-128`) with two cards: "All statements" to `/ontology/raw` (`data-way="statements"`) and "Edit as Turtle" to `/ontology/raw` with query `view=code` (`data-way="turtle"`). The prototype used `variant=A` here (`:124`); the contract of index 5.7 is `?view=code`.
9. While the session has no store, say "Loading the ontology…", or "The ontology could not be read." when `session.loadError()` is set (`:129-131`).
10. Types come from the ontology session, so unsaved edits show (`:6-8,162-166`). Only the object counts come from the API.

Data:

- Types, hierarchy, field counts, state counts: `OntologySession.store()` through `readClasses`, `readProperties`, `readStateMachine`. Recompute on `session.revision()` [C: `:163`].
- Object count per type that is not abstract: one call each, `ObjectsClient.browse(name, { page: 0, size: 1, sort: [], facets: [], filters: [] })`, value `totalItems` [C: `:231`; method on main at `UI/core-api/src/lib/clients/objects-client.ts:25`]. Each name is asked once (`asked` set). A failure shows "not available" because a type that exists only as an unsaved edit has no objects (`:228-236`). While waiting, show "…" (`:90`). The API knows nothing of unsaved edits.
- Mock or faked: nothing. The prototype does not fake data on this page.
- Replaces: `PROTO_LANDING_STYLES` (the CSS string in the prototype switcher folder) by U-COMPONENTS parts. `sq-landing-grid` holds the cards. `sq-landing-card` takes `title` (required) and `link` (string or command array, no query parameters) and has a slot `[sqCardBadge]`; use `link` `['/ontology', name]` and put the abstract badge in the slot. The rows of the prototype map to the global classes `.sq-line`, `.sq-stats` and `.sq-ways` that U-COMPONENTS adds. The Turtle card needs a query parameter, so give it no `link` and use a body link with `[queryParams]="{ view: 'code' }"`. Read `UI/ui-kit/src/lib/components/landing.ts` as merged before you start.
- Dropped: `SqPrototypeSwitcher`, `injectVariant`, `VARIANTS`, the `?variant=current` branch, `TypesClient.list()` as the source of types, the "Raw Turtle" link, the `.sq-ontology-toolbar` wrapper, `mat-nav-list`, the `.sq-type-label` span.

Behaviour of main that must survive: the page refetches when `session.importRevision()` changes (old `type-list.ts:50-62`). New rule: on each import, forget the asked names and counts and ask again, so a type that was an unsaved edit gets its real count.

## Steps

1. Rewrite `type-list/type-list.ts`: keep the class name, selector and `ngOnInit` calling `session.ensureLoaded()`. Move the card model and `cards` computed from the prototype (`:27-38`, `:161-214`). Check: the spec cases on hierarchy.
2. Template: header, change card, the type cards, the whole-schema cards, using `sq-landing-grid` and `sq-landing-card`. Keep `data-type` on the card element and the `data-way` attributes. Check: spec cases on links.
3. Counts: port `count()` (`:228-236`); add the effect on `session.importRevision()` that clears `asked` and `counts` (skip the first run, as the old file did). Check: spec case "asks again after an import".
4. Replace the `variant=A` query by `view=code` in the Turtle card. Check: spec case "turtle card links to code view".
5. Remove the imports of Material and `TypesClient`. Check: `git grep -n "@angular/material\|TypesClient" -- sequeless-ui/projects/ontology/src/lib/type-list` exits 1.
6. Call `scrollPageToTop()` (from `@sequeless/ui-kit`) once when the page is created, as the other page units do. Check: spec case "scrolls to top on creation".
7. Rewrite the spec (below). Check: gate command.

## Tests required

`type-list/type-list.spec.ts` is rewritten; the old contract comment ("lists every type from `TypesClient.list()`", "Raw Turtle link") no longer holds. Use a real `OntologySession` with an `OntologyClient` stub that provides both `load: () => of(TTL)` and `getWithEtag: () => of({ turtle: TTL, etag: null })` (ruling: every unit that writes a stub provides both), `provideRouter([])`, and an `ObjectsClient` stub. Add an inline Turtle with an abstract `WorkItem`, `Task` and `Project` below it, one state machine on `Task`.

Cases:

- "shows the header, the change card and the section titles".
- "places a sub-type under its super-type and indents it by depth".
- "shows only the direct super-type in 'A kind of'".
- "counts own and inherited fields".
- "shows the state count or 'none'".
- "an abstract type has a badge, no Objects stat and no Rules or Objects way".
- "asks for the object count once per concrete type and shows 'not available' when the request fails".
- "asks again after the import revision changes".
- "links each way to the editor, the automation page and the objects page".
- "the statements card links to /ontology/raw and the turtle card adds view=code".
- "says it is loading, and says it could not read the ontology when the session has an error".

Existing specs that change: only this one. `ontology.routes.spec.ts` keeps its first test ("lands '' on the type list") because the class is unchanged; U-TYPE edits the other tests of that file. E2E: `sequeless-ui/e2e/deep-link-ontology.spec.ts` (created by U-E2E from the old `deep-link.spec.ts`) locates `.sq-ontology-toolbar` (line 8), which no longer exists after this unit. U-E2E splits that file and U-TYPE owns the edit to `e2e/deep-link-ontology.spec.ts`; write the missing selector in the PR body. U-TYPE changes it to `[data-way="statements"]`; both units are wave 5 with no order, and the e2e file is not run in CI, so either may merge first. E2E is edited by reading and is not run in CI. Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`).

## Acceptance checks

- `git grep -n "sq-ontology-toolbar" -- sequeless-ui/projects`. Pass: exit 1. Fail: exit 0. EXPECTED TO FAIL BEFORE CHANGE (the old template carries the class). Search `projects` only; the e2e file still names it until U-TYPE edits it.
- `git grep -n "data-way=" -- sequeless-ui/projects/ontology/src/lib/type-list/type-list.ts`. Pass: five matches (`fields`, `rules`, `objects`, `statements`, `turtle`). EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -nIE "sq-proto|Proto[A-Z]|PROTO_LANDING_STYLES|[?&]variant=" -- sequeless-ui/projects/ontology/src/lib/type-list`. Pass: exit 1.
- D4: `npm run ci:ui` from the repository root exits 0.

## Not in this unit

- Type editor, statements editor, Edit as Turtle: U-TYPE, U-TURTLE. Until U-TURTLE merges, `/ontology/raw?view=code` opens the old raw page, which ignores `view`. That is harmless (rule R1).
- The same landing for objects and automation: U-OBJ-LAND, U-AUTO-LAND.
- A search box (the prototype leaves it out on purpose, `:8`).
- Per-type counts of unsaved types; the API cannot know them.

## Rollback

Revert the PR. The class, selector and route are unchanged, so the old page comes back whole.

## If blocked

- `sq-landing-card` does not fit a card with a "ways" list: use `sq-landing-grid` for the layout and a plain `<article class="sq-card">` for the cards, and say so in the PR.
- `ObjectsClient.browse` changed signature in U-CORE: pass the new optional arguments as omitted; the first four fields stay as above.
- The hierarchy has a cycle in a test ontology: `placed` already stops it; do not add more handling.
