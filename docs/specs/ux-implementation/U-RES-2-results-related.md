# U-RES-2: results page related displays and state

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #287 (do not close it; the PR says sort and filter on a related value are not built)
- Wave: 6
- Depends on: U-RES-1 (the page and its seam); A-RELATED (`expand`, `neighbourhood`); A-STATE (state as a filter, sort and facet)
- Can run in parallel with: U-OBJ-2, U-AUTO-RUNS, U-AUTO-EDIT
- Part 2 of 2 of `browse/object-browse.ts`. U-RES-1 had part 1.

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

The results page of U-RES-1 gains the three related displays of variant F and the lifecycle state, all from the API:
1. related columns (a value of a related object shown beside each row),
2. group by a relationship, headed by the related object,
3. an expandable row or card that lists what the row points to and what points to it,
4. state as a tab, a filter, a column and a sort key for types that have a state machine.
It reads `expand`, `references` and `neighbourhood`. The browser-side join is gone for good (D1). Index decision 6 stands: sort and filter on a related value are not offered.

## Owned files

New: `UI/objects/src/lib/browse/related/related-paths.ts` and `related-paths.spec.ts` (pure helpers: paths, `expand` names, cell text, group facts), `browse/related/browse-related-row.ts` and `browse-related-row.spec.ts` (component `SqBrowseRelatedRow`, selector `sq-browse-related-row`), `browse/related/state-property.ts` and `state-property.spec.ts` (builds the state pseudo property and its cell text).
Edit (part 2): `UI/objects/src/lib/browse/object-browse.ts` at the seam only, and `object-browse.spec.ts` (add cases; no case of U-RES-1 is changed).
No deletions. `public-api.ts` is not edited; U-RES-1 owns it and these files are internal.

Reads only: `browse/browse-slots.ts` (the seam types), `browse/browse-filters.ts`, `browse/where-bar.ts`, `UI/core-api/**` (`ObjectsClient.browse` with `expand`, `ObjectsClient.neighbourhood`, `NeighbourhoodResponse`, `referenceLabel`), `KIT/components/*`.

## Contract

Visual reference (`git show 3020595:<path>`): `sequeless-ui/projects/objects/src/lib/browse/prototype/variant-f-related.ts` (:1-10 intent, :168-174 Columns menu related part, :250-303 expansion template, :316-319 and :347-350 joined cells, :322-337 group heads, :579-728 class body) and `proto-join.ts` (:280-327 paths and resolve, :330-355 facts). Read them for markup and wording. Copy no code that reads other objects in the browser.

The seam left by U-RES-1 in `object-browse.ts` [C: written in that unit file]. This unit replaces only the bodies of these members and edits no template line and no other line:
- `extraColumns` (State column and related path columns; each has `sortable: false` and a `title`), `extraColumnChoices` and `toggleExtra` (the Columns menu entries for related paths), `onExpandRejected` (uncheck the last added path on a 400), `expandNames`, `extraProperties` (the state property).
- `groupOptions`, `groupKey`, `groupHead(property, key, rows)`: the relationship branch.
- `rowDetail` (returns `SqBrowseRelatedRow`), `expandable` (true).
- `tabFacet`: prefers `state` when the type has a state machine.
Helpers from U-RES-1 `browse/browse-text.ts`: `readable`, `cellText`. Single-or-array `references` values are narrowed with the U-CORE helpers `asReference` and `asReferenceList`; `referenceId` and `referenceLabel` give text.

Behaviours to keep, with the real data source:
1. State (A-STATE). Applies when `type.stateMachine` is not null.
   - `extraProperties` returns one pseudo `AttributePropertyResponse` built by `state-property.ts`: `kind: 'attribute'`, `iri: ''`, `name: 'state'`, `label: 'State'`, `order: -1`, `group: null`, `hidden: false`, `facet: true`, `indexed: false`, `searchable: false`, `readOnly: true`, `cardinalityMin: 0`, `cardinalityMax: 1`, `datatype: 'STRING'`, `derivation: null`, `filterable: true`, `sortable: true`, `operators: ['eq','ne','in','isnull','notnull']` (A-STATE types the value as a string). The Filters menu, Sort menu and facets request then include it: `facets=state`, `filter[state][in]=Draft,Open`, `sort=state`.
   - Buckets are `{value, label, count}`; the toggle value is the short name, the text is `label` (see U-RES-1 bucket rule).
   - `tabFacet` returns `state`, so the quick tabs are the states with counts (F:201-211). Card badge keeps `row.state` (F:394-396); `extraColumns` adds a State column showing the state label from `type.stateMachine.states`.
   - An unknown state name returns 400 `invalid-query`; the page shows the problem banner as for any other error.
2. Related columns (F:168-175, F:316-319, F:347-350, F:403-406). The Columns menu lists paths through single-valued relationships. A path is a relationship plus one attribute of the target. The objects inside `related` carry a filled `references` map (A-RELATED, ruling 13), so a path is two steps out: a relationship, then an attribute of the target or a relationship of the target.
   - Source of the paths: `TypesClient.describe(relationship.targetTypeIri)`, cached per page. Offered: single-valued first hops; the second step is any visible attribute or a single-valued relationship of the target.
   - Source of the value: `row.related[relationship][0]` from `browse(..., expand=[...])` (A-RELATED). Attribute text is `properties[name]`; a relationship step shows `related[rel][i].references[name].label` (`cellText`-style narrowing with `asReference` on the related object). Empty gives a dash. A missing target (no entry) gives "no longer exists".
   - `expandNames` is the distinct first hops of the chosen paths, plus the group relationship. Decision 25 allows 3 names. The menu disables a path whose relationship would be a fourth, and says why.
   - A 400 `invalid-query` (more than 200 target objects, decision 25) reaches `onExpandRejected`, which unchecks the last added path. The page shows the message.
   - Chosen paths go to the URL as dotted names in `cols` (`owner.email`), through the service of U-RES-1.
   - Dropped: three-step paths (`expand` follows one hop), the `joined` badge and the `WHY` notice (F:26, F:240-244), and all sort and filter on these columns. The header shows no arrow and a title "Related values cannot be sorted".
3. Group by a relationship (F:596-602, F:603-617, F:654-670). `groupOptions` adds single-valued relationships to the tab facet.
   - `groupKey` is `referenceId(row.references?.[name])` (U-CORE), empty when unset ("No <Label>" group, quiet).
   - `groupHead(property, key, rows)` reads the first row of the group: title is `referenceLabel(row, name)` (A-LABELS; `Unnamed <Type>` when null), link `['/objects', asReference(row.references?.[name])?.type, key]`. Facts (up to three values of the related object: attributes from `row.related[name][0].properties`, relationships from its `references[x].label`) use the target descriptor; selecting the group adds the relationship to `expandNames`.
   - Grouping still runs over the loaded rows with `size=200` and the "Grouped over N of M" notice from U-RES-1. Group by over all rows is not built (index Section 9).
4. Expandable row or card (F:250-303, F:340-356, F:408-413). Opening a row calls `ObjectsClient.neighbourhood(type, row.id, {limit: 6})` once and caches the answer for the page.
   - Blocks: one per `outgoing` entry (label, items as links `['/objects', item.type, item.id]` with a state badge, "+ N more" when `total` exceeds the items) and one per `incoming` entry ("<N> <SourceType> point here").
   - "+ N more →" for an incoming group (it carries `relationship`, `relationshipIri`, `label`, `sourceType`; outgoing groups carry `targetType`; groups with nothing to show are omitted by the API) links to `['/objects', sourceType]` with `filter[<relationship>][eq]=<row.id>` only when that relationship is single-valued on the source type (`describe(sourceType)`), since the API cannot filter multi-valued ones (assumption 6). Otherwise it shows the number and "counted over a part of the objects" when `complete` is false.
   - Single-valued outgoing target: also a link "Other <Type> of this <Target>" to `['/objects', type]` with `filter[<relationship>][eq]=<targetId>`.
   - Loading and failure: "Loading…" per block; a failed call shows "Related objects could not be read." with no page-level error.
   - Dropped: the sibling count and list under each card (F:278-289, 713-728; it needs one more request per card) and the card "facts" line (F:271-277; neighbourhood items carry label and state only). Say both in the PR.
   - On phones the cards view shows the toggle button "Related objects" as in F:408-410.
5. Header of an expanded table row spans all columns (F:353-355). The toggle cell has `aria-expanded` and the label "Show related objects".

Mock or faked in the prototype and now replaced: relationship labels, joined values, related cards, group membership counts and inverse scans (all of `ProtoJoin`). API providers: A-LABELS (`references`), A-RELATED (`expand`, `neighbourhood`), A-STATE (state).

## Steps

1. Create `state-property.ts`. Check: its spec "builds the pseudo property only with a state machine" and "label from the state list".
2. Create `related-paths.ts` (paths from descriptors, `expand` names with the 3 cap, cell text, group facts). Check: its spec.
3. Create `SqBrowseRelatedRow`. Check: its spec.
4. Replace the seam member bodies in `object-browse.ts`. Check: `object-browse.spec.ts` new cases.
5. Run `git grep` for leftovers in the folder. Check: acceptance A1 to A4.

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). No e2e spec is touched. E2E is edited by reading and not run in CI.

- `related-paths.spec.ts`: "offers relationship plus attribute and relationship plus relationship paths", "skips multi-valued first hops", "expand names are distinct and capped at three", "a fourth relationship is refused", "cell text for an attribute, a relationship label, an empty value and a missing target", "group facts take three visible single-valued fields".
- `state-property.spec.ts`: as in steps.
- `browse-related-row.spec.ts`: "calls neighbourhood once per row", "renders outgoing and incoming blocks", "links to the filtered list only for a single-valued source", "shows a number when complete is false", "failure shows the block message".
- `object-browse.spec.ts` (add): "state tabs use facets=state", "state filter sends filter[state][in]", "a related column adds expand and shows the related value", "a fourth related column is refused", "group by a relationship uses references and adds expand", "an expandable row toggles and loads once", "400 invalid-query on expand unchecks the last path".
Existing U-RES-1 cases must pass unchanged.

## Acceptance checks

- A1 `git grep -nE "ProtoJoin|proto-join|peek\(|loadAll\(" -- sequeless-ui/projects/objects`. Pass: exit 1.
- A2 `git grep -n "neighbourhood" -- sequeless-ui/projects/objects/src/lib/browse/related`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A3 `git grep -n "expand" -- sequeless-ui/projects/objects/src/lib/browse/object-browse.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A4 `git grep -nE "sq-proto|[?&]variant=|badge mock|>joined<" -- sequeless-ui/projects/objects/src`. Pass: exit 1 (D1 slice; no `joined` badge remains). The bare word is not searched: it occurs in test names such as "comma-joined".
- A5 D4 gate passes. Fail: non-zero exit.
- A6 Observable fact, not run here: ticking a related column adds `expand=<name>` to the browse request and the value shows on each row.

## Not in this unit

- Sort or filter on a related value, and group by over all rows: not built (#287 stays open or is split by the owner; index Section 8, item 3).
- Facts and sibling counts on expanded cards (dropped above); a later `expand` per card could return them.
- The object page related section: U-OBJ-2.
- Edits to `browse-filters.ts` or `where-bar.ts`: none. The state property reaches the Filters menu through `extraProperties`.

## Rollback

Revert the PR. U-RES-1 keeps working because the seam has neutral defaults.

## If blocked

- `expand` or `neighbourhood` is missing from the client: wait for U-CORE and A-RELATED; do not call `fetch` directly.
- `row.related` is absent although `expand` was sent: show a dash in the column and log one console warning; report to A-RELATED.
- A seam member is missing or has another name in the merged U-RES-1: use the merged name. If a hook is truly missing, report it in the PR and skip that display; do not edit `browse-filters.ts` or `where-bar.ts` (R3).
- The cap of three names conflicts with the page: show the state column and tabs first, related columns second.
