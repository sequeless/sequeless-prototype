# U-ONT-SHARED: shared parts of the ontology editors

- Repository: sequeless-prototype (`sequeless-ui`, project `ontology`).
- Issues: `Refs #290`.
- Wave: 4.
- Depends on: U-COMPONENTS (it supplies `SqChangeCardFrame`, `SqNotice` and the `.sq-btn`, `.sq-card`, `.sq-hint` classes this unit uses); U-FORMS-KIT (`sq-field`, decision 28: one field component everywhere).
- Can run in parallel with: U-PICKER, U-OBJ-LAND, U-AUTO-LAND.

Nothing was run while specifying this unit: no build, test, server or browser. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

The pieces that the type editor (variant A), the statements editor (Turtle variant B) and the landing page all use exist once, in `UI/ontology/src/lib/shared/`, with tests, and without any prototype name. Nothing on main uses them yet, so main behaves as before (rule R1). Later units import them by relative path. Serves D4 and D1 (no `Proto*`, `sq-proto`, `variant` names).

## Owned files

Paths start at `sequeless-ui/projects/ontology/src/`.

- `lib/shared/change-card.ts`, `lib/shared/change-card.spec.ts`: new.
- `lib/shared/hints.ts`, `lib/shared/hints.spec.ts`: new.
- `lib/shared/field-controls.ts`, `lib/shared/field-controls.spec.ts`: new.
- `lib/shared/turtle-helpers.ts`, `lib/shared/turtle-helpers.spec.ts`: new.
- `public-api.ts`: edit, part 1 (first of four writers: U-ONT-SHARED, U-TYPE, U-TURTLE, U-AUTO-EDIT). This unit adds one line and removes none:
  `export * from './lib/shared/change-card';` after line 27 [C: file has 27 lines on main]. Automation imports `SqChangeCard` from `@sequeless/ontology`, so it must be public. Nothing else in `shared/` is exported.

Reads only: the prototype files named below; `UI/ui-kit/src/lib/components/` as merged by U-COMPONENTS; `UI/rdf/src/lib/{projections,edits,vocabulary,model}.ts`; `UI/ontology/src/lib/{session/ontology-session.ts,import-result/import-bar.ts,issues/control-registry.ts,testing/fixture.ts}`.

## Contract

Visual and behaviour reference (read with `git show 3020595:<path>`), all under `sequeless-ui/projects/ontology/src/lib/prototype/`:

- `change-card.ts` (23 lines): the change card.
- `field-controls.ts` (244 lines): `ProtoHowMany`, `ProtoFieldSettings`, `ProtoCardPreview`.
- `hints.ts` (385 lines): copy and `typeEditing`.
- `turtle-helpers.ts` (238 lines): reading helpers for both Turtle editors.

Renames (D1 forbids the old names): `ProtoHowMany` to `SqHowMany` (`sq-how-many`), `ProtoFieldSettings` to `SqFieldSettings` (`sq-field-settings`), `ProtoCardPreview` to `SqCardPreview` (`sq-card-preview`), type `TypeEditing` stays. `SqChangeCard` (`sq-change-card`) keeps its name. Drop every "PROTOTYPE, throwaway" header comment; say what the file does.

Behaviours to keep, one by one:

1. Change card (`change-card.ts:17-23`): wraps the real `SqImportBar` in `SqChangeCardFrame` with `[dirty]="session.dirty()"`. It shows no count, because the session does not expose one (`:6`).
2. Cardinality presets (`hints.ts:159-164`): four presets, `0..1`, `1..1`, `0..many`, `1..many`; anything else is "Custom".
3. `SqHowMany` (`field-controls.ts:17-111`): one `<select data-cardinality>` with the presets plus "Custom…"; a custom range shows `data-min` and `data-max` number inputs (`:33-43`). `custom()` (`:95-110`) rejects non-whole or negative numbers, a maximum below `max(min, 1)`, and a maximum other than 1 on a functional property (`owl:FunctionalProperty`). Valid input calls `edit().setCardinality(row, {min, max})`. A functional field disables presets with `max !== 1` (`:29`). A list shows the warning "cannot be filtered, sorted or used as a facet" (`:51-53`). `compact` input drops the general explanation (`:48`).
4. `SqFieldSettings` (`:113-202`): label input (`data-label`, writes `relabel` on `change`); datatype or link target as fixed text with "Fixed after creation"; `sq-how-many`; optional position block with earlier and later buttons (`data-move="up"|"down"`, `position` input); a "names the object" checkbox for attributes only (`data-name`); one checkbox per flag in `FLAGS` (`data-flag`), with `readOnly` disabled when the field has a derivation (`:155`) and a "no effect while the field is a list" note on `facet` (`:158`); a "What people will see" list from `row.consequences`.
5. `SqCardPreview` (`:204-243`): sample card (`data-preview`) with the first visible field as heading, the other visible fields as lines, hidden fields named, the name field or a warning that links show an internal id, and a clash note when several fields are marked as the name.
6. `hints.ts`: keep `HINTS` entries `typeLabel`, `label`, `cardinality`, `order`, `displayLabel`, `facet`, `searchable`, `indexed`, `hidden`, `readOnly`; `DATATYPE_HELP`; `FLAGS`; `CARDINALITY_PRESETS`; `rangeOf`; `PropertyRow`, `InheritedGroup`, `CardPreview` types; `typeEditing(typeIri)` (`:243-385`). Drop `HINTS.required`, `HINTS.many`, `HINTS.import`, and the members `setRequired`, `setMany`, `turtleOf`, which only the dropped variant B used [C: `git grep` on 3020595]. The text "last import wins" must go (`hints.ts:99`); U-ONT-SAVE makes that statement false.
7. Field order rule (`hints.ts:351-364`), kept as is: `move(row, ±1)` permutes this type's own fields among the position numbers they already hold. Inherited fields never move. If an own field has no `sq:displayOrder` or two share one, the move writes 1..n (`:359-360`). That can collide with an inherited position; the order hint says so (`:57`). It is one undo step (`apply` makes one delta).
8. `typeEditing` also provides `ancestors` (nearest first, `:254-268`), `rows` (own fields with the cardinality that applies on this type, `:270-298`), `inherited` (one group per super-type, `:300-309`), `card` (sort by position then IRI, `:311-332`), `setDisplayLabel` (one name field per type, `:146-156`), `setFlag`, `relabel`, `localName`.
9. `turtle-helpers.ts` is moved whole: `show`, `subjects`, `changes`, `SNIPPETS`, `PREDICATES`, `TERM_NAMES`, `DATATYPE_NAMES`, `NUMERIC`, types `Prefixes`, `Subject`, `PredicateInfo`, `ValueKind`. `SNIPPETS` (`:83-102`) and `DATATYPE_NAMES` are the "adding a type" aids for the code editor.

Inputs that U-TYPE and U-TURTLE bind (as in the prototype, renamed only): `sq-how-many` takes `row` (required `PropertyRow`), `edit` (required `TypeEditing`), `compact` (default false); `sq-field-settings` takes `row`, `edit`, `position` (default false); `sq-card-preview` takes `card` (required `CardPreview`); `sq-change-card` takes none. `PropertyRow`, `CardPreview`, `InheritedGroup` and `TypeEditing` are exported from `shared/hints.ts` and `shared/field-controls.ts`.

Changes from the prototype (each is a step below):

- Server issues on the label. `SqFieldSettings` gets a `FormControl` for the label, registers it with `ControlRegistry` under the field IRI through `inject(ControlRegistry, {optional: true})`, and passes it to `sq-field [control]`, which shows `errors.server` as `[data-field-error]` with `role="alert"` and sets `aria-invalid` and `aria-describedby`. This is how a 422 reaches a field again (decision 17). The element passed to `register` is the nearest `details` ancestor of the host, else the host, so `reveal` scrolls to a visible summary even when the field is folded.
- Fields. Wrap every labelled control in `sq-field` (inputs `label`, `note`, `hint`, `control`, `group`; `UI/ui-kit/src/lib/components/field.ts` as merged by U-FORMS-KIT). The label is tied to the first control by id. Use `[group]="true"` for the minimum and maximum pair of `sq-how-many`. Checkboxes keep `label.sq-check`. The reference is FORMS-REF, the branch head (read at `b75e23d`, not older).
- Mock or faked: nothing here calls the API. The hint copy is hand-written (issues #276, #277 are follow-ups, index Section 9). `consequences()` restates server behaviour in the browser; keep it.
- Dropped: variant switcher, `?variant=`, dropped variant B, `setRequired`, `setMany`, `turtleOf`, `HINTS.required|many|import`.

## Steps

1. Create `shared/change-card.ts` from the prototype with the new import path `../import-result/import-bar`. Check: spec case "wraps the import bar" below passes.
2. Create `shared/hints.ts`: move the kept parts of `hints.ts` (behaviours 2, 6, 7, 8). Remove the dropped members. Check: `git grep -n "last import wins" -- sequeless-ui/projects/ontology` exits 1.
3. Create `shared/field-controls.ts` with the three renamed components (behaviours 3 to 5). Add the label `FormControl`, the optional `ControlRegistry` registration and the server error line. Unregister on destroy and when `row()` changes (`registry.unregister(control)`). Check: spec cases for registration.
4. Create `shared/turtle-helpers.ts` (behaviour 9) unchanged apart from the header comment.
5. Add the one export line to `public-api.ts`. Check: `git grep -n "shared/change-card" -- sequeless-ui/projects/ontology/src/public-api.ts` exits 0.
6. Write the four specs (below). Check: gate command.
7. Run D1 on the new files. Check: no match.

## Tests required

New specs, with Vitest and `TestBed` in the style of `lib/session/ontology-session.spec.ts`. Use `lib/testing/fixture.ts` (`FIXTURE_TTL`, `TASK`) and a second inline Turtle with a sub-type for inheritance.

- `shared/change-card.spec.ts`: "shows the import bar inside the frame"; "marks the frame dirty after an edit and clean after undo".
- `shared/hints.spec.ts`: "rows lists own fields with their range (0..1, 1..many)"; "a restriction on the type raises the minimum"; "a functional property is single-valued whatever the type says"; "inherited groups the super-type fields, nearest first"; "move swaps two own fields among their own position numbers"; "move leaves inherited positions alone"; "move writes 1..n when positions are missing or shared"; "move is one undo step"; "setDisplayLabel keeps one name field per type"; "setFlag writes and clears a boolean flag"; "card puts the first visible field in the heading, lists hidden ones, and reports a name clash"; "consequences say a list cannot be filtered".
- `shared/field-controls.spec.ts`: "how many: choosing a preset writes the cardinality"; "custom range rejects a maximum below the minimum and writes nothing"; "functional field disables list presets"; "field settings: relabel writes on change and ignores an empty label"; "readOnly flag is disabled for a derived field"; "registers the label control with the registry and shows a server error"; "unregisters on destroy"; "card preview renders title, lines and hidden names".
- `shared/turtle-helpers.spec.ts`: "show writes prefixed names, a, numbers and quoted text"; "subjects groups by kind in the fixed order"; "changes ignores blank-node triples"; "the Type, Attribute, Relationship and Validation rule snippets parse inside a document with the ex, sq, owl, rdfs, xsd and sh prefixes".

Existing specs that change: none (nothing on main imports these files). Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`) (D4). E2E is not touched.

## Acceptance checks

- `git grep -nIE "sq-proto|Proto[A-Z][A-Za-z]+|[?&]variant=" -- sequeless-ui/projects/ontology/src/lib/shared`. Pass: exit 1, no output. Fail: exit 0.
- `git ls-files sequeless-ui/projects/ontology/src/lib/shared`. Pass: lists the four files and four specs. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "shared/change-card" -- sequeless-ui/projects/ontology/src/public-api.ts`. Pass: exit 0. EXPECTED TO FAIL BEFORE CHANGE.
- Informational, no change needed: `hints.ts` imports `DataFactory` from `n3`. `n3` is already a direct dependency of the workspace (`sequeless-ui/package.json`, `"n3": "~2.7"`, lock 2.7.12) [C]. Only U-TURTLE edits package files, and it adds the library declarations.
- D4 passes: `npm run ci:ui` from the repository root exits 0.

## Not in this unit

- The pages that use these parts: U-ONT-LAND (landing), U-TYPE (type editor), U-TURTLE (statements editor).
- Replacing the five hand-written datatype lists by the vocabulary endpoint (index Section 9).
- A fix for the collision of 1..n positions with inherited positions (known limitation, behaviour 7).
- Deleting `ONTOLOGY_EDITOR_PANELS` and `editor-panels.ts` (U-AUTO-EDIT).

## Rollback

Revert the PR. Nothing is published and nothing else imports the new files.

## If blocked

- `SqChangeCardFrame` or `.sq-btn` classes are missing because U-COMPONENTS changed names: read `UI/ui-kit/src/lib/components/index.ts` as merged and use the merged names; keep the selector `sq-change-card`.
- `SqField` has other inputs than listed: read `field.ts` as merged and adapt; keep the `data-*` hooks.
- A kept `hints.ts` member turns out to be used by a spec you write: keep it and say so in the PR.
- `git grep` finds a caller of a dropped member in main code: stop dropping it and list it.
