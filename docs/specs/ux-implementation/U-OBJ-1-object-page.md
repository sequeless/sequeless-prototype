# U-OBJ-1: object page (variant H), create form, transitions and signals

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #290 (U-OBJ-2 carries `Refs #287`)
- Wave: 6
- Depends on: U-COMPONENTS (page header, notice, card, badge, chip classes, `scrollPageToTop`); U-CORE (`references`, `referenceLabel`, transition `label`); U-FORMS-KIT (`sq-field`, `openConfirm`, dynamic fields); U-PICKER (the picker shows the stored label); U-E2E (support helpers, first part of `automation-signals.spec.ts`); A-LABELS (`references` on every object); A-TLABEL (transition `label`)
- Can run in parallel with: U-RES-1, U-TYPE, U-AUTO-EDIT
- Part 1 of 2 of `detail/object-detail.component.ts`. U-OBJ-2 edits one slot second.

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

`/objects/:type/:id` shows the designed read view of variant H: a title, a state badge, audit line, actions at the top, fields as label and value rows under group headings, and a folded "More" part with signals and delete.
Edit uses the shared form. Create (`/objects/:type/new`) uses the same form on the shared look. A relationship that is set shows its target's label in the edit form (side fix, D9).
Delete asks through `openConfirm`, never `window.confirm`. Related objects are U-OBJ-2; this unit leaves a slot and a store seam for it.
The classes `SqObjectDetail`, `SqObjectCreate`, `SqObjectForm`, `SqTransitionsPanel`, `SqObjectSignals`, `SqAutomationSignalsPanel` keep their names and exports.

## Owned files

Edit (rewrite in place): `UI/objects/src/lib/detail/object-detail.component.ts` (part 1) and its spec; `detail/object-detail.store.ts` and its spec; `detail/object-form.ts` and its spec; `detail/transitions-panel.ts` and its spec; `UI/objects/src/lib/create/object-create.ts` and its spec; `UI/objects/src/lib/signals/object-signals.ts` and its spec; `UI/automation/src/lib/signal-catalogue/signals-panel.ts` and its spec; `E2E/automation-signals.spec.ts` (part 2; U-E2E had part 1); `E2E/objects-stale-conflict.spec.ts`.
New (internal, not exported, so the pinned export spec of U-RES-1 stays valid): `detail/object-title.ts` and spec (title and crumbs), `detail/object-cells.ts` and spec (sections and cells builder, value formatting), `detail/apply-violations.ts` and spec (maps `ApiError.violations` onto form controls), `detail/results-link.ts` and spec (reads the results memory).
No deletions. `objects.routes.ts` and `public-api.ts` are not edited.
Do not create `detail/related/**`; that is U-OBJ-2.

Reads only: `browse/browse-columns.ts` (`visibleColumns`), `KIT/components/*`, `KIT/dynamic-field/**`, `KIT/relationship-picker/**`, `UI/core-api/**`, `SHELL/app/app.routes.ts` (provides the signals panel).

## Contract

Visual reference (`git show 3020595:<path>`), under `sequeless-ui/projects/objects/src/lib/detail/prototype/`: `variant-h-page.ts` (379 lines). Forms reference: `origin/prototype/ux-variants` at `b75e23d` for `object-create.ts`, `object-detail.component.ts`, `object-form.ts`, `transitions-panel.ts`, `object-signals.ts` and `automation/.../signals-panel.ts`.
H extends `SqObjectDetail`; here the class is rewritten in place. Real and faked: every value in H is a real GET response [R]. Only the related section and the chip labels used the browser join.

Behaviours to keep, with the real data source:
1. Title (H:248-257): the first visible attribute value, else `name`, `title` or `label`, else the id. Source: `ObjectsClient.get` and the descriptor. Pure helper in `object-title.ts`. Page header with crumbs Objects, Type, title (H:292) as `SqCrumb` entries `{label, link?, queryParams?}` (U-COMPONENTS and index 5.6).
2. State badge (H:94-96, 259-265): `row.state` mapped to the label in `type.stateMachine.states`.
3. Audit line (H:97-103): created and updated time and user, version. Formatting with `Intl.DateTimeFormat` (H:352-354).
4. Actions at the top (H:106-115): Edit (primary) and the transition buttons in view mode. While editing the row shows only "Editing: nothing is stored until you save."
   Save and Cancel appear once, at the foot of the form panel. `[differs from prototype]` H shows both pairs; one pair avoids duplicate `data-action` ids and Playwright strict-mode clashes [I].
5. Transition buttons (H:54-81): text is `transition.label` (A-TLABEL), falling back to the name. An unavailable one is disabled and a line "<Label> is not available: <reason>" shows below (H:61-65). Keep the `title` attribute with the reason, because `transitions-panel.spec.ts:113` asserts it [C]. Source: `ObjectsClient.transitions`, `fireTransition`. Dropped: the humanise function (H:77-80).
6. Fields as sections and rows (H:127-169, 268-284, 312-348): fields in display order under their group, "Details" for none. A group sits where its first field is. The field that is the title is not said twice. Markers "computed" and "read-only" (H:317-318). Values: dash for empty; booleans Yes and No; numbers, dates and times formatted (H:356-379); long text (over 48 characters, or `description`) takes a full row.
7. Relationship cells (H:333-343): chips linking to `['/objects', type, id]`. Source: `object.references[name]` (`{id, type, label}`, an object or an array; A-LABELS; check at run time). Narrow the entry with U-CORE `asReferenceList`; use `referenceIds` and `referenceLabels` where only text is needed; read the entry itself for the target `type` of a link. Dropped: `join.peek`, "Loading…" and "no longer exists" states (a `null` label shows "Unnamed <Type>"). At most 6 chips; the rest shows a button "Show all N" that expands the cell in place. `[differs from prototype]` H:153-155 scrolls to the related section, which U-OBJ-2 adds later.
8. Edit mode (H:117-125): the real `SqObjectForm` in a card with the heading "Edit <Type>". The form is `sq-form` with open `fieldset.sq-form-group[data-group]` per named group; no accordions. Delete `startEdit` and its `mat-expansion-panel-header` click (H:294-301).
9. More (H:174-182): a `details.sq-card.sq-more.more` with Signals (`NgComponentOutlet` of `OBJECT_SIGNALS_PANEL`) and Delete. Delete calls `openConfirm(dialog, {title: "Delete this <Type>?", message, confirm, danger: true})` and proceeds only on `true`. Source: `ObjectsClient.delete`. After delete, navigate up as today.
10. Back to results (H:286-292): a link from the `sessionStorage` key `sq-results:` plus the type name (value is a router URL; written by U-RES-1); else `/objects/<type>`. The Type crumb is the back-to-results crumb: parse the saved URL with `router.parseUrl` into a path (`link`) and `queryParams` (index 5.7). `results-link.ts` holds its own constant and a test for the literal. Dropped: `RESULTS_KEY` import from the prototype.
11. Open another object: the route reuses the component when only `:id` changes, so today's `ngOnInit` would show stale data. Replace `ngOnInit` by an `effect` over type and id that calls `store.load`, resets `editing`, and calls `scrollPageToTop()`. The prototype hid this with a keyed wrapper (object-detail-prototype.ts:32), which is dropped [I]. `SqTransitionsPanel` reloads in the same way when its params change.
12. Conflict dialog (409 `stale-object`), `reapply`, `discard`, dismissal: unchanged logic (main `onSaveError`). Violations on a 400 now mark controls through `apply-violations.ts`, so the field-level error shows (explorer defect 4 [R]). Create and detail share the helper. `save()` calls `form.markAllAsTouched()` first and still lets the server decide.
13. Create page (head `object-create.ts`): page header "New <Type>", crumbs, card with `sq-object-form`, Create (submit) and Cancel (link back to the list), `novalidate`. A failed type load shows the problem banner.
14. Signals: `object-signals.ts` and `signals-panel.ts` as at the head. The visible text becomes "Signal "x" dispatched. The transition is applied when the request is accepted." Keep `data-signal`, `data-signal-disabled`, `data-signal-error`, `data-refresh`. The payload error moves to `sq-field` and shows as `[data-field-error]`.

Seams for U-OBJ-2 (index: "state the slot or seam the first unit leaves"):
- Slot. After the field sections and before "More", render exactly `<section id="sq-object-related" class="related-slot"></section>`. U-OBJ-2 replaces that element with `<sq-object-related id="sq-object-related" [typeName] [objectId]>` and adds one import. Nothing else in the file changes.
- Store seam. `ObjectDetailStore` gains `readonly derived = signal<Readonly<Record<string, readonly ReferenceResponse[]>>>({})`: relationship name to references found from the other side. This unit renders such a cell as chips with the marker "from the other side" and writes nothing to it. U-OBJ-2 fills it. `derived` resets on every `load`.

What is dropped: `SqPrototypeSwitcher`, `injectVariant`, `ProtoObjectPage`, `ProtoTransitionsH`, `ProtoJoin`, `variant=` links, `MatButtonModule`, `MatExpansionModule`, `window.confirm`.

## Steps

1. Create the four helper files. Check: their specs.
2. Rewrite `object-form.ts` template (`sq-form`, fieldsets) per head. Check: `object-form.spec.ts` cases below.
3. Rewrite the store (add `derived`) and `object-detail.component.ts` with H's template, the effect on params, `openConfirm`, the slot. Check: component spec and acceptance A1.
4. Rewrite `transitions-panel.ts`, `object-signals.ts`, `signals-panel.ts`, `object-create.ts` from the head plus items 4, 5, 12, 13, 14. Check: their specs.
5. Edit the two e2e specs. Check: by reading (not run).
6. `git grep` leftovers. Check: acceptance A2 to A5.

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E is edited by reading and not run in CI.

- `object-detail.component.spec.ts` (15 tests [C]): four tests spy `window.confirm` (:166, 176, 186, 196). Replace by the `MatDialog` double: `dialog.open` returns `{afterClosed: () => of(true|false)}`. The shared double at :78 returns one result to every dialog, so make `open` choose by the component class (`SqConfirmDialog` or `SqConflictDialog`). "asks for confirmation before deleting" asserts `open` got `SqConfirmDialog` and data with `danger: true`. The tests that read `form().controls` stay valid. New: "shows the title from the first visible attribute", "shows reference labels as chips", "opening another id reloads", "400 violations mark controls", "renders the related slot element", "the More part holds signals and delete".
- `object-detail.store.spec.ts` (10 tests): add "derived starts empty and resets on load".
- `object-form.spec.ts` (4 lines query `mat-expansion-panel`, :23, 172, 177, 190 [C]): assert `fieldset.sq-form-group[data-group]` with a `legend`, fields split as before.
- `transitions-panel.spec.ts` (6 tests): button text is the label; reason line; `title` kept; "reloads when the object id changes".
- `object-signals.spec.ts` (:117 asserts the em dash text and :171 finds `Refresh` by text): new dispatched text.
- `signals-panel.spec.ts`: `[data-payload-error]` at :127 becomes `[data-field-error]`; the dispatched text.
- `object-create.spec.ts` (4 tests): keep; add "Create is a submit button and Cancel links to the list" and "marks controls touched before saving".
- New helper specs as named. `public-api.spec.ts` is not edited.
- `E2E/objects-stale-conflict.spec.ts`: `fillTitle` locates `mat-expansion-panel-header` and `mat-expansion-panel sq-dynamic-field` (:9, :15 [C]); both go. Locate `fieldset[data-group="General"] input[data-field="title"]`, and if absent click `[data-action="add"]` inside that fieldset. Save and Edit buttons are unique, so `getByRole` stays.
- `E2E/automation-signals.spec.ts`: signals are in the folded More part, so open it first: `await page.locator('details.more > summary').click()` before `[data-signal=...]` in both tests. `getByRole('status')` and `div[role="alert"].sq-problem-banner` stay.

## Acceptance checks

- A1 `git grep -nE "window\.confirm|MatExpansion|mat-expansion|MatButtonModule" -- sequeless-ui/projects/objects sequeless-ui/projects/automation/src/lib/signal-catalogue sequeless-ui/e2e`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A2 `git grep -nE "ProtoJoin|proto-join|sq-proto|Proto[A-Z]|injectVariant" -- sequeless-ui/projects/objects sequeless-ui/projects/automation`. Pass: exit 1 (D1 slice).
- A3 `git grep -n "sq-object-related" -- sequeless-ui/projects/objects/src/lib/detail/object-detail.component.ts`. Pass: exit 0 (the slot id). EXPECTED TO FAIL BEFORE CHANGE.
- A4 `git grep -n "openConfirm" -- sequeless-ui/projects/objects/src/lib/detail/object-detail.component.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A5 `git grep -n "derived" -- sequeless-ui/projects/objects/src/lib/detail/object-detail.store.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A6 D4 gate passes. Fail: any non-zero exit.
- A7 Observable fact, not run here: open an object, press Edit, and each set relationship shows its label. This is D9.

## Not in this unit

- Related objects list, graph and "from the other side" content: U-OBJ-2.
- The picker's own change (label by id): U-PICKER. The field and dialog frame: U-FORMS-KIT.
- Transition label text on the server: A-TLABEL.
- Seeding picker labels from `references` without a request (left out, see U-PICKER).

## Rollback

Revert the PR. Nothing is published. If U-OBJ-2 has merged, revert it first; it relies on the slot and `derived`.

## If blocked

- `references` is missing on an object: render the bare id as chip text and log nothing. Report to A-LABELS.
- A transition has no `label` at run time (an old server): show the name. A-TLABEL is a hard dependency of this unit, so this is only a guard.
- The U-PICKER label lookup is not merged: edit still works with ids; do not copy its code here.
- `SqObjectDetail` members used by other units change shape: keep `store`, `form`, `editing`, `edit`, `cancel`, `save`, `delete` public as today.
