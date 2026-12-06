# U-TURTLE: statements editor (variant B) and "Edit as Turtle" (code editor A)

- Repository: sequeless-prototype (`sequeless-ui`, project `ontology`, plus the package files).
- Issues: `Refs #290`.
- Wave: 6.
- Depends on: U-ONT-SHARED (shared controls, helpers, change card); U-CORE (models); U-TYPE (the type editor exists and links here; it also removed the last caller of `SqRawTurtleTab` other than the raw page).
- Can run in parallel with: U-OBJ-1, U-RES-2, A-HIST.

Nothing was run while specifying this unit: no build, test, server or browser. Claims are labelled `[C]` (file opened), `[R]` (explorer report), `[I]` (inferred).

## Goal

`/ontology/raw` shows the statements editor (B): every type, field, state and rule with the statements made about it, each editable with the control that fits. `/ontology/raw?view=code` shows "Edit as Turtle" (A): the whole document in a code editor with an outline, snippets, completion, a change list and a live parse status. A is the only way to create a type or a field. The two pages link to each other and to the type editor with `?thing=` and `?field=`. The old plain text page is deleted. Serves D4.

## Owned files

Paths start at `sequeless-ui/projects/ontology/src/lib/` unless shown.

- `raw/raw-turtle-page.ts`: edit (rewritten in place; class `SqRawTurtlePage`, selector `sq-raw-turtle-page` kept). It is the page host.
- `raw/statements-editor.ts`, `raw/statements-editor.spec.ts`: new (`SqStatementsEditor`, selector `sq-statements-editor`; the prototype's `ProtoTurtleB`).
- `raw/statement-rows.ts`, `raw/statement-rows.spec.ts`: new (pure functions pulled out of `ProtoTurtleB` so they can be tested: nested-group description, RDF list reading, blank-node closure, typed value parsing, name resolution).
- `raw/raw-turtle-page.spec.ts`: new.
- delete: `raw/raw-turtle-tab.ts`, `raw/raw-turtle-tab.spec.ts`; the old page body and the n3 "line N" regex of `raw-turtle-tab.ts:10-20` (the new code uses its own copy, see step 4).
- `turtle/turtle-code-editor.ts`, `.spec.ts`: new (`SqTurtleCodeEditor`, selector `sq-turtle-code-editor`; the prototype's `ProtoTurtleA`).
- `turtle/code-view.ts`, `.spec.ts`: new (the CodeMirror wrapper and the injection token `TURTLE_CODE_VIEW`).
- `turtle/turtle-words.ts`, `.spec.ts`: new (completion words).
- `../public-api.ts`: edit, part 3. Remove the line `export * from './lib/raw/raw-turtle-tab';`. Add none; `raw-turtle-page` stays exported. Do not touch other lines.
- `sequeless-ui/package.json`, `sequeless-ui/package-lock.json`, `sequeless-ui/projects/ontology/package.json`: edit (only this unit edits them).

Reads only: `lib/shared/*`; `lib/session/ontology-session.ts` and `text-delta.ts`; `lib/issues/control-registry.ts`; `UI/rdf` (`parseOntology`, `SQ`, `SQ_NS`, `OWL`, `RDF`, `RDFS`, `XSD`); `UI/ui-kit/src/lib/turtle-editor/codemirror-text-editor-adapter.ts` (the lazy-import pattern to copy).

## Contract

Reference at `3020595`, under `sequeless-ui/projects/ontology/src/lib/prototype/`: `turtle-variant-b-statements.ts` (955 lines), `turtle-variant-a-workbench.ts` (216), `raw-turtle-prototype.ts` (59, the host). The class `ProtoTurtleB` and `ProtoTurtleA` are the winners; the switcher, `VARIANTS` and the original-page branch are dropped.

Page host (`raw-turtle-prototype.ts:26-50`):

1. Header title "All statements" (statements) or "Edit as Turtle" (code); leads at `:30`; crumbs "Ontology" then the title (`:58`).
2. A segmented control with two links, "Statements" (`data-view="statements"`, no query) and "Edit as Turtle" (`data-view="turtle"`, `view=code`) (`:34-37`). The prototype used `variant=A`; the contract is `?view=code` (index 5.7).

Statements editor B, behaviours to keep (line numbers in `turtle-variant-b-statements.ts`):

1. Intro notice "Start here." (`:106-109`), hidden on a phone while a detail is open (`:391`).
2. List with a search box (`:113`, filter at `:484`) and groups: "Types, with their fields" (fields indented under their domain type, tagged attribute or relationship), then "Attributes without a type", "Relationships without a type", "State machines", "States", "Validation shapes", "Other" (`:479-506`); selected item highlighted; `data-thing` holds the Turtle name; empty text "Nothing in the schema matches" (`:130`).
3. Detail (`:134-299`): back button on phones (`:136`); title with label and Turtle name; a sentence on what the thing is (`:37-45,636`); a jump "Open in the type editor ›" to `/ontology/<type>` for a type, or to `/ontology/<domain type>` with `field=<field local name>` for a field (`:140-146`).
4. For a field of a type: a "Settings" card with `sq-field-settings` and `[position]="true"`, the same controls as the type editor (`:148-153`).
5. For a type: a "Fields" card (own fields, then inherited ones "From X, inherited; changed on X", each opening that field here) and a folded card preview (`:155-188`).
6. One row per statement about the thing: plain name, Turtle term, and the control that fits the value: fixed text for `rdf:type`; a Yes/No checkbox for booleans; a number box; a dropdown of the things it can point to; a text box; or a "nested" description for a blank node (`:301-366,776-795`). Remove button `×` on every row except fixed ones (`:363`).
7. Statements the settings card already covers (`COVERED`, `:33`) are listed apart under "The N statements behind the settings above" (`:198-208`).
8. A cardinality rule on a type is edited in place with `sq-how-many` compact, one per field (`:327-334,544-561`); a second rule about the same field points to the first (`:558`).
9. Nested groups are spelled out (`summary`, `lines`, `listItems`, `:830-919`) and say where they are edited (`where`): "Edit as Turtle" for a rule about a field the type does not have, for a validation rule, for a computed field and for any unnamed group; a transition links to `/automation/<type>` with `transition=<name>` (`:841-851`), with the note that the rules editor reads the imported schema, so import first.
10. Add a statement (`:217-283`): a guided list of the predicates that fit this kind of thing and are not yet present, or repeatable (`:565-577`, `PREDICATES[..].on` and `many`); a Yes/No predicate is added as true at once (`:693-698`); others ask for a value with a dropdown, number or text box and say what is wrong (`:703-715`); "Other (advanced)" takes a property and a value, resolves `prefix:name` with the document prefixes and types `true`, `false` and whole numbers (`:717-736,921-944`).
11. Edits keep the literal's datatype and language; an emptied box is put back with a message (`:746-762`); a changed reference replaces the object (`:764-768`); removing a statement also removes the blank nodes it owns (`:770-774,946-954`). After a removal a sticky notice "Removed X" with Undo stays while Undo would restore exactly that (`:210-215,585-588`).
12. "Show as Turtle" folded card with the thing's statements and its nested closure (`:285-291,590-602`).
13. `?thing=` selects a thing by IRI or by its Turtle name (`:533,611-619`); the last thing is kept under a session-storage key only for the browser Back button (`:608-611`). Rename the key to `sq-statements-thing`.
14. Phones: list first, detail second, one history entry per opened detail, Back returns (`:640-680`).

What B cannot do: it offers statements only about things that already exist. It has no action to create a type, a field, a state or a transition, and `PREDICATES[..].on` is empty for most nested terms. Say so in the lead text and point to "Edit as Turtle". B can edit `rdfs:subClassOf` and `sq:abstract` (`turtle-helpers.ts:131-132`), which the type editor cannot.

Edit as Turtle (A), behaviours to keep (`turtle-variant-a-workbench.ts`):

1. Change card first (`:28`).
2. A row "Insert" of snippet pills Type, Attribute, Relationship, Transition, Webhook action, Validation rule, inserted at the cursor (`:29-34,197-201`; `SNIPPETS` in shared `turtle-helpers.ts`). This is how a new type or field is created.
3. Three areas (`:35-66`): an outline with a search box, grouped by kind, a click jumps to the line where the subject starts (`jump`, `:203-209`); the editor; an aside "Changed since load" with `+` and `-` lines from `changes()` and "Nothing yet." when empty, and a "Server rejected the last import" list (`:57-62`), then tips (`:63-64`).
4. CodeMirror with `basicSetup`, the Turtle legacy mode and autocompletion; the words are the `sq:` terms, the common `owl`, `rdfs`, `xsd`, `sh` terms and the document's own subject names (`:21,157-163,188`). Everything is loaded with dynamic `import()` (`:150-156`).
5. Typing is parsed in the browser after 300 ms (`:177-195`). Valid text goes into the session with `applyText`, so Undo and "Review & import" see it. Invalid text changes nothing.
6. Footer status (`:67-77`): "Valid Turtle · N triples · A added, R removed since load", or the error message with a "Go to line N" button when the message holds `line N`.
7. The note that comments and layout are not kept (`:64`).

Gaps of the prototype that main's `raw-turtle-tab.ts` covered and this unit must keep:

- External changes reach the editor. When the session revision changes for any reason other than the editor's own flush (Undo or Redo in the change card, an edit made in the type editor), the editor text is replaced by `session.currentText()` (`raw-turtle-tab.ts:44-58`, `ownRevision`). The prototype mounts once and never updates.
- Pending text is flushed to the session on destroy (`raw-turtle-tab.ts:61-64`).
- jsdom has no `matchMedia`. In B read it as `document.defaultView?.matchMedia?.('(max-width: 900px)')` and treat a missing value as "not a phone".

Mock or faked: nothing is mocked. The prototype states the server has no validate-only call (`:73`); U-ONT-SAVE changes that text. Hand-written: `PREDICATES`, `TERM_NAMES`, `DATATYPE_NAMES`, completion words (index Section 9). Dropped: `?variant=`, the switcher, the original raw page, `SqTurtleEditor` (the ui-kit editor and the `TURTLE_EDITOR` token stay in the ui-kit, unused by this project).

Package files (assumption 18 as corrected in the index). On main `sequeless-ui/package.json` already lists `n3` (`~2.7`, lock 2.7.12), `codemirror` (^6.0.2, 6.0.2), `@codemirror/language` (^6.12.4), `@codemirror/legacy-modes` (^6.5.4), `@codemirror/lint` (^6.9.7), `@codemirror/state` (^6.7.6), `@codemirror/view` (^6.43.13) [C]. Only `@codemirror/autocomplete` is missing as a direct dependency; the lock has it as a transitive package at 6.20.3 [C]. Add `"@codemirror/autocomplete": "^6.20.3"` to `dependencies` of `sequeless-ui/package.json` and to `packages[""].dependencies` in `package-lock.json`; the `node_modules/@codemirror/autocomplete` entry stays as it is. In `sequeless-ui/projects/ontology/package.json` add `dependencies` (it lists only `tslib`) for every package the ontology sources import directly, with the same ranges as `projects/ui-kit/package.json`: `n3` `~2.7`, `codemirror`, `@codemirror/state`, `@codemirror/view`, `@codemirror/language`, `@codemirror/legacy-modes`, `@codemirror/lint`, `@codemirror/merge` (`diff-preview/text-diff-view.ts` imports it; the root `package.json` and the lock already declare it, only `projects/ontology/package.json` lacks it), and `@codemirror/autocomplete` `^6.20.3`.

## Steps

1. Package files as above. Edit the lock by hand: add the one line to `packages[""].dependencies` (do not regenerate the whole lock; if you run `npm install --package-lock-only`, check that `git diff` shows only that line). Check: `git diff --stat` shows only the three package files plus lock; `git grep -n "@codemirror/autocomplete" -- sequeless-ui/package.json sequeless-ui/projects/ontology/package.json` exits 0.
2. Create `statement-rows.ts` with the pure parts of B (behaviours 6, 9, 10, 11) and `statements-editor.ts` with the rest (list, detail, add, undo notice, `?thing=`, phone flow). Replace the `variant: 'A'` query on every "Edit as Turtle" link (`:835`) by `view: 'code'`. Rename every prototype id and selector that carries `sq-proto-`, including the datalist id `sq-proto-predicates` (`turtle-variant-b-statements.ts:244,246`) and the session-storage key; a verbatim copy fails D1. Check: `statements-editor.spec.ts`.
3. Create `turtle/code-view.ts`: an interface `CodeView` (`getValue`, `setValue`, `insertAtCursor`, `gotoLine(line, column?)`, `setDiagnostics`, `dispose`) and a token `TURTLE_CODE_VIEW` whose default factory loads CodeMirror lazily, as `codemirror-text-editor-adapter.ts` does, and installs the Turtle mode, `autocompletion` with a words callback, and `@codemirror/lint`. Specs provide a fake. Check: `code-view.spec.ts` with a fake, plus one smoke case that the default factory is a function.
4. Create `turtle-code-editor.ts` (behaviours 1 to 7 and the three gaps). Keep the parse-problem model `{message, line}` and the regex `/line (\d+)/i` on the n3 message. Render the problem as a diagnostic too, with `setDiagnostics`. Check: `turtle-code-editor.spec.ts`.
5. Rewrite `raw-turtle-page.ts` (host behaviours 1 and 2; call `scrollPageToTop()` once on creation): read `view` from `ActivatedRoute.queryParamMap`; show `sq-turtle-code-editor` for `code`, else `sq-statements-editor`. Check: `raw-turtle-page.spec.ts`.
6. Delete `raw-turtle-tab.ts` and its spec after `git grep -n "raw-turtle-tab\|SqRawTurtleTab" -- sequeless-ui` shows only those files and the export line; remove the export line. Check: the same grep exits 1.
7. Name the hooks U-ONT-SAVE needs: in `turtle-code-editor.ts` build the editor diagnostics in one `computed` called `diagnostics` and render the "Server rejected" list in one `@for` over `session.lastRejection()`. Do not implement positioned issues here. Check: both exist in the file.

## Tests required

Vitest, `TestBed`, `provideRouter([])`, real `OntologySession` with a stub `OntologyClient` that provides both `load: () => of(FIXTURE_TTL)` and `getWithEtag: () => of({ turtle: FIXTURE_TTL, etag: null })`, a fake `TURTLE_CODE_VIEW`.

- `raw/raw-turtle-page.spec.ts`: "shows the statements editor by default"; "shows the code editor for view=code"; "the segmented control links to both views and marks the current one"; "crumbs and titles follow the view".
- `raw/statements-editor.spec.ts`: "groups types with their fields and the rest by kind"; "search filters by label and name"; "thing parameter selects by IRI and by Turtle name"; "a type offers the type editor and a field offers it with field=<name>"; "a field shows the shared settings card"; "a boolean statement toggles and writes true or false with its datatype"; "a number edit keeps its datatype"; "an emptied text box is put back with a message"; "a reference dropdown replaces the object"; "remove deletes the statement and its blank nodes, and the Undo notice restores it"; "statements covered by settings are listed apart"; "a cardinality rule uses how-many and writes through the session"; "the add list offers only fitting, absent or repeatable predicates"; "a Yes/No predicate is added at once"; "Other advanced resolves prefix:name and rejects an unknown prefix with a message"; "no action creates a type or a field"; "show as Turtle includes nested nodes"; "links to Edit as Turtle carry view=code"; "no matchMedia means not a phone".
- `raw/statement-rows.spec.ts`: "describes a restriction, a transition and an RDF list"; "closure follows blank nodes only"; "parses reference, boolean, integer and text values".
- `turtle/turtle-code-editor.spec.ts`: "mounts with the current text"; "typing valid Turtle applies it to the session after the debounce"; "invalid Turtle leaves the session alone and shows the message and Go to line"; "undo in the change card replaces the editor text"; "its own flush does not reset the editor"; "pending text is flushed on destroy"; "a snippet is inserted at the cursor"; "the outline groups subjects and a click goes to the line"; "the change list shows added and removed lines"; "the footer counts triples"; "a new type pasted as Turtle appears in the session's classes".
- `turtle/code-view.spec.ts`, `turtle/turtle-words.spec.ts`: "words include sq: terms, common terms and subject names"; fake-view contract.

Existing specs that change: none outside the raw and turtle folders. This unit does not edit `ontology.routes.spec.ts` (U-TYPE and U-AUTO-EDIT own it); if its raw-route test needs a stub for the new page, put the stub in your own page spec and say so in the PR. Deleted: `raw/raw-turtle-tab.spec.ts`. E2E: none touched by this unit; `deep-link-ontology.spec.ts` was edited by U-TYPE. Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`); the production build must stay within the budgets of `angular.json` (CodeMirror is loaded lazily, so the eager bundle does not grow).

## Acceptance checks

- `git grep -n "raw-turtle-tab\|SqRawTurtleTab" -- sequeless-ui`. Pass: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "\"@codemirror/autocomplete\"" -- sequeless-ui/package.json sequeless-ui/projects/ontology/package.json`. Pass: two matches. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -nE "view: 'code'|view=code" -- sequeless-ui/projects/ontology/src/lib/raw sequeless-ui/projects/ontology/src/lib/turtle`. Pass: exit 0.
- `git grep -nIE "sq-proto|Proto[A-Z]|[?&]variant=|variant: " -- sequeless-ui/projects/ontology/src/lib/raw sequeless-ui/projects/ontology/src/lib/turtle`. Pass: exit 1.
- `git grep -n "TURTLE_CODE_VIEW" -- sequeless-ui/projects/ontology/src/lib/turtle/code-view.ts`. Pass: exit 0.
- D4 passes.

## Not in this unit

- Positioned server errors in the editor, the dry-run text and stale handling: U-ONT-SAVE (it edits `turtle-code-editor.ts` after this unit).
- A form for derivations or a "new type" wizard (decision 17).
- Removing `SqTurtleEditor` and `TURTLE_EDITOR` from the ui-kit and core-api: the ui-kit export spec belongs to U-TOKENS. They stay unused. Follow-up.
- Keeping comments and layout in the Turtle text.

## Rollback

Revert the PR. The package change is additive: `@codemirror/autocomplete` was already installed as a transitive package, so no new package is published or fetched.

## If blocked

- The lock file cannot be regenerated without network access: edit the two places by hand as described and say so in the PR; `npm ci` must still pass.
- CodeMirror does not run in jsdom: specs use the fake `CodeView`; do not mount the real editor in unit tests.
- `n3` error text has no `line N`: show the message without the button.
- A component's styles exceed the 8 kB error or the 4 kB warning (index assumption 17: several `styles` entries do not help): move parts of the page into child components with their own styles; do not edit `angular.json`.
