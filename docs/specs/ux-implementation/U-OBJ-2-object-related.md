# U-OBJ-2: related objects on the object page

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #287 (do not close it; the PR says sort on a related path is not built)
- Wave: 7
- Depends on: U-OBJ-1 (the page, the slot `#sq-object-related` and `ObjectDetailStore.derived`); A-RELATED (`neighbourhood`)
- Can run in parallel with: U-RES-2, U-AUTO-RUNS
- Part 2 of 2 of `detail/object-detail.component.ts`. U-OBJ-1 had part 1.

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

The object page shows a Related section: what the object points to and what points to it, one hop each way, as a list grouped by relationship and as a graph.
Each entry opens that object. Relationships that are empty on this object but filled from the other side show as chips in the field rows, marked "from the other side".
All data comes from one call, `ObjectsClient.neighbourhood`. The browser-side join (`ProtoJoin`) and the 200-object scans are gone (D1). Sort on a related path is not built.

## Owned files

New: `UI/objects/src/lib/detail/related/object-related.ts` and `object-related.spec.ts` (component `SqObjectRelated`, selector `sq-object-related`), `related/related-groups.ts` and `related-groups.spec.ts` (pure: turns the API answer into display groups and the derived map), `related/related-graph.ts` and `related-graph.spec.ts` (pure: graph layout).
Edit (part 2): `UI/objects/src/lib/detail/object-detail.component.ts`, one slot only, and `object-detail.component.spec.ts` (add cases).
No deletions. `public-api.ts` is not edited; the new files are internal.

Reads only: `detail/object-detail.store.ts` (`derived`, `object`, `type`), `UI/core-api/**` (`NeighbourhoodResponse`, `ObjectsClient.neighbourhood`, `TypesClient.describe`), `KIT/components/*` (`sq-notice`, card, badge, chip classes).

## Contract

Visual reference (`git show 3020595:<path>`): `sequeless-ui/projects/objects/src/lib/detail/prototype/variant-g-related.ts` (316 lines; it is the Related section that variant H embeds, H:172). Layout code is :255-307; list :63-108; graph :110-140; styles :147-197.
Copy the markup and the layout arithmetic. Rewrite every data read.

The slot left by U-OBJ-1 [C: written in that unit file]: replace `<section id="sq-object-related" class="related-slot"></section>` by `<sq-object-related id="sq-object-related" [typeName]="typeName()" [objectId]="object.id" />` and add `SqObjectRelated` to `imports`. No other edit to the component.
The store seam: after the call returns, `SqObjectRelated` writes `ObjectDetailStore.derived.set(map)`; it injects the store provided by the detail component.

Data source for every behaviour: `ObjectsClient.neighbourhood(type, id, {limit: 12})` (index 5.8; A-RELATED, 5.3.6). Response:
`{object:{id,type,label,state}, outgoing:[{relationship, relationshipIri, label, targetType, maxCardinality, total, items:[{id,type,label,state}]}], incoming:[{relationship, relationshipIri, sourceType, label, total, complete, items}]}`. Both group kinds carry `relationshipIri`; groups with nothing to show are omitted (index 5.3.6).
Items carry no other field. Request count: one per page view, plus `TypesClient.describe` for the source and target types of the groups (cached; used only to read cardinality and inverse names). The prototype made one GET per related id and scanned up to 200 objects [R].

Behaviours to keep, with line references:
1. Heading "Related" with the number of relationships (G:55). From the group count.
2. List grouped by relationship (G:63-108). Group head: a dot for direction, the label, the sentence "this <Type> points to" or "<SourceType> objects that point to this", and a count badge `total` (G:67-72). Items are links `['/objects', item.type, item.id]` (no `variant` parameter) with the state badge when `state` is set.
3. Empty group shows a dash (G:76-78). A group with no relationships shows "This object has no relationships." (G:105-106).
4. "+ N more" row (G:91-98) when `total` exceeds the shown items. If the filtered list can be built it is a link; otherwise plain text.
   - Incoming group whose relationship is single-valued on the source type: link `['/objects', sourceType]` with `filter[<relationship>][eq]=<this id>`. Single-valued is read from `TypesClient.describe(sourceType)` (`cardinalityMax === 1`).
   - Outgoing group: take the own property whose `iri` equals `relationshipIri` in the descriptor of this type, then its `inverseIri`; find the property of `describe(targetType)` with that `iri` (the inverse short name). When it exists and is single-valued, link `['/objects', targetType]` with `filter[<inverse name>][eq]=<this id>`. Otherwise plain text.
   The API cannot filter multi-valued relationships (assumption 6).
5. "Counted over the objects fetched; there may be more." when an incoming group has `complete: false` (G:101-103).
6. Derived values (G:73-75; H:324-329). An own relationship that is empty on this object and has an `inverseIri` is filled from the incoming group whose `relationshipIri` equals that `inverseIri`. Show it once, under the own label with the sentence "Empty on this object; found from the other side of the relationship." Drop the duplicate incoming group (G prototype `covered` set, proto-join:189-209). Write the same ids to `ObjectDetailStore.derived[<own name>]` as `{id, type, label}`.
7. Graph (G:110-140, layout :255-307, node type :16-43). Same arithmetic: one node per item and one "more" node per group with a rest; nodes on an arc beside the centre, both sides when wide and the right side only on a phone; edges drawn from the pointing object to the pointed one; one label per relationship; arrow marker `sq-g-arrow` on every edge. Click or Enter on a node opens that object, or the filtered list for a "more" node. Keep `role="link"`, `tabindex`, a `title` with the full label, and the `aria-label` "Graph of the objects related to <label>. The list holds the same content." The centre label comes from `neighbourhood.object.label`, or, when it is null, the type label and the first 8 characters of the object id. The slot has no title input and this unit adds none.
8. Phones (G:6, :110, :192-195): the list comes first; the graph sits in a closed `details` and opens by default when the viewport is at least 901 px. On wide screens the graph is first (`order: -1`).
9. Legend (G:135-139): this object points to it, it points to this object, more.
10. Re-centring: opening a node navigates to that object's page. U-OBJ-1 reloads the page on the id change, so the section reloads through its `typeName` and `objectId` inputs (an `effect` calls `neighbourhood` again).
11. Failure and loading: "Looking for related objects…" while loading, and "Related objects could not be read." with a Retry button on error. A failure never blocks the rest of the page and leaves `derived` empty.

Dropped, and to say in the PR: the `jnote` notice and the "extra GET requests" counter (G:56-59), the `variant` input and `linkQuery`, the per-item "facts" line (G:83-85, 237-241; neighbourhood items carry only label and state; a later expand could bring them back), `JOIN_CAP`, `JOIN_ISSUE_URL`, `ProtoJoin`.
Style budget: the 8 kB error is the gate; stay under the 4 kB warning where it costs nothing [R]. Several `styles` entries do not help (assumption 17). G's styles are about 50 lines: put the graph in a child component (`sq-object-related-graph`) with its own styles.

## Steps

1. Create `related-groups.ts` with `buildGroups(neighbourhood, ownType, sourceTypes)` and `deriveValues(...)`. Check: its spec "merges the derived group once" and "drops an incoming group that is the inverse of an own relationship".
2. Create `related-graph.ts` with `layoutGraph(groups, {wide})`. Check: its spec "one side on a phone, two sides when wide", "a rest gives a more node", "edge direction follows the group".
3. Create `SqObjectRelated` with the list, graph, legend, states and the store write. Check: its spec.
4. Fill the slot in `object-detail.component.ts`. Check: component spec "renders the related section".
5. `git grep` for leftovers. Check: acceptance A1 to A4.

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). No e2e spec is touched. E2E is edited by reading and not run in CI.

- `related-groups.spec.ts`: cases as in steps; "link for a single-valued source only", "complete false sets the note flag", "empty own relationship stays empty when no incoming group matches".
- `related-graph.spec.ts`: as in steps; pure functions, no DOM.
- `object-related.spec.ts`: "calls neighbourhood once per object id", "calls it again when the id changes", "renders a list item per entry with its state", "plus-more link for a single-valued incoming group", "plain text for a multi-valued one", "writes derived values to the store", "shows the failure message and Retry", "graph is closed on a narrow viewport" (stub `matchMedia`), "a node opens the object".
- `object-detail.component.spec.ts` (add; U-OBJ-1 cases untouched): "the related slot hosts sq-object-related", "derived values render as chips marked from the other side". The existing mocks of `ObjectsClient` gain `neighbourhood: vi.fn(() => of(EMPTY))`, because the slot now calls it.
- `objects.routes.spec.ts` mocks `ObjectsClient` without `neighbourhood` and renders the detail route [C]. It is not owned here, so `SqObjectRelated` must catch a missing or failing call and show the failure text without throwing. That keeps the spec green; if it still fails, add the method to its mock (one line) and say so in the PR.

## Acceptance checks

- A1 `git grep -nE "ProtoJoin|proto-join|sq-proto|Proto[A-Z]|JOIN_CAP|JOIN_ISSUE" -- sequeless-ui/projects/objects`. Pass: exit 1 (D1 slice).
- A2 `git grep -n "neighbourhood" -- sequeless-ui/projects/objects/src/lib/detail/related/object-related.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A3 `git grep -n "sq-object-related" -- sequeless-ui/projects/objects/src/lib/detail/object-detail.component.ts`. Pass: at least one hit that is an element tag. The slot id from U-OBJ-1 already matches the text, so also run `git grep -n "<sq-object-related" -- sequeless-ui/projects/objects/src/lib/detail/object-detail.component.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A4 `git grep -nE "[?&]variant=|variant=" -- sequeless-ui/projects/objects/src`. Pass: exit 1.
- A5 D4 gate passes. Fail: non-zero exit.
- A6 Observable fact, not run here: a Project page lists its tasks under "Tasks", counts match the API `total`, and clicking a node opens that object with fresh data.

## Not in this unit

- Related columns, group by and expandable rows on the results page: U-RES-2.
- Sort on a related path, and exact counts for multi-valued sources (A-RELATED reports `complete: false`): not built (index decision 6, Section 9). The owner closes #287 or splits it.
- Facts on related items, and depth greater than 1 (the API refuses it).
- The slot itself and the `derived` signal: U-OBJ-1.

## Rollback

Revert the PR. The page keeps working because U-OBJ-1 ships an empty slot and an empty `derived` signal.

## If blocked

- `neighbourhood` is missing from `ObjectsClient`: wait for U-CORE and A-RELATED. Do not call `HttpClient` directly.
- The API already omits the inverse duplicate of an own relationship: skip the dedupe step but keep the derived write.
- A group lacks `relationshipIri` at run time: treat it as not matching any own property and keep it as an incoming group; report it to A-RELATED.
- The graph looks wrong on a narrow screen and no browser is available: keep the list first and the graph closed, and say in the PR that no visual check was made.
