# U-TYPE: type editor (variant A, inline guidance)

- Repository: sequeless-prototype (`sequeless-ui`, projects `ontology`, `rdf`, and `e2e`).
- Issues: `Refs #290`.
- Wave: 5.
- Depends on: U-ONT-SHARED (the shared controls, hints and change card); U-CORE (models); U-E2E (the e2e files it edits exist and the cleanup is in); U-FORMS-KIT (`sq-field`, `sq-dialog`).
- Can run in parallel with: U-PICKER, U-RES-1, U-ONT-LAND.

Nothing was run while specifying this unit: no build, test, server or browser. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

`/ontology/:type` shows type editor A of the prototype on real data and keeps what main could do that A lacks (decision 17): add a field, 422 issues shown at the field, the lifecycle edited on `/automation/:type`, derivations and new types through "Edit as Turtle". The old tabbed editor, its forms and the state machine editor are deleted. Serves D4 and the type-editor part of D12.

## Owned files

Paths start at `sequeless-ui/projects/ontology/src/` unless shown.

- `lib/type-editor/type-editor.ts`, `type-editor.spec.ts`: edit (rewritten in place; class `SqTypeEditor`, selector `sq-type-editor` kept; the page host).
- `lib/type-editor/type-guided.ts`, `type-guided.spec.ts`: new (`SqTypeGuided`, selector `sq-type-guided`, the body; this is the prototype's `ProtoTypeA`).
- delete: `lib/type-editor/class-form.ts`, `class-form.spec.ts`, `property-list.ts`, `property-list.spec.ts`, `property-editor.ts`, `property-editor.spec.ts`, `property-form.ts`, `property-form.spec.ts`.
- delete: `lib/state-machine-editor/state-machine-editor.ts`, `state-machine-editor.spec.ts` (the folder disappears).
- `lib/ontology.routes.spec.ts`: edit (part first; U-AUTO-EDIT is second and removes only leftovers). It names `sq-class-form` and the extension point, which this unit removes.
- `public-api.ts`: edit, part 2 (after U-ONT-SHARED). Remove lines 20 to 23 (`class-form`, `property-form`, `property-editor`, `property-list`) and line 25 (`state-machine-editor/state-machine-editor`) of the main file [C]. Keep line 19 (`type-editor/type-editor`) and line 24 (`add-property-dialog`). Add none.
- Under `sequeless-ui/projects/rdf/`: `src/lib/edits.ts`: edit (delete `setDerivation`, lines 296 to 369 with its comment, and `DerivationSpec` from the import on line 4). `src/lib/model.ts`: edit (delete `DerivationSpec`, lines 156 to 159). `src/lib/edits.spec.ts`: edit (delete `setDerivation` and `DerivationSpec` from the imports at lines 25 and 31, and the `describe('setDerivation')` block, lines 434 to 528). `src/public-api.spec.ts`: edit (delete line 42, `setDerivation: 'function'`; this unit owns that pinned export list for every rdf export it deletes). `src/public-api.ts` uses `export *` and needs no edit.
- `sequeless-ui/e2e/deep-link-ontology.spec.ts` (created by U-E2E): edit. `sequeless-ui/e2e/ontology-edit-import.spec.ts`: edit, part 2.

Kept on purpose: `OntologySession`, `ControlRegistry`, `issues/**`, `type-editor/add-property-dialog.ts` and its spec (restyled later by U-FORMS-ONT), rdf `addAttributeProperty` and `addRelationshipProperty`.

Reads only: `lib/shared/*` (U-ONT-SHARED), `lib/session/ontology-session.ts`, `lib/issues/control-registry.ts`, `lib/import-result/import-flow.ts`, `lib/testing/fixture.ts`, `UI/ui-kit` components as merged.

## Contract

Visual and behaviour reference: `git show 3020595:sequeless-ui/projects/ontology/src/lib/prototype/<file>`.

- `type-variant-a-guided.ts` (134 lines): the body (`ProtoTypeA`).
- `type-editor-prototype.ts` (72 lines): the host, lines 30-42 and 50-71 only. Its `?variant` branches, `VARIANTS` and the original-editor branch (`:31-32`) are dropped.

Behaviours to keep, one by one:

1. Inline guidance (`type-variant-a-guided.ts:25-35,50`; shared parts): every control shows its own sentence from `HINTS`; the type label shows `typeLabel.what` and `.effect` (`:29`); the page says what the order arrows do (`:50`). Each field reads back as one sentence plus position and "names the object" (`:57`).
2. One "How many values" control per field: `sq-field-settings` contains `sq-how-many` (`:63`; shared). No separate "Required" and "Several values" boxes.
3. Field order arrows (`:51-61`): own fields only, up and down buttons in each summary, with `data-move`, disabled at the first and last row, `aria-label` "Move X up/down", `preventDefault` so the details do not toggle. The rule is `typeEditing().move` (shared, `hints.ts:351-364`): the field swaps among the position numbers the type's own fields already hold. Inherited fields never move. When positions are missing or shared, 1..n is written.
4. Card preview (`:40-45`): `details.sq-card.preview[open]` titled "Card preview", with `sq-card-preview`. On wide screens it is a sticky right column (`:117-118`); on phones it comes first in the grid.
5. Inherited fields (`:70-88`): one section per super-type, nearest first, "From X, N inherited, read-only here", each field as a line with sentence, position, hidden and name marks, a link "Edit them on X" to `/ontology/<super-type name>` (`:75`).
6. Links to the statements editor (`:36,64,83`): `/ontology/raw` with query `thing=<type IRI or field IRI>` from the type, from each own field and from each inherited field.
7. `?field=` (`:52,127-133`): each field is a `details.prop` with `data-prop=<local name>` (`:52`; the e2e specs use this hook); a field whose IRI or local name equals the parameter opens, and the page scrolls it into view after render. The statements editor links here with the local name (`turtle-variant-b-statements.ts:144`); this editor links there with the IRI.
8. Facts under the type label (`:31-35`): API name, IRI, "Abstract: …" or "Concrete: …", and the sentence that name, abstract flag and super-types are changed as statements.
9. Header (`type-editor-prototype.ts:34,67`): `sq-page-header` with the type label as title, the lead "The fields of this type and how each one behaves for the people using its objects.", crumbs "Ontology" (link `/ontology`) then the label. Loading text: "Loading the ontology…" (`:41`). The type is found in the session store by exact IRI or an IRI ending in `#name` or `/name` (`:59`), so a type that exists only as an unsaved edit can be edited.
10. The change card is the first element of the body (`:21`).
11. Per-field flags, "names the object" (attributes only), derived-field read-only lock and "no effect while a list": all from `sq-field-settings` (shared).

Gaps of A that this unit fills (decision 17), each with its replacement:

- Add field. Main's `SqPropertyList.add()` (`property-list.ts:36-61`) is the model: open `openAddProperty(dialog, { kind, typeIri, targets: readClasses(store).map(c => ({iri, label: c.label ?? c.iri})), existingIris: readProperties(store).map(p => p.iri) })`; on a result call `session.apply(addAttributeProperty(store, result))` or `addRelationshipProperty`. Two buttons in the "Fields" header with the same `data-action` values as main (`add-attribute`, `add-relationship`). After the apply, the new field opens and scrolls into view. `SqAddPropertyDialog` is unchanged here.
- 422 routing. The label controls of the type (`sq-field [control]`) and of each field (inside `sq-field-settings`) are registered with `ControlRegistry` under their subject IRI. Main did the same in `class-form.ts:58-59` and `property-editor.ts:100-101`. After a rejection, a field whose IRI is among `session.lastRejection()` subjects opens (`[attr.open]`). Issues without a registered subject stay in the banner (`ImportFlow` already does this).
- Lifecycle. A section "Lifecycle": when `readStateMachine(store, typeIri)` exists, the number of states and transitions and a link to `/automation/<type name>` ("Edit the lifecycle in the automation editor ›", `data-action="open-lifecycle"`). When there is none, say so and link to `/ontology/raw?view=code`.
- Derivations and new types. A field with `view.derivation` shows a note "Computed by a rule (rollup or plugin). Rules are edited as Turtle." with a link to `/ontology/raw?view=code` (`data-action="edit-derivation"`). The Fields header carries a hint "To add a type or change a rule, use Edit as Turtle ›" with the same link. There is no form for derivations (Section 8 item 1).

Mock or faked: nothing on this page is mocked. Hint copy is hand-written (index Section 9). Dropped: `?variant=`, the switcher, variant B (`type-variant-b-explain.ts`), the original tabbed editor, the `type-extra` panel slot, `TypesClient.list()` as the type lookup (the session is the source; the types request is no longer made here).

## Steps

1. Create `type-guided.ts` from `ProtoTypeA`: inputs and template per behaviours 1 to 8, 10, 11, using `sq-field` for the type label and registering its control (`typeLabel`) under the type IRI. Check: `type-guided.spec.ts`.
2. Add the four gap features above. Check: the spec cases named "add", "server issue", "lifecycle", "derived".
3. Rewrite `type-editor.ts` as the host (behaviour 9; call `scrollPageToTop()` from `@sequeless/ui-kit` once on creation, as the other page units do): keep `type = input<string>()`, route param `type`, and `registry.clear()` on type change and on destroy (as `type-editor.ts:80-90`). Drop `TypesClient`, tabs, `ONTOLOGY_EDITOR_PANELS` and `NgComponentOutlet`. Show `sq-problem-banner` for `session.loadError()`. Check: `type-editor.spec.ts`.
4. Delete the files in "Owned files" and remove the five export lines. Before each delete run `git grep -n "<ClassName>\|<file stem>" -- sequeless-ui/projects sequeless-ui/e2e` and confirm that only the deleted files and the lines above match. Names to check: `SqClassForm`, `SqPropertyList`, `SqPropertyEditor`, `SqPropertyForm`/`propertyToForm`/`diffPropertyForm`, `SqStateMachineEditor`. [C: on main only `type-editor.ts` and `public-api.ts` import them outside their own files; automation imports none of them.]
5. rdf: delete `setDerivation` and its type, spec block and pinned export (Owned files). Run `git grep -n "setDerivation\|DerivationSpec" -- sequeless-ui` first; the only callers on main are `property-form.ts` (deleted in this unit) and the rdf files [C]. Check: the same grep exits 1 afterwards.
6. Edit `ontology.routes.spec.ts`: in "lands :type on the type editor" look for `sq-type-guided` instead of `sq-class-form`; delete the test "renders panels contributed through the extension point" and the imports `provideOntologyEditorPanel`, `OntologyEditorPanelContext`, `input`, `Component` and the `StubExtra` class if unused. Leave the `TURTLE_EDITOR` provider (line 48) in place; U-AUTO-EDIT, the last unit on this file, removes it if nothing needs it. Where the spec stubs `OntologyClient`, provide both `load` and `getWithEtag` (`of({ turtle: FIXTURE_TTL, etag: null })`). Check: spec passes.
7. e2e by reading (not run in CI). `deep-link-ontology.spec.ts`: replace the locator `.sq-ontology-toolbar` by `[data-way="statements"]`. `ontology-edit-import.spec.ts`: replace `ownerEditor` by `page.locator('details[data-prop="owner"]')`; open it by clicking its `summary`; edit `[data-label]`; open the type with `page.locator('[data-type="<type>"] [data-way="fields"]').click()`; in the second test replace `.sq-server-error` by `[data-field-error]` inside the same `details`. Keep the cleanup that U-E2E added.

## Tests required

- `type-editor/type-guided.spec.ts` (new) cases: "shows the change card, type facts and label"; "relabels the type on change and ignores an empty label"; "lists own fields in position order with a sentence"; "arrows move own fields and are disabled at the ends"; "an arrow press does not toggle the details"; "inherited fields are read-only, grouped by super-type, with a link to it"; "the card preview follows a move"; "statements links carry thing for the type, a field and an inherited field"; "field parameter opens a field by IRI and by local name"; "add attribute opens the dialog with kind, type, targets and existing IRIs, applies the delta and opens the new field"; "add relationship offers every class as target"; "cancelling the dialog changes nothing"; "a derived field shows the Turtle note and its read-only flag is locked"; "the lifecycle section links to the automation page, or says there is none"; "a server issue on a field shows at its label and opens it; one on the type shows at the type label; an unmatched issue is not claimed"; "controls are registered and unregistered on destroy".
- `type-editor/type-editor.spec.ts` (rewrite; every `OntologyClient` stub provides both `load` and `getWithEtag`) cases: "resolves a name, an IRI and an unsaved type from the session"; "reports an unknown type"; "shows the page header with crumbs"; "shows the load error banner"; "does not call TypesClient"; "clears the control registry on type change and on destroy".
- `ontology.routes.spec.ts`, rdf specs: as in steps 5 and 6.
- Existing specs deleted with their files: the eight in Owned files. Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E specs are edited by reading and are not run in CI.

## Acceptance checks

- `git grep -nE "SqClassForm|SqPropertyList|SqPropertyEditor|SqStateMachineEditor|sq-class-form|sq-property-list|sq-property-editor|sq-state-machine-editor" -- sequeless-ui/projects sequeless-ui/e2e`. Pass: exit 1, no output. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "setDerivation\|DerivationSpec" -- sequeless-ui`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- `git ls-files sequeless-ui/projects/ontology/src/lib/state-machine-editor`. Pass: empty output.
- `git grep -n "data-action=\"add-attribute\"\|data-action=\"open-lifecycle\"\|data-action=\"edit-derivation\"" -- sequeless-ui/projects/ontology/src/lib/type-editor`. Pass: three distinct matches in `type-guided.ts`.
- `git grep -nIE "sq-proto|Proto[A-Z]|[?&]variant=" -- sequeless-ui/projects/ontology/src/lib/type-editor`. Pass: exit 1.
- D4 passes.

## Not in this unit

- The statements editor and "Edit as Turtle": U-TURTLE. Until it merges, `/ontology/raw?thing=` and `?view=code` open the old raw page (harmless).
- Deleting `extension/editor-panels.ts`, `ONTOLOGY_EDITOR_PANELS`, the trigger editors and `provideAutomationEditors()`: U-AUTO-EDIT. The panel slots `transition-trigger` and `transition-guard` have no host after this unit; no one else rendered them.
- Deleting `raw/raw-turtle-tab.ts`: U-TURTLE.
- Restyling `SqAddPropertyDialog`: U-FORMS-ONT.
- A lifecycle editor. This unit removes the state-machine tab, and U-AUTO-EDIT brings the new editor two waves later. In between, a lifecycle is edited as Turtle only (index Section 8; default: schedule U-TURTLE and U-AUTO-EDIT right after U-TYPE).
- Editing derivations in a form, or a form to create types (decision 17).
- `projects/ontology/README.md` still names the old editors; U-AUTO-EDIT edits that line (its unit file lists README line 7).

## Rollback

Revert the PR. The deleted files return with it. No published artifact is involved.

## If blocked

- `sq-field` or `sq-dialog` have other inputs after U-FORMS-KIT: read `UI/ui-kit/src/lib/components/field.ts` as merged and adapt; the `data-*` hooks above stay.
- `git grep` finds a caller of a file to delete: keep that file, remove it from the delete list and say so in the PR.
- `ControlRegistry.reveal` cannot scroll a folded field: open the field first (the `[attr.open]` rule) and call `reveal` in `afterNextRender`; do not edit the registry.
- U-E2E has not merged: the e2e edits cannot be made; skip step 7 and say so in the PR.
