# U-RES-1: results page (variant F) on real API data

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #290 (U-RES-2 carries `Refs #287`)
- Wave: 5
- Depends on: U-COMPONENTS (page header, notice, pills, table, pager, menu classes, `sq-breadcrumbs`); U-CORE (client methods and models); U-E2E (creates `E2E/deep-link-browse.spec.ts`); A-FILTER (`?filter=`, `filter-completion`, `invalid-filter`); A-LABELS (`references`, bucket `id` and `label`); A-OPS (`filterable`, `sortable`, `operators`); A-SUGGEST (`suggestions`, `range`); U-FORMS-KIT and U-PICKER (the Filters menu embeds `sq-relationship-picker`, which they restyle)
- Can run in parallel with: U-OBJ-1, U-TYPE, U-TURTLE
- Part 1 of 2 of `browse/object-browse.ts`. U-RES-2 edits it second.

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

`/objects/:type` shows the results page of variant F: one bar (find and where), a Filters, Sort and Columns row, quick tabs, group by a facet, a table or cards view, and a pinned pager.
Every value comes from the API. There is no browser-side join, no 200-object label map and no TypeScript filter parser.
The class `SqObjectBrowse` stays in `browse/object-browse.ts` (decision 1). The related displays (related columns, group by relationship, expandable rows, state) are U-RES-2 and plug into the seam below.
D1 and D12 (part) pass for this folder.

## Owned files

Edit (rewrite in place): `UI/objects/src/lib/browse/object-browse.ts` (part 1), `object-browse.spec.ts` (rewrite; 7 tests today [C]).
Edit: `browse/browse-query-state.service.ts` and its spec (kept and extended), `browse/browse-columns.ts` and `browse-columns.spec.ts`, `UI/objects/src/public-api.ts`, `UI/objects/src/public-api.spec.ts`, `E2E/deep-link-browse.spec.ts` (created by U-E2E).
New: `browse/where-bar.ts` and `where-bar.spec.ts` (`SqWhereBar`), `browse/browse-filters.ts` and `browse-filters.spec.ts` (`SqBrowseFilters`), `browse/browse-slots.ts` (types only, the seam), `browse/browse-text.ts` and `browse-text.spec.ts` (pure text helpers, see Contract). None of the new files is exported from `public-api.ts`, so the pinned export list gains no key.
Delete: `browse/filter-panel.ts`, `filter-panel.spec.ts`, `browse/violation-mapping.ts`, `violation-mapping.spec.ts`. The new page shows `ApiError.violations` and `problemErrors` directly and imports nothing from `violation-mapping.ts`; confirm with `git grep -n "violation-mapping" -- sequeless-ui/projects` before deleting (6.2: delete if unused). In `browse-columns.ts` delete `PAGE_SIZE_OPTIONS`, `operatorsFor` and the operator tables (:10-49, :72-77). Keep `visibleColumns` (used by `detail/object-form.ts:11`) and `facetableProperties`. `browse-columns.ts` gains no new export.
Do not edit `objects.routes.ts` or its spec. The spec pins `SqObjectBrowse` at `:type` and mocks `browse` and `describe` [C].

Reads only: `UI/core-api/**` (U-CORE types), `KIT/components/*`, `KIT/relationship-picker/**` (used for relationship filters), `detail/object-detail.component.ts` (reads the results memory, U-OBJ-1).

## Contract

Visual reference (`git show 3020595:<path>`, folder `sequeless-ui/projects/objects/src/lib/browse/prototype/`):
`variant-f-related.ts` (template and styles), `variant-e-one-bar.ts` (extends D; empty class), `variant-d-combined.ts` (the class body :356-569), `proto-browse.store.ts`, `filter-dsl.ts`, `proto-join.ts`.
F extends E extends D, so read all three for the class body [C]. Copy no file. Rewrite.

URL (index 5.7): `q`, `filter` (where-bar text), `filter[prop][op]`, `sort`, `page`, `size`, `view` (`table|cards`), `group`, `cols`.
`BrowseQueryStateService` keeps its method names. `BrowseQueryState` has optional `filter` and `expand`, and `fromQueryParamMap` and `toHttpParams` carry `filter` (U-CORE); the service adds `view`, `group` and `cols` itself. `update` keeps pushing history, as on main. Typing in find or where passes `{replace: true}` to use `replaceUrl`. Defaults: `view` is `cards` on a viewport of 900 px or less, else `table`. `cols` absent means every visible column except `description`. Unknown names in `cols` (dotted names, for U-RES-2) are kept, not dropped.

Behaviours to keep, with the prototype lines and the real data source:
1. Header with type label, crumbs "Objects › Type" and "+ New" (F:71-73). No data. `types.describe(name)` for the label.
2. Find box, debounce 300 ms, sets `q` (F:77-80, D:520). `ObjectsClient.browse` with `q` [C].
3. Where bar (F:81-98, D:431-464). Text goes to `ObjectsClient.filterCompletion(type, {expression, cursor, limit})` (A-FILTER) for suggestions, debounced 250 ms. Keys: arrows move, Tab and Enter pick. Insert `suggestion.insert` in place of the text between `replaceFrom` and `replaceTo` of the answer (zero-based offsets into the sent expression; decision 31) and move the cursor after it. Suggestion kinds `field|path|operator|keyword|value` show as `code.sq-code` plus `detail` (F:184-193). The hint line "Pick a field/operator/value" is dropped; show the `kind`.
4. The text is applied as `filter=<text>` only when the completion answer has `error === null` and `complete === true` (true exactly when the whole text parses; decision 31), or when the text is empty. The browser never parses it (decision 7). Dropped: `filter-dsl.ts`, `parseFilter`, `serializeFilter`, the two-way sync of the line with facet clauses (D:405-411). The line shows only the typed text; facet and range clauses stay as `filter[prop][op]` and show in the Filters menu.
5. Errors (F:195-199, 229-237). A 400 `invalid-filter` carries `errors: [{message, offset, line, column, length}]`; read them with `problemErrors(error)` from U-CORE. Show each message in `sq-notice kind="error"` under the bar, hide while the suggestion list is open. Other `ApiError`s show `sq-problem-banner`. Keep the last good rows while an error shows.
6. Filters menu (F:101-150) from the descriptor: use `property.filterable` and `property.operators` (A-OPS). Fall back to `queryCapabilities(p)` only when the field is undefined, because the types keep it optional and `objects.routes.spec.ts` feeds old fixtures [C]. Control by property:
   - facet buckets: checkboxes with meter and count from `facets[name]`. A bucket toggles `bucket.id ?? bucket.value` (A-LABELS); text is `bucket.label ?? bucket.value` (readable form for attributes, F:106-109). For `state` buckets (U-RES-2) there is no `id`; `value` is the state short name and `label` its label. One id gives `eq`, several give `in`. Dropped: `idFor`, `lookups`, `bucketText` label-to-id mapping.
   - relationship without buckets: `sq-relationship-picker` (target search through `RELATIONSHIP_LOOKUP`) with a local `FormControl` and a single-valued copy of the property; the chosen id sets `eq`. Replaces the 200-object `<select>` (F:121-128).
   - ordered datatypes (`operators` contains `gte`): two boxes `gte` and `lte`. Placeholders come from `ObjectsClient.range(type, property)` (`{min,max,approximate}`, A-SUGGEST), fetched when the menu opens. Input type `date`, `datetime-local` or `number`.
   - BOOLEAN: either, yes, no (`eq`).
   - STRING: `contains`, with a `datalist` from `ObjectsClient.suggestions(type, property, {q, limit})` (items are `{value, label, count?}`; debounced 250 ms; say "from the first 200 rows" when `approximate`).
   - anything else: `eq` only. This ends the 400 that F:143 causes for TIME, DURATION and ANY_URI [R].
   Per-section "clear" and the "Filters · N" count (F:102, :108-110).
7. Sort menu (F:151-160, D:529-538, D:540-560): relevance or one scalar column, direction flip, header click cycles asc, desc, none, `aria-sort`. Offer only properties with `sortable` true that are attributes. Relationship columns are not sortable (their order follows the stored id [R]).
8. Columns menu (F:161-178): hide and show columns, Reset. State goes to `cols`.
9. Table and cards view switch (F:179-182, F:305-422), cards show `row.state` badge, first column as title. Cells: `cellText(row, column)` from `browse-text.ts`: attributes as text (a list joined with ", ", null as an empty string); relationships by `referenceLabels(row, name)` from `references` (U-CORE helper, falls back to the id). Dropped: `store.cell` with `lookups`. Keep numeric alignment. Do not hide relationship columns by default: `E2E/ontology-edit-import.spec.ts:36` looks for a column header with a relationship's new label [C].
10. Quick tabs (F:201-211, D:378): first facet that is not a relationship; buckets from `facets`; click sets `eq`. Source: same browse request.
11. Group by (F:212-220, 641-652, 245-247): options are the tab facet only in this unit. Grouping runs over the loaded rows and forces `size=200`, then restores the size (F:594, :641-652). Keep the notice "Grouped over the N loaded of M". Section key is the first value of the property; header is `readable(value)` from `browse-text.ts`; groups collapse. The relationship case is U-RES-2.
12. Pinned pager (F:424-441, styles :540): rows per page 10, 20, 50, 100, 200 (a local constant, since `PAGE_SIZE_OPTIONS` is deleted), "a to b of N", first, previous, next, last. `totalItems` from the response.
13. Results memory (F:562-574): this unit is the only writer of the key. On every navigation end to `/objects/:type`, store `router.url` in `sessionStorage` under `sq-results:` plus the type name. Dropped: the `variant` test. U-OBJ-1 reads this key for "back to results". The key and value are a cross-unit contract (index 5.7). Each unit holds its own constant and tests it.
14. Empty states: "Nothing matches. Remove a condition to widen the search." (F:360, 419). "clear all" button when `q` or filters exist (F:223-225).
15. Scroll reset: the page calls `scrollPageToTop()` (U-COMPONENTS) when it is created, as every page unit does.
16. Loading dimming (`store.loading()`, F:306). Keep with a local signal.

`browse/browse-text.ts` (new, pure, with `browse-text.spec.ts`):
- `readable(value: string): string`. A value that matches `^[A-Za-z]+([-_][A-Za-z0-9]+)*$` has `-` and `_` turned into spaces and its first letter upper-cased ("in-progress" gives "In progress"). Any other value is returned as it is. Source: `proto-browse.store.ts:202-208` at PROTO.
- `cellText(row: BusinessObjectResponse, column: PropertyResponse): string`. Relationship: `referenceLabels(row, column.name).join(', ')`. Attribute: the value, a list joined with ", ", `null` or absent as "".
U-RES-2 imports both. The first reference of a cell comes from U-CORE `asReference` (single value) or `asReferenceList` (array); this unit adds no narrowing helper.

Seam for U-RES-2 (all in `object-browse.ts`, types in `browse/browse-slots.ts`). U-RES-1 ships every member below with a neutral default and U-RES-2 replaces only member bodies. U-RES-2 edits no template line and no other line of the file:
- `protected readonly extraColumns = computed<readonly BrowseExtraColumn[]>(() => [])`. `BrowseExtraColumn = {key: string; label: string; title: string; sortable: false; text(row): string}`. Rendered after the normal columns in `thead` (no sort arrow, `title` as the tooltip), `tbody` and the card lines, and counted in `span()`.
- `protected readonly extraColumnChoices = computed<readonly BrowseColumnChoice[]>(() => [])`. `BrowseColumnChoice = {key: string; label: string; group: string; checked: boolean; disabled: boolean; reason?: string}`. The Columns menu lists them under a heading from `group` and calls `protected toggleExtra(key: string): void` (default: nothing). Chosen keys are stored in `cols` as given, including dotted names.
- `protected onExpandRejected(error: ApiError): void` (default: nothing). The page calls it when a browse fails with 400 `invalid-query` while `expandNames()` is not empty, and still shows the error.
- `protected readonly expandNames = computed<readonly string[]>(() => [])`, passed as `expand` to `browse`.
- `protected readonly extraProperties = computed<readonly PropertyResponse[]>(() => [])`. Pseudo properties that join the Filters menu, the Sort menu and the facets request, and that may become the tab facet. `SqBrowseFilters` takes its properties as an input for this reason.
- `protected readonly groupOptions` (facet attribute only), `protected groupKey(row, property): string` and `protected groupHead(property, key, rows: readonly BusinessObjectResponse[]): GroupHead`. `GroupHead = {title: string; facts: readonly {label: string; text: string}[]; link: readonly string[] | null; quiet: boolean}`. U-RES-2 adds the relationship branch.
- `protected readonly rowDetail = computed<Type<unknown> | null>(() => null)`. When it is not null the page renders, under an expanded row (table and cards), `<ng-container *ngComponentOutlet="rowDetail(); inputs: {row, typeName}" />`. `protected readonly expandable = computed(() => false)`, `expanded = signal<ReadonlySet<string>>(new Set())` and `toggleRow(id)` exist; when `expandable()` is true the table shows a toggle cell and the cards a toggle button.
- `protected readonly tabFacet` stays a computed so U-RES-2 can prefer `state`.

What is dropped: `proto-join.ts`, `filter-dsl.ts`, `ProtoBrowseStore` (its URL logic is `BrowseQueryStateService`), variants B to E, the `joined` badges and the `WHY` notices, `lastRequest`, `phrase`, `SYMBOLS`, the `mode`/`railOpen` state of D, `Mat*` table, paginator and sort modules.
Style budget: the 8 kB error is the gate; stay under the 4 kB warning where it costs nothing [R]. Split F's styles (F:443-558) across `object-browse.ts`, `where-bar.ts` and `browse-filters.ts` and prefer shared classes from U-COMPONENTS.

## Steps

1. Create `browse-slots.ts` and `browse-text.ts`, and extend `BrowseQueryStateService` with `filter`, `view`, `group`, `cols`, `replace`. Check: service spec "round-trips filter, view, group and cols" and "pushes history except typed text".
2. Create `SqWhereBar` with completion, keys and errors. Check: where-bar spec.
3. Create `SqBrowseFilters` with the six controls. Check: browse-filters spec "uses descriptor operators" and "toggles bucket id".
4. Rewrite `SqObjectBrowse` from F's template and D's class body on these parts, with the seam. Check: object-browse spec.
5. Delete the four files and the `browse-columns.ts` exports; edit `public-api.ts`: remove `export * from './lib/browse/violation-mapping'`. Check: `public-api.spec.ts`.
6. Edit `E2E/deep-link-browse.spec.ts`. Check: by reading (not run).

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E is edited by reading and not run in CI.

- `browse-columns.spec.ts` (213 lines): remove the `operatorsFor` and `PAGE_SIZE_OPTIONS` cases; keep `visibleColumns` and `facetableProperties`.
- `browse-text.spec.ts` (new): `readable` ("in-progress", "on_hold", a value with spaces unchanged), `cellText` (attribute, list, null, relationship by reference label, relationship without `references`).
- `browse-query-state.service.spec.ts` (248 lines, 13 tests): keep; add the cases in step 1.
- `public-api.spec.ts`: remove the keys `PAGE_SIZE_OPTIONS` (:31), `operatorsFor` (:34) and `mapViolationsToFilters` (:36) from `EXPECTED_EXPORTS`; delete the `it` at :69-71 (`PAGE_SIZE_OPTIONS`); rewrite the `it` at :73-75 to check only `knownSignals`. Lines :12 and :24 (`BrowseQueryStateService`, `SqObjectBrowse`) stay.
- `object-browse.spec.ts` (rewrite). Cases: "describes the type and browses with facets", "the find box sets q after 300 ms", "a facet bucket sets filter[prop][in] with ids", "range placeholders come from range()", "a relationship column shows the reference label", "sort header cycles", "invalid-filter shows each message and keeps rows", "group by forces size 200 and restores it", "view and cols round-trip through the URL", "stores the results URL in sessionStorage", "the seam defaults render no extra column", "calls onExpandRejected on a 400 invalid-query with expand names", "calls scrollPageToTop on creation".
- `where-bar.spec.ts`: "asks filterCompletion with text and cursor", "Tab picks the active suggestion", "applies filter only when the answer has no error", "clearing removes filter".
- `browse-filters.spec.ts`: "a property without filterable is not offered", "operators decide the control", "TIME and DURATION get eq only", "relationship without buckets uses the picker".
- `objects.routes.spec.ts`: unchanged; it must still pass.
- E2E `deep-link-browse.spec.ts`: the heading query `page.locator('h2')` becomes `page.getByRole('heading', { level: 1 })`, because `sq-page-header` renders an `h1` (`page-header.ts:24` [R]).

## Acceptance checks

- A1 `git grep -nE "filter-dsl'|filter-dsl\"|/prototype/|proto-join|ProtoJoin|ProtoBrowse|lookups\(" -- sequeless-ui/projects/objects`. Pass: exit 1 (the import forms of `filter-dsl`, so a mention of the filter language does not fail).
- A2 `git ls-files sequeless-ui/projects/objects/src/lib/browse | grep -E "filter-panel|violation-mapping"`. Pass: no output. EXPECTED TO FAIL BEFORE CHANGE.
- A3 `git grep -nE "PAGE_SIZE_OPTIONS|operatorsFor|mapViolationsToFilters" -- sequeless-ui/projects sequeless-ui/e2e`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A4 `git grep -nE "MatTable|MatPaginator|MatSort" -- sequeless-ui/projects/objects/src`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A5 `git grep -n "filterCompletion" -- sequeless-ui/projects/objects/src/lib/browse/where-bar.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A6 `git grep -nE "sq-proto|[?&]variant=" -- sequeless-ui/projects sequeless-ui/e2e`. Pass: exit 1 (D1 slice).
- A7 D4 gate passes. Fail: non-zero exit or a style over the 8 kB error.

## Not in this unit

- Related columns, group by a relationship, expandable rows, the state facet and column: U-RES-2 (needs A-RELATED and A-STATE).
- Sort or filter on a relationship path (#287): not built (index decision 6).
- A saved view or column set on the server. Columns live in the URL only.
- The object page and its back link: U-OBJ-1.

## Rollback

Revert the PR. Nothing is published. The deleted files return with the revert.

## If blocked

- A component style exceeds the 8 kB error (or the 4 kB warning at no cost): move part of the template into another component (several `styles` entries do not help; assumption 17). Do not edit `angular.json`.
- A needed U-CORE method is missing: wait for U-CORE. Do not call `HttpClient` from the objects library and do not edit `UI/core-api/**` (R3).
