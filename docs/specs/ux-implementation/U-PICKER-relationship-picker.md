# U-PICKER: relationship picker on the shared look, and labels for values that are already set

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #290
- Wave: 4
- Depends on: U-FORMS-KIT (the picker is built on `sq-field`); U-CORE (`ObjectsClient`, the `references` model and helpers)
- Can run in parallel with: U-ONT-SHARED, U-ONT-LAND, U-TYPE

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

The relationship picker uses `sq-field`, a native search box and a list of matches, with no Material autocomplete or chip grid.
A relationship that is already set shows the target's label in the edit form, not blank and not a raw id (side fix, D9).
A single value that is not required can be cleared. Details of FORMS-REF behaviour that the index lists as "beyond the branch" are met and tested.

FORMS-REF for this unit is the branch head `origin/prototype/ux-variants` at commit `b75e23d`. At that commit the picker already has the chip with a clear button for a non-required single value and a label tied to the field by id [C].
It still shows the raw id for a value loaded from the server, because the label cache is filled only by `select()` [C: `relationship-picker.ts`, `labelForId`].

## Owned files

Edit: `KIT/relationship-picker/relationship-picker.ts`, `KIT/relationship-picker/relationship-lookup.ts`, `KIT/relationship-picker/relationship-picker.spec.ts`.
Edit: `UI/objects/src/lib/relationship/objects-relationship-lookup.ts` and `objects-relationship-lookup.spec.ts`.
No new files and no deletions.

Reads only: `KIT/components/field.ts` (U-FORMS-KIT), `KIT/util/labels.ts` (`pickLabel`), `KIT/util/validators.ts` (`isRepeatable`), `UI/core-api/**` (`ObjectsClient.get`, `TypesClient.describe`, `ApiError`), `ui-kit/src/public-api.ts`.

## Contract

Visual and behavioural reference: `git show origin/prototype/ux-variants:sequeless-ui/projects/ui-kit/src/lib/relationship-picker/relationship-picker.ts` (commit `b75e23d`). Re-read the head when you start.

Behaviours to keep from the head [C]:
1. Template: `sq-field [label] [control] [hint]` around chips and `input[type=search]` (`data-field`, placeholder "Search <Type>…", disabled when the control is disabled).
2. A repeatable relationship shows one `span.sq-chip[data-id]` per id with `button[data-action="remove-chip"]` and an aria label "Remove <label>".
3. A single-valued relationship shows one chip. A clear button (`data-action="clear"`) shows only when `cardinalityMin` is 0. A required single value can only be replaced.
4. `select()` sets the bare id (single) or appends the id without duplicates (repeatable), keeps the chosen label, clears the search box and the list.
5. Search is debounced 300 ms and calls `lookup.search(targetTypeIri, term)`. Matches show in `ul.sq-list[role=listbox]` as `li > button[role=option][data-option]`.
6. `clear()` sets `null` and marks the control dirty. `remove(id)` is for repeatable controls only.
7. Without a `RELATIONSHIP_LOOKUP` the picker still renders its chips and cannot search.

Requirements beyond the head (index 5.8 for `labelFor`; items 11 and 12 are accessibility fixes from the forms verification, tied to the specs named in Tests required and to no index check):
8. `RelationshipLookup` gains an optional method `labelFor?(targetTypeIri: string, id: string): Observable<string | null>`. It resolves one object's display label by id. `null` means the object was not found.
   It is optional so that test doubles of other units (`dynamic-field.spec.ts` in U-FORMS-KIT) keep compiling. The picker falls back to the id when the method is absent.
9. The picker keeps labels in a `signal<ReadonlyMap<string, string>>`, not a plain `Map`, so labels that arrive later redraw the chips under OnPush.
10. When the control value holds ids with no known label, the picker calls `lookup.labelFor` once per id and stores the answer. It fills the map from `select()` first, so a chosen option costs no request. A missing object keeps the id as its text and gets `data-missing` on the chip.
11. Fix the listbox markup: `li` gets `role="presentation"` so `option` is a direct child of `listbox` in the accessibility tree (explorer defect 7 [R]).
12. Label rule: no button sits inside a `label`. `sq-field` already ties its `label[for]` to the first `input`, which is the search box. The spec asserts it.

`ObjectsRelationshipLookup.labelFor(targetTypeIri, id)` (objects project):
- Calls `targetType(targetTypeIri)` (cached), then `ObjectsClient.get(detail.name, id)`, then `pickLabel(object, detail)`.
- On an `ApiError` with status 404 it emits `null`. On any other error it also emits `null`, so one bad id never breaks the form.
- It caches the label per `targetTypeIri + id` with `shareReplay(1)`, and fills that cache from every `search()` result so a chosen option is known.
- It makes one request per distinct id per page. API unit that provides the data: none new. `GET /api/objects/{type}/{id}` exists today [C].
- It does not use `references`. The label rule stays `pickLabel`, the same rule as the options, so chips and options agree [I]. A repeated-value title falls back to the id, as today.

What is dropped: `MatAutocomplete`, `MatChip*`, `MatFormField` imports and the overlay.
What is mock or faked: nothing. The prototype picker reads the same two endpoints.

## Steps

1. Add `labelFor?` to `relationship-lookup.ts` with a doc comment naming `GET /api/objects/{type}/{id}`. Check: type-checks with the unchanged fake in `dynamic-field.spec.ts`.
2. In `relationship-picker.ts` replace the `Map` by a signal, add the resolving `effect` over `currentIds()` and `singleId()`, and keep `labelForId(id)` reading the signal. Check: new picker spec "shows the label of a single id set before any interaction" (D9).
3. Add `data-missing` and the `li role="presentation"` change. Check: specs "marks an id that is not found" and "options are direct children of the listbox".
4. Implement `labelFor` in `objects-relationship-lookup.ts`. Check: the lookup spec cases below.
5. Rewrite the picker spec for the native markup. Check: `ng test ui-kit` passes.
6. Run `git grep -nE "MatAutocomplete|MatChip|mat-option|mat-chip" -- sequeless-ui/projects/ui-kit/src/lib/relationship-picker`. Check: exit 1.

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). No e2e spec is touched here.

Rewrite `relationship-picker.spec.ts` (426 lines; 12 lines query Material: `mat-chip-row[data-id]` at :166, :353, :392; `mat-option` at :247, :296, :306, :318, :327, :336; `MatAutocompleteTrigger` at :287; `OverlayContainer` at :21 [C]).
- Chips: `span.sq-chip[data-id]`. Options: `button[role=option][data-option]` in the host, not in an overlay. Remove `MatAutocompleteTrigger`, `OverlayContainer` and the overlay wiring. Keep the debounce, `select` and `remove` tests.
- New cases: "shows the label of a single id set before any interaction", "shows the labels of a repeatable value set before any interaction", "asks labelFor once per id", "does not ask labelFor for an id chosen from the options", "falls back to the id and marks data-missing when labelFor emits null", "works when the lookup has no labelFor", "clear() empties a non-required single value and marks it dirty", "a required single value has no clear button", "clicking the field label focuses the search box and removes no chip", "the search box and chips are disabled when the control is disabled".
Extend `objects-relationship-lookup.spec.ts` (8 tests): "labelFor describes the target type then gets the object by name", "labelFor returns the pickLabel text", "labelFor emits null for a 404", "labelFor emits null for another error", "labelFor caches per iri and id", "search results fill the label cache".
`dynamic-field.spec.ts` (U-FORMS-KIT) is not edited here; its `fakeLookup` needs no change because `labelFor` is optional.
Existing test doubles `{ search, targetType }` in `UI/objects` browse specs are deleted or rewritten by U-RES-1; none needs `labelFor`.

## Acceptance checks

- A1 (this is D9 and covers both files) `git grep -nE "labelFor\??\(" -- sequeless-ui/projects/ui-kit/src/lib/relationship-picker/relationship-lookup.ts sequeless-ui/projects/objects/src/lib/relationship/objects-relationship-lookup.ts`. Pass: the output names BOTH files. Fail: fewer than two files. The pattern allows the `?` of the optional method. EXPECTED TO FAIL BEFORE CHANGE.
- A2 `git grep -nE "mat-option|mat-chip|MatAutocomplete|MatChip" -- sequeless-ui/projects/ui-kit/src/lib/relationship-picker`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A3 D4 gate passes. Fail: any spec still queries Material elements.
- A4 Observable fact, after U-OBJ-1 lands: open an object with a set relationship, press Edit, and the picker chip shows the target's label. Not run in this unit.

## Not in this unit

- Seeding labels from the `references` map of the object (no extra request). Left out: the picker has no access to the row. A follow-up may add an optional input.
- Using the picker in the results filters: U-RES-1 does that, through the same component.
- Keyboard arrow navigation of the matches list.
- The edit form wiring and server violation mapping: U-OBJ-1.

## Rollback

Revert the PR. Nothing is published. `labelFor` is optional, so reverting leaves other units compiling.

## If blocked

- `ObjectsClient.get` rejects the type name: resolve the name from `targetType(iri).name`, as specified, and never pass the IRI.
- U-FORMS-KIT is not merged: wait. Do not copy `sq-field` into this unit.
- The head picker moved: follow its markup, keep the 12 requirements above.
- A request storm shows in a manual run (many ids): cap `labelFor` calls at 20 per render and show ids beyond that. Say so in the PR.
