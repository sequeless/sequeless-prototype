# U-FORMS-KIT: shared field, dialog and dynamic form fields

- Repository: sequeless-prototype (`sequeless-ui`)
- Issues: Refs #290
- Wave: 3
- Depends on: U-COMPONENTS (it fills the barrel `KIT/components/index.ts` that U-TOKENS created empty, creates `components-exports.spec.ts`, and fills the style mixin this unit extends)
- Can run in parallel with: U-SHELL, U-GRAPH, U-OBJ-LAND, U-AUTO-LAND. U-ONT-SHARED and U-PICKER depend on this unit: they use `sq-field` with the inputs `label`, `note`, `hint`, `error`, `required`, `group` and `control`, all of which this unit ships.

Nothing was run while specifying: no build, test or server. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

Every form control in `@sequeless/ui-kit` uses one field, one dialog frame and one form layout, with no Material form controls left (D4, D12 part).
`sq-field`, `sq-dialog`, `SqConfirmDialog` and `openConfirm` are exported from the `components` barrel.
`sq-dynamic-field` and the nine field components, `sq-duration-field`, `sq-problem-banner` and `sq-conflict-dialog` use them.
Requirements beyond the prototype are met: aria on `sq-field`, a label that never wraps buttons, a field-level error for multi-value violations, boolean validators kept.

FORMS-REF for this unit is the branch head `origin/prototype/ux-variants`, commit `b75e23d` or later (`b75e23d` was read for this spec).
The head is later than commit `799563a` and already contains several fixes [C].

The index (5.6) agrees: at `b75e23d` these are already in FORMS-REF: `field.ts` renders `<div class="sq-field"><label class="sq-field-label" for>`, sets `aria-invalid` and `aria-describedby`, and `dynamic-field.ts` shows `arrayError()` [C].
Only "boolean validators kept" is still missing at the head [C] (`labelFor` is U-PICKER's). This unit copies the head, adds that fix and tests the four requirements in the Goal (aria, label by id, multi-value error, boolean validators).

## Owned files

New: `KIT/components/field.ts`, `KIT/components/field.spec.ts`, `KIT/components/dialog.ts`, `KIT/components/dialog.spec.ts`.
Edit (U-COMPONENTS owns the rest of these shared files; this unit is the later part):
- `KIT/components/index.ts` (part 3): add `export * from './field'; export * from './dialog';`.
- `KIT/components/components-exports.spec.ts` (part 2): add runtime keys `SqField`, `fieldErrorText`, `SqDialog`, `SqConfirmDialog`, `openConfirm`. `ConfirmDialogData` is type-only.
- `ui-kit/src/styles/_sq-components.scss` (part 3): the form and dialog rules, see Contract.
Edit, product code: `KIT/dynamic-field/dynamic-field.ts`; `KIT/dynamic-field/fields/field-{any-uri,boolean,date,date-time,decimal,duration,integer,string,time}.ts`; `KIT/duration-field/duration-field.ts`; `KIT/problem-banner/problem-banner.ts`; `KIT/conflict-dialog/conflict-dialog.ts`.
Edit, specs: the specs next to each of those files, listed under Tests required.
No deletions. The `mat-form-field` templates are replaced in place (6.2).

Reads only: `KIT/relationship-picker/**` (U-PICKER owns it), `KIT/util/validators.ts`, `KIT/util/wire-value.ts`, `ui-kit/src/public-api.ts` (U-TOKENS owns it; barrels need no edit there), `sequeless-shell/src/styles.scss`.

## Contract

Visual and behavioural reference. Read each file with `git show origin/prototype/ux-variants:<path>` (commit `b75e23d`), under `sequeless-ui/projects/ui-kit/src/`:
`lib/components/field.ts`, `lib/components/dialog.ts`, `lib/dynamic-field/dynamic-field.ts`, `lib/dynamic-field/fields/*.ts`, `lib/duration-field/duration-field.ts`, `lib/problem-banner/problem-banner.ts`, `lib/conflict-dialog/conflict-dialog.ts`.
Re-read the head when you start. The prototype session still changes it. Keep this contract where the head moved on.

Behaviours to keep, by file [C]:
1. `SqField` (`field.ts`): inputs `label` (required), `note`, `hint`, `error`, `required`, `group`, `control`. A server error (`errors['server']` string) wins over touched state; other errors show only after `touched` or `dirty` (`fieldErrorText`, :15-40 at the head).
2. Required mark: shown when `required()` or when `control.hasValidator(Validators.required)`.
3. Label by id: the label has `for` pointing at the first `input, select, textarea` in the host (an id `sq-fN` is assigned when it has none). With `group` the host gets `role="group"` and `aria-labelledby`, and the label has no `for`.
4. Aria: every projected control gets `aria-invalid="true"` while an error shows. Non-group fields get `aria-describedby` with the error and hint ids. The error element is `small.err[role=alert][data-field-error]`.
5. `SqDialog`: inputs `title` (required), `closable` (default true), output `dismiss`; a body slot and a `[sqDialogActions]` footer slot; a Back button (`data-action="back"`) on phones when closable.
6. `SqConfirmDialog` and `openConfirm(dialog, data): Observable<boolean>` resolve `true` only for the confirm button. Buttons carry `data-action="confirm"` and `data-action="cancel"`. `ConfirmDialogData` is `{title, message, confirm, danger?}`.
7. `SqDynamicField`: a list of values shows the label once, one row per value (`.sq-multi > .item[data-index]`) with a remove button (`data-action="remove"`, `aria-label="Remove value N"`), and `data-action="add"`. `arrayError()` shows a server violation set on the `FormArray` as `small.err`.
8. Native controls replace Material: `input[type=date]`, `input[type=time step=1]`, a date and a time box for DATE_TIME, a checkbox in `label.sq-check` for BOOLEAN, `sq-field [group]` around `sq-duration-field`. The `data-field`, `data-part` and `data-index` attributes stay as the specs on main use them.
9. `SqConflictDialog` uses `sq-dialog` with `closable=false`. Buttons keep `data-action="reapply"` and `data-action="discard"`; rows keep `tr[data-key]` and `td[data-col]`.
10. `SqProblemBanner` keeps `div[role=alert].sq-problem-banner`, `li[data-severity]` and `code`. Only its styles change.

Style rules. Apply the hunks of this diff to `_sq-components.scss`: `git diff 3020595 origin/prototype/ux-variants -- sequeless-ui/projects/ui-kit/src/styles/_sq-components.scss`.
They hold `.sq-field .req`, `.sq-error`, `.sq-field.invalid`, disabled states, `.sq-form`, `.sq-form-group`, `.sq-form-actions`, `.sq-field-row`, `.sq-duration`, `.sq-multi`, `.sq-chip > button` and the "Dialog and sheet" block [C].
`sq-field` and `sq-dialog` component styles use only `--sq-*` tokens.

What is dropped: the Material imports in the nine fields, `mat-hint` for derivations (it becomes `p.sq-hint[data-hint=derivation]`, already so at the head), the stale `MatSlideToggle` comments in `field-boolean.ts`.
Remove every comment that starts with "PROTOTYPE" from `field.ts` and `dialog.ts` and replace it with a plain description. D1 must pass.
Not dropped: `MatDialog` and `MAT_DIALOG_DATA`. Material stays as the dialog overlay [R].

No mock data and no API call is involved. The forms read `PropertyResponse` and write wire values as today.

## Steps

1. Create `KIT/components/field.ts` and `dialog.ts` from the head files, with plain header comments. Check: D1 pattern has no hit in these files.
2. Export both from `KIT/components/index.ts` and extend `components-exports.spec.ts`. Check: that spec passes with exactly the five new runtime keys (`SqField`, `fieldErrorText`, `SqDialog`, `SqConfirmDialog`, `openConfirm`).
3. Apply the `_sq-components.scss` hunks. Check: `git grep -n "sq-multi" -- sequeless-ui/projects/ui-kit/src/styles` finds the rule.
4. Rewrite `dynamic-field.ts` and the nine field templates from the head. Check: `git grep -nE "mat-form-field|mat-label|mat-error|mat-hint|matInput|mat-slide-toggle|matDatepicker" -- sequeless-ui/projects/ui-kit/src/lib/dynamic-field` finds only comments that the same PR rewrites, then none. Aim for none.
5. In `field-boolean.ts` delete the `afterNextRender` block and its import. Update the file comment. The control keeps `Validators.required` for a mandatory boolean. Check: the new boolean spec case "keeps Validators.required".
6. Apply the head changes to `duration-field.ts` (host class `sq-duration`, `inputmode="numeric"`), `problem-banner.ts` (styles) and `conflict-dialog.ts` (`sq-dialog`, width 720px). Check: conflict-dialog spec passes with its `data-action` queries unchanged.
7. Rewrite the specs listed below. Check: `ng test ui-kit` passes.
8. Check that every name this PR exports is reachable from the package root: `git grep -n "components" -- sequeless-ui/projects/ui-kit/src/public-api.ts` lists the barrel export (U-TOKENS). Pass: exit 0. Fail: add nothing here and report to U-TOKENS (R3).

## Tests required

Gate (D4): from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E specs are not touched here and are not run in CI.

New specs:
- `KIT/components/field.spec.ts`: "shows the label with a required mark for a required control", "ties the label to the control by id", "does not wrap a button in the label" (a button beside the input is outside `label`), "sets aria-invalid when an error shows", "links the error and the hint with aria-describedby", "a server error shows before the control is touched", "a touched required control shows 'A value is required.'", "a group field has role group and no label for", `fieldErrorText` pins these exact strings, which U-FORMS-ONT and others rely on: required "A value is required.", integer "Enter a whole number.", url "Enter a valid URI, for example https://example.org/page.", pattern "Use letters, digits, _ and - only, starting with a letter.", duplicate "That name is already used.", any other "This value is not valid."; a server string wins; an untouched control gives an empty string.
- `KIT/components/dialog.spec.ts`: "renders the title, body and actions slots", "Back emits dismiss when closable", "no Back when closable is false", "openConfirm resolves true on confirm", "resolves false on cancel and on dismissal", "danger shows the danger button".
- Extend `dynamic-field.spec.ts`: "shows a server error set on the FormArray at the field" and "list rows keep an accessible name for each remove button".
- Extend `field-boolean.spec.ts`: "keeps Validators.required on a mandatory control" and "keeps a custom validator after the first render" (the control is validated for `required` after a `setValue(null)`).

Specs that query Material elements and must be rewritten (grep count of matching lines on main in brackets; explorer 13c counted slightly more):
- `field-any-uri.spec.ts` [9]: `mat-label` to `label.sq-field-label`; `mat-error` to `[data-field-error]`.
- `field-boolean.spec.ts` [9]: `mat-slide-toggle[data-field]` and the switch button become `input[type=checkbox][data-field]`; the test "does not render a mat-form-field" stays.
- `field-date.spec.ts` [7]: `mat-form-field`, `mat-datepicker-toggle` and datepicker tests become native `input[type=date]` tests (`dayText`, `parseDay`).
- `field-date-time.spec.ts` [4], `field-time.spec.ts` [4]: `mat-form-field` and `mat-label` become `sq-field` and `label.sq-field-label`.
- `field-decimal.spec.ts` [3], `field-integer.spec.ts` [3], `field-string.spec.ts` [2]: `mat-label` query only.
- `field-duration.spec.ts` [3]: `legend` becomes `label.sq-field-label` inside `[role=group]`.
- `dynamic-field.spec.ts` [1]: the comment on `mat-hint`; the test already queries `[data-hint=derivation]`.
- `duration-field.spec.ts`, `problem-banner.spec.ts`, `conflict-dialog.spec.ts`: no Material element queries. The conflict spec mocks `MatDialog` and `MatDialogRef`, which stay valid. Rerun them and fix only what breaks.
None of these specs mocks `window.confirm`; that is in `object-detail.component.spec.ts` (U-OBJ-1).

## Acceptance checks

- A1 `git grep -nE "mat-form-field|mat-label|mat-error|matInput|mat-slide-toggle|matDatepicker" -- sequeless-ui/projects/ui-kit/src/lib/dynamic-field sequeless-ui/projects/ui-kit/src/lib/duration-field`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A2 `git grep -n "afterNextRender" -- sequeless-ui/projects/ui-kit/src/lib/dynamic-field/fields/field-boolean.ts`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- A3 `git grep -n "aria-invalid" -- sequeless-ui/projects/ui-kit/src/lib/components/field.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- A4 `git grep -nE "PROTOTYPE|Proto[A-Z]" -- sequeless-ui/projects/ui-kit/src/lib/components`. Pass: exit 1.
- A5 `git ls-files sequeless-ui/projects/ui-kit/src/lib/components/field.spec.ts sequeless-ui/projects/ui-kit/src/lib/components/dialog.spec.ts` lists both. Pass: two lines.
- A6 D4 gate passes. Fail: any spec still queries a removed element.

## Not in this unit

- The relationship picker restyle, the by-id label lookup and clearing a single value: U-PICKER (the head already clears a non-required single value).
- Mapping server violations onto controls in the detail form, and `openConfirm` for delete: U-OBJ-1.
- The ontology dialogs on `sq-dialog`: U-FORMS-ONT. The design-system page parts: U-DESIGN.
- The `field-date-time.ts` import order defect (cosmetic, index Section 9).

## Rollback

Revert the PR. Nothing is published. The pages that use `sq-field` merge later, so a revert before them is clean. After they merge, revert them first.

## If blocked

- The head moved and differs from this spec: follow the head for look and markup, this spec for the four requirements, and say so in the PR.
- U-COMPONENTS has not landed the barrel or mixin: wait. If its barrel names differ, adapt the export lines to its names and note it.
- The `_sq-components.scss` hunks do not apply because U-COMPONENTS moved the sections: add the same rules at the end of the form section and keep the class names.
- A Material dialog token breaks `ng test` (no animations provider): provide `provideNoopAnimations()` in the spec, as the conflict spec does.
