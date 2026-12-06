# U-OBJ-LAND: objects landing page (card overview)

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #290
- Wave: 3
- Depends on: U-COMPONENTS (`sq-page-header`, `sq-landing-grid`, `sq-landing-card`, CSS families); U-CORE (typed `TypesClient` and `ObjectsClient`)
- Can run in parallel with: U-ONT-LAND, U-AUTO-LAND, U-ONT-SHARED, U-FORMS-KIT

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

`/objects` shows one card per concrete type, with an object count, a one-line breakdown by the first facet and the actions Browse and New.
The class `SqTypeList` stays in `objects/src/lib/type-list/type-list.ts` and the route is unchanged (decision 1).
No Material list, no `?variant=`, no switcher. The page needs no new API.

## Owned files

Edit: `UI/objects/src/lib/type-list/type-list.ts` (rewritten in place) and `UI/objects/src/lib/type-list/type-list.spec.ts` (rewritten, 4 tests today [C]).
No new files and no deletions. `objects.routes.ts` and its spec are untouched; they pin `SqTypeList` at `''` [C].

Reads only: `objects/src/lib/objects.routes.ts`, `KIT/components/*` (U-COMPONENTS), `UI/core-api/**`.

## Contract

Visual reference: `git show 3020595:sequeless-ui/projects/objects/src/lib/type-list/prototype/objects-landing-prototype.ts` (146 lines).
Real class to rewrite: `SqTypeList` in `type-list/type-list.ts` (44 lines on main, a `mat-nav-list` of links [C]).

Behaviours to keep, with the prototype line numbers and their data source:
1. Header: title "Objects" and a one-sentence lead (prototype :37). No data. Use `sq-page-header`; it has no crumbs on this page, as in the prototype.
2. One card per concrete type, sorted by label (:104-106). Source: `TypesClient.list()` (`GET /api/types`) [C], filter `!abstract`. Unchanged API. Card title links to `['/objects', name]`.
3. Object count per card (:45-50, :116-119, "…" while loading, "not available" on failure). Source: `ObjectsClient.browse(name, {page:0, size:1, ...})` and its `totalItems`. Unchanged API.
4. Breakdown by the first facet that is not hidden and not a relationship (:115, :117-120): up to four buckets sorted by count, then "+ N more". Source: `TypesClient.describe(name)` for `properties[].facet`, then `browse(..., facets:[facetName])` and `facets[facetName]` (`{value, count}`). Unchanged API. A relationship facet is skipped, as in the prototype, so the bucket-identity change (A-LABELS) does not touch this page.
5. Actions Browse (primary) and "+ New" (:62-65): router links `['/objects', name]` and `['/objects', name, 'new']`.
6. Abstract types are left out and a footnote lists them (:71-77).
7. Loading, empty and failed states: "Loading…", "No types available.", "The list of types could not be read." (:67-68, :78-80). Show `sq-problem-banner` (input `problems`, as main's `type-list.ts` binds it) with the `ApiError` when the list fails, as main does today, in addition to the plain sentence [I].
8. Scroll reset: call `scrollPageToTop()` (U-COMPONENTS) when the page is created, as every page unit does.
9. Cards fill in one by one: the grid renders after the list arrives, then each card patches its own count (:106-107, :125). Keep that, so a slow type does not block the others.

Cost: two requests per concrete type per visit (describe and size-1 browse), plus one list request [R]. Keep it. Index decision 3 adds no count endpoint. Cap parallelism at 6 requests in flight [I] so a large ontology does not flood the server.

What is dropped: `SqPrototypeSwitcher`, `injectVariant`, `VARIANTS`, `PROTO_LANDING_STYLES` (replaced by `sq-landing-grid` and `sq-landing-card`), the wrapper class `SqObjectsLandingPrototype` and the old `mat-nav-list`.
What is mock or faked in the prototype: nothing. All values are real GET responses [R].

## Steps

1. Rewrite the template of `SqTypeList` with `sq-page-header` (`title`, `lead`), `sq-landing-grid` and one `sq-landing-card` per type. The card has inputs `title` (required) and `link` (`['/objects', name]`) and a default slot; put the count (`dl.sq-stats`), the breakdown (`ul.sq-tags` with `.sq-badge.outline`) and `div.sq-actions` (Browse `.sq-btn.primary`, "+ New" `.sq-btn`) in the default slot. Those are the U-COMPONENTS inputs and classes. Check: spec "renders one card per concrete type".
2. Move the list and per-type loading from the prototype into the class, with a signal of cards and the bounded parallel fill. Check: specs "fills counts and breakdowns" and "a failed type says not available while the others show".
3. Remove `MatListModule`. Check: `git grep -n "MatListModule" -- sequeless-ui/projects/objects/src/lib/type-list` exits 1.
4. Rewrite `type-list.spec.ts`. Check: `ng test objects` passes, including `objects.routes.spec.ts` unchanged.

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). No e2e spec is touched. E2E is edited by reading and not run in CI; this unit edits none.

`type-list.spec.ts` (rewrite). The four existing cases use `querySelectorAll('a')`, which now also matches Browse and New links, so their queries change:
- "lists non-abstract types sorted by label": read the card titles (`h3 a`), not all anchors.
- "hides abstract types" and lists them in the footnote.
- "links each title, Browse and New to the type": three `href`s per card.
- "shows an empty-state message when there are no types".
- New: "shows the object count from totalItems", "shows the top four buckets of the first non-relationship facet and + N more", "skips a relationship facet", "shows not available when a count fails", "shows the problem banner when the list fails", "asks for facets only when the type has a facet".
Mocks: `TypesClient.list`, `TypesClient.describe` and `ObjectsClient.browse`, as `objects.routes.spec.ts` does. That spec already mocks all three, so it needs no change [C].

## Acceptance checks

- A1 `git grep -nE "MatListModule|mat-nav-list" -- sequeless-ui/projects/objects/src/lib/type-list`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A2 `git grep -n "sq-landing-card" -- sequeless-ui/projects/objects/src/lib/type-list/type-list.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A3 `git grep -nE "sq-proto|Proto[A-Z]|injectVariant|PROTO_LANDING" -- sequeless-ui/projects/objects`. Pass: exit 1 (D1 slice).
- A4 D4 gate passes. Fail: any non-zero exit.
- A5 Observable fact, not run here: `/objects` shows the cards, and the cards stay full width on a phone.

## Not in this unit

- A count on `GET /api/types` (no such field; index decision 3). A later change may replace the extra requests.
- The route table, the shell nav and the breadcrumb component itself: U-COMPONENTS, U-SHELL.
- The `/ontology` and `/automation` landings: U-ONT-LAND, U-AUTO-LAND.
- A crumb on this page. By decision 12 a landing page has none; the crumbs on the inner pages (U-RES-1, U-OBJ-1) lead back to it.

## Rollback

Revert the PR. Nothing is published. The route and class names are unchanged, so no other unit is affected.

## If blocked

- The inputs of `sq-landing-card` differ from this spec: follow the merged U-COMPONENTS code and note it in the PR.
- A type's `describe` or `browse` fails: show "not available" on that card only.
- `sq-landing-grid` is not in the barrel yet: wait for U-COMPONENTS. Do not copy its styles.
