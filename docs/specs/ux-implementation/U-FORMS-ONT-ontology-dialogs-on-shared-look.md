# U-FORMS-ONT: ontology dialogs and import bar on the shared look

- Repository: sequeless-prototype (`sequeless-ui`, project `ontology`).
- Issues: `Refs #290`.
- Wave: 9 (last).
- Depends on: U-ONT-SAVE (it changed the same dialog and bar files first and added `sq-server-check`, the stale options and the Turtle link); U-TYPE (the add-field flow that opens `SqAddPropertyDialog`); U-FORMS-KIT (`sq-field`, `sq-dialog`, form classes).
- Can run in parallel with: none.

Nothing was run while specifying this unit: no build, test, server or browser. The forms pass was not verified in a browser by anyone (index Section 8 item 6). Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

The ontology dialogs and the import bar use the shared look: the review dialog, the import-result dialog and the add-field dialog sit in `sq-dialog` (a card on wide screens, a sheet on phones), fields use `sq-field`, buttons use `.sq-btn`, the diff groups are `details` cards, and no ontology template uses a Material form control, button or expansion panel. Material stays only as the dialog overlay (`MatDialog`, `MAT_DIALOG_DATA`, `MatDialogRef`). Behaviour, `data-*` hooks and U-ONT-SAVE's additions do not change. Serves D4 and the Material part of D12 for this project.

## Owned files

Paths start at `sequeless-ui/projects/ontology/src/lib/`.

- `diff-preview/diff-preview.ts`, `diff-preview/diff-preview-dialog.ts`, `diff-preview/diff-preview.spec.ts`: edit (part 2; U-ONT-SAVE had part 1).
- `import-result/import-bar.ts`, `import-result/import-result.ts`, `import-result/import-bar.spec.ts`, `import-result/import-result.spec.ts`: edit (part 2).
- `type-editor/add-property-dialog.ts`, `type-editor/add-property-dialog.spec.ts`: edit (this unit is the only writer of these two files; U-TYPE leaves them untouched).

Reads only: `diff-preview/server-check.ts` and `import-result/import-flow.ts` (do not change); `UI/ui-kit/src/lib/components/{field,dialog,notice}.ts` as merged; `import-result/import-flow.ts`.

## Contract

Visual reference: FORMS-REF, the prototype branch head. This spec was read at commit `b75e23d` of the branch (the head when written; it is newer than `799563a`, the minimum). Read the head again when you start; the prototype session still fixes defects. Show what changed on the branch for these files with
`git diff origin/main...origin/prototype/ux-variants -- sequeless-ui/projects/ontology/src/lib/diff-preview sequeless-ui/projects/ontology/src/lib/import-result sequeless-ui/projects/ontology/src/lib/type-editor/add-property-dialog.ts`
(read with `git show origin/prototype/ux-variants:<path>`). Apply those visual changes by hand on top of the current files. Do not copy the branch files over them: that would drop U-ONT-SAVE's `sq-server-check`, the dialog options and the bar link.

Behaviours to keep or produce, file by file (line numbers at `b75e23d`):

1. `diff-preview-dialog.ts` (`:11-44`): `sq-dialog` with title "Review changes" and `(dismiss)` closing with `false`; the lead sentence "What import will change on the server: each subject that differs, then the whole document side by side." (`:17`); then `sq-diff-preview`; footer slot with Import (`.sq-btn.primary`, `data-action="import"`, closes `true`) and Cancel (`.sq-btn`, `data-action="cancel"`, closes `false`). Keep U-ONT-SAVE's `<sq-server-check>` between the lead and the diff. The overlay options `width: '960px'`, `maxWidth: '100vw'` (`:37-41`) so a phone gets a full sheet. Keep the data shape of `openDiffPreview(dialog, diff, options?)`.
2. `diff-preview.ts` (`:7-45`): empty state `<p class="sq-empty">No changes.</p>`; one `details.sq-card.sq-more.subject[data-subject]` per changed subject with a summary of the code span, an accent badge `+n` and a danger badge `−n`; removed lines `pre.sq-removed` and added lines `pre.sq-added` on the danger and success container tokens; heading "The whole document" (`.sq-label`); the text diff in a bordered box. No `mat-accordion`, no `mat-expansion-panel`.
3. `import-bar.ts` (`:10-41`): `div.sq-actions.sq-import-bar` with Undo and Redo as `.sq-btn.quiet` (`data-action="undo"`, `"redo"`) and "Review & import" as `.sq-btn.primary` (`data-action="import"`), `type="button"`; the banner under it with `margin-top: 8px`. Keep the "Show line L in Edit as Turtle" link that U-ONT-SAVE added, as a `.sq-btn.quiet` link below the banner. No `MatButtonModule`.
4. `import-result.ts` (`:8-41`): `sq-dialog` titled "Ontology imported"; a `sq-notice` of kind `success`, or `attention` when the ontology is not consistent, saying "N types loaded; the ontology is [not ]consistent."; each issue as `p.sq-hint.sq-import-warning` with the subject in `code.sq-code`; Close as `.sq-btn.primary` (`data-action="close"`); `width: '560px'`, `maxWidth: '100vw'`. The class `sq-import-warning` stays (the spec uses it).
5. `add-property-dialog.ts` (`:30-113`): `sq-dialog` with title "Add attribute" or "Add relationship" (`[title]="'Add ' + data.kind"`); a `form.sq-form` with `novalidate` and a hidden submit button, so Enter submits only a valid form; `sq-field` "Name" bound to the control with the hint "The name in the API and in Turtle. Letters, digits, _ and -; it cannot be changed later."; `sq-field` "Label" with `note="(optional)"` and the hint "The name people see on forms, columns and filters."; for an attribute `sq-field` "Datatype" with a native `select[data-field="datatype"]`; for a relationship `sq-field` "Target type" with `select[data-field="target"]`; footer Add (`.sq-btn.primary`, `data-action="add"`, disabled while invalid) and Cancel (`data-action="cancel"`, closes `undefined`); `width: '480px'`, `maxWidth: '100vw'`. Keep `DATATYPES`, `namespaceOf`, `AddPropertyDialogData`, `AddPropertyResult`, `openAddProperty` and the `data-field` names unchanged: U-TYPE calls them.
6. Required behaviour beyond the branch (index 5.6, from U-FORMS-KIT): `sq-field` sets `aria-invalid` and links its error by `aria-describedby`; the label is tied to the control by id; a duplicate name and an invalid pattern show the text that `fieldErrorText` returns in U-FORMS-KIT as merged (read it; do not hard-code the sentences in this unit's specs, assert that the error element `[data-field-error]` appears and the input has `aria-invalid`). Do not add your own error element.

What is mock or faked: nothing. Dropped: `MatDialogModule` content directives (`mat-dialog-title`, `mat-dialog-content`, `mat-dialog-actions`), `MatButtonModule`, `MatFormFieldModule`, `MatInputModule`, `MatExpansionModule`, the `.sq-form-error` span, `provideNoopAnimations()` where only Material form controls needed it in specs.

## Steps

1. Restyle `add-property-dialog.ts` as in behaviour 5 and 6. Check: its spec cases below.
2. Restyle `diff-preview.ts`, then `diff-preview-dialog.ts` (behaviours 1 and 2), keeping `sq-server-check`. Check: diff-preview spec.
3. Restyle `import-bar.ts` and `import-result.ts` (behaviours 3 and 4). Check: bar and result specs.
4. Update the specs: `mat-expansion-panel[data-subject]` becomes `details[data-subject]` in `diff-preview.spec.ts` (the two queries at lines 48 and 71, and the "no panel" assertion in the empty case); the dialog specs keep their `MAT_DIALOG_DATA` and `MatDialogRef` mocks. Check: gate.
5. Confirm no Material form markup remains in the project (acceptance checks).

## Tests required

- `diff-preview/diff-preview.spec.ts`: change the selector as in step 4; add "renders the added and removed counts as badges"; "the server check shows above the diff when options carry a check" (keeps U-ONT-SAVE's behaviour under the new markup).
- `import-result/import-bar.spec.ts`: existing cases stay (they query `data-action`); add "the buttons are `.sq-btn` and have type button".
- `import-result/import-result.spec.ts`: keep the three cases; add "an inconsistent ontology shows an attention notice" and "the dialog has the title Ontology imported".
- `type-editor/add-property-dialog.spec.ts`: keep the existing cases (they use `data-field` and `data-action` [C]); add "an invalid name shows a field error after blur and sets aria-invalid on the input", "a duplicate name shows a field error", "Enter in a valid form adds; in an invalid one it does not", "the title says Add attribute or Add relationship".
- Existing specs that must still pass unchanged: the other ontology specs. E2E: no edit; `ontology-edit-import.spec.ts` finds the dialogs by `getByRole('dialog')` and `data-action`, which stay [I]. E2E is not run in CI. Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`).
- After merge a person checks the three dialogs visually once (index Section 8 item 6); say in the PR that no browser check was made.

## Acceptance checks

- `git grep -nE "mat-dialog-|mat-button|mat-flat-button|mat-form-field|matInput|matNativeControl|mat-expansion|mat-accordion|MatFormField|MatInputModule|MatButtonModule|MatExpansionModule|MatDialogModule" -- sequeless-ui/projects/ontology/src`. Pass: exit 1, no output. Fail: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "@angular/material" -- sequeless-ui/projects/ontology/src ':!*.spec.ts' | grep -v "@angular/material/dialog"`. Pass: no output.
- `git grep -n "sq-dialog" -- sequeless-ui/projects/ontology/src/lib/diff-preview sequeless-ui/projects/ontology/src/lib/import-result sequeless-ui/projects/ontology/src/lib/type-editor/add-property-dialog.ts`. Pass: three files match. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "sq-server-check" -- sequeless-ui/projects/ontology/src/lib/diff-preview/diff-preview-dialog.ts`. Pass: exit 0 (U-ONT-SAVE's element survived).
- `git grep -n "show-in-turtle" -- sequeless-ui/projects/ontology/src/lib/import-result/import-bar.ts`. Pass: exit 0.
- D1 and D4 pass.

## Not in this unit

- The review flow itself, If-Match, dry run, positioned errors: U-ONT-SAVE.
- The shared field, dialog and notice components: U-FORMS-KIT and U-COMPONENTS.
- The type editor, statements editor and Turtle editor: they were built on the shared look already.
- The relationship picker, object forms and conflict dialog: U-PICKER, U-OBJ-1, U-FORMS-KIT.
- Replacing Material for the dialog overlay itself. The overlay, focus trap and Escape stay with `MatDialog` (the frame says so, `dialog.ts` header at `b75e23d`).
- The `projects/ontology/README.md` text about the old editors (U-AUTO-EDIT edits it).

## Rollback

Revert the PR. The previous dialogs return; U-ONT-SAVE's logic is untouched by this unit.

## If blocked

- The branch head changed since `b75e23d`: follow the head and the requirements in behaviours 1 to 6 where they differ; note the commit you read in the PR.
- A U-FORMS-KIT component has another input name: read `UI/ui-kit/src/lib/components/` as merged; keep the `data-*` hooks.
- `sq-dialog` inside the Material container shows no focus trap in a spec: specs mock `MatDialogRef`; do not test the overlay.
- Material form code appears in a file you do not own (for example `text-diff-view.ts`): leave it, report it in the PR.
