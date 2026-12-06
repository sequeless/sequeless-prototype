# U-AUTO-EDIT: Automation editor (diagram, inspector, reading view)

- Repository: sequeless-prototype (`sequeless-ui`).
- Issues: `Refs #290`. The PR body starts with `Unit: U-AUTO-EDIT`. It also states decision 30 (separate session, edits lost on leave) and decision 34 (CreateObject not editable).
- Wave: 7.
- Depends on: U-CORE (clients and optional model fields), U-ONT-SHARED (`SqChangeCard`, ontology `public-api.ts` part 1), U-TYPE (deletes `state-machine-editor/**` and rewrites `type-editor/**`, so the extension point loses its callers; ontology `public-api.ts` part 2), U-TURTLE (target of the "Edit as Turtle" link; `public-api.ts` part 3), U-DESIGN (shell `app.routes.ts` part 1), U-FORMS-KIT (`sq-field`, `SqDurationField` look), A-VOCAB (vocabulary and settings), A-DESC (guard, message, Side effects on the descriptor), A-TLABEL (transition `label`), U-AUTO-LAND (acceptance check 4 passes only after `type-list.ts` no longer imports Material).
- Can run in parallel with: U-OBJ-2, A-DOCS. U-AUTO-LAND runs before this unit. U-AUTO-RUNS runs after this unit.

Nothing was run while specifying: no build, test, server or `ng`. Labels: `[C]` file opened, `[R]` explorer report, `[I]` inferred.

## Goal

`/automation/:type` becomes editor B on real data [C: route is `{ path: ':type', component: SqStateMachineView }`, `automation.routes.ts:9`]. The page has a header with a view switch, the change card, an SVG diagram, a transition table and an inspector with the tabs Trigger, Condition and Actions. On phones the inspector is a sheet. `?view=rules` shows every transition as read-only sentences (variant A, as a reading view).

- Edits are changes to the Ontology applied to `OntologySession`. Only the change card saves, through the existing whole-document import (`ImportFlow.run`, `POST /api/ontology`).
- No mock data, no `?variant=`, no switcher. The read-only diagram, the gaps note, the trigger editors and the ontology extension point are deleted (R2, decision 24).
- Two seams stay for U-AUTO-RUNS (Try it, Runs, guard check, object counts). They are empty here.
- Done checks served: D1 (stays passing), D4, D12 (`provideAutomationEditors`, `ONTOLOGY_EDITOR_PANELS`).

## Owned files

Paths below `UI/automation/src/lib/` unless a full path is given.

| Path | Mark | Note |
|---|---|---|
| `state-machine-view/state-machine-view.ts` and `.spec.ts` | edit (rewrite in place; the folder also holds `type-list.ts` and its spec, which belong to U-AUTO-LAND: do not touch them) | Route host. Part 1. U-AUTO-RUNS owns part 2 (only the host's use of the seams, see "Seams"). |
| `state-machine-view/rule-model.ts` and `.spec.ts` | new | `Rule`, `readRules`, `humanise`, `ruleChange`, trigger phrases. |
| `state-machine-view/rule-edits.ts` and `.spec.ts` | new | The edit functions (successor of `automationEditing`). |
| `state-machine-view/rule-actions.ts` and `.spec.ts` | new | Read, add and remove Side effects as quads. |
| `state-machine-view/rule-diagram.ts` and `.spec.ts` | new | `layoutDiagram` (pure) and `SqRuleDiagram`. |
| `state-machine-view/rule-inspector.ts` and `.spec.ts` | new | `SqRuleInspector`: basics, tabs, sheet. |
| `state-machine-view/inspector-sheet.ts` and `.spec.ts` | new | Phone sheet behaviour. |
| `state-machine-view/rule-sentences.ts` and `.spec.ts` | new | `SqRuleSentences`, the `?view=rules` page. |
| `state-machine-view/extension-slots.ts` | new | Types and the three bindings `EXTRA_TABS`, `GUARD_CHECK`, `stateCounts`, empty here. U-AUTO-RUNS fills them. |
| `testing/rules-fixture.ts` | new | Turtle fixture and `loadSession`. Replaces `editor-fixture.ts`. |
| `state-machine-view/transition-format.ts` and `.spec.ts` | edit | Keep `compactDuration` only, because `rule-model.ts` (`triggerPhrase`) imports it. Rewrite the spec to call `compactDuration` directly. If nothing imports it after the deletions, delete both files instead. |
| `automation.routes.spec.ts` | edit | Providers for the new host and the `:type` test. Stubs: `TypesClient` (`list`, `describe`), `OntologyClient` (`load` and `getWithEtag`), `VocabularyClient.get`, `SettingsClient.get`, `MatDialog` (`open`), `provideNoopAnimations()`. `automation.routes.ts` is NOT edited. |
| `public-api.ts` | edit | Remove exports of deleted files and of `transition-format`; keep routes, view, type-list, signal-catalogue. |
| `state-machine-view/kit-state-machine-diagram.ts`, `state-machine-diagram.ts`, `gaps-note.ts` and their specs | delete | 6 files. |
| `trigger-editors/**` | delete | 14 files: `trigger-form`, `on-change-field`, `timer-field`, `signal-field`, `guard-editor`, `trigger-editor`, `provide-automation-editors` and 7 specs [C]. |
| `testing/editor-fixture.ts` | delete | Only trigger-editor specs use it [C: `git grep editor-fixture`]. |
| `sequeless-ui/projects/ontology/src/lib/extension/editor-panels.ts` and `.spec.ts` | delete | Only after the checks in step 12. |
| `sequeless-ui/projects/ontology/src/public-api.ts` | edit (part 4) | Parts before: U-ONT-SHARED adds the `shared/change-card` export, U-TYPE removes the class-form, property-form, property-editor, property-list and state-machine-editor exports, U-TURTLE removes `raw/raw-turtle-tab`. This unit removes only `export * from './lib/extension/editor-panels';` (line 12 on main; find it by text). |
| `sequeless-ui/projects/ontology/src/lib/ontology.routes.spec.ts` | edit (part 2) | U-TYPE step 6 goes first: it changes `sq-class-form` to `sq-type-guided`, deletes the panel test and removes `provideOntologyEditorPanel`, `OntologyEditorPanelContext`, `input`, `Component` and `StubExtra` if unused. U-ONT-SAVE edits it only for a missing `getWithEtag` stub. U-TURTLE does not edit it and does not remove `TURTLE_EDITOR`. What is left for this unit: the header comment (`:3-4`), whose sentence "The ONTOLOGY_EDITOR_PANELS extension point accepts a stub panel." must go; any import U-TYPE kept; and the `TURTLE_EDITOR` provider with `noopEditor` (`:12,25-31,48` on main), removed if nothing in the file needs them by then. This unit is the last on the file. Check with `git grep` before editing; if nothing matches, do not touch the file. |
| `sequeless-ui/projects/sequeless-shell/src/app/app.routes.ts` and `app.routes.spec.ts` | edit (part 2) | Remove `provideAutomationEditors` (`:22-26`) and its test (`spec:29-35`). Also rewrite the spec's header comment (`:1-6`), which names `ONTOLOGY_EDITOR_PANELS`. |
| `sequeless-ui/README.md` (`:32`), `sequeless-ui/projects/automation/README.md` (`:3`, `:7`), `sequeless-ui/projects/ontology/README.md` (`:7`) | edit | The three README files that name deleted editors (index 6.1). Reword each line to say the automation library has the rules editor, the signal catalogue and the landing, and that ontology has no extension point. |

Reads only: `state-machine-view/type-list.ts` (U-AUTO-LAND), `signal-catalogue/**`, `UI/ontology/src/lib/session/ontology-session.ts`, `import-result/import-flow.ts`, `UI/rdf/src/public-api.ts`, the ui-kit barrels, `UI/core-api/src/public-api.ts`, and the prototype files below.

## Contract

### Visual reference (`git show 3020595:<path>`, folder `sequeless-ui/projects/automation/src/lib/prototype/`)

`variant-b-inspector.ts` (editor), `variant-a-rules.ts` (reading view), `automation-editing.ts` (edits), `automation-prototype.ts` (host). Form controls follow FORMS-REF `components/field.ts` at the branch head: the label is tied to the control by id and never wraps it. B still uses `<label class="sq-field">` wrappers [C: `variant-b-inspector.ts:86,149,152,189`]; replace them with `<sq-field>` around a native control.

### Where each kind of data comes from

| Data | Source |
|---|---|
| Transitions, states, guard, message, trigger, Side effects, unsaved edits | `OntologySession.store()` through `readStateMachine`, `readClasses`, `readProperties` and `rule-actions.ts`. The descriptor shows only the imported Ontology version, so it cannot show edits. |
| Type IRI, state short names, "is this transition imported" | `TypesClient.describe(name)` returns `TypeDetailResponse`: `iri`, `stateMachine.states[].{iri,name,label,displayOrder}`, `stateMachine.transitions[].{name,from,to,trigger,after,signalName,watch,label,guard,guardMessage,actions}` where `from`, `to` are state IRIs and `actions` are `ActionResponse` (`SET_PROPERTY`, `CREATE_OBJECT`, `WEBHOOK`, `LOG`). Replaces the IRI-suffix guess [C: `automation-prototype.ts:89-94`]. |
| Transition `label` | Own `sq:label` on the node, then `rdfs:label` (trimmed, not blank), else the descriptor `transitions[].label` when the transition is imported (A-TLABEL), else `humanise(name)`, which repeats the server rule so both agree (A-TLABEL: replace runs of `_`, `-` and white space by one space; split between a lower-case letter or digit and an upper-case letter, and between two upper-case letters when a lower-case one follows; upper-case the first letter of each word; for example `autoClose` gives `Auto Close`, `expire_hold` gives `Expire Hold`, `SLAReview` gives `SLA Review`, `mark2Done` gives `Mark2 Done`; the prototype's humanise gives other results and is not copied). |
| "Changed" and "New" marks | `ruleChange(rule, importedTransition)` compares from, to, trigger, guard, message, label and the Side effect kind sequence with the descriptor (`guard`, `guardMessage`, `actions` from A-DESC). Missing descriptor fields are skipped. |
| Trigger kinds and Side effect kinds with labels, descriptions, parameters | `VocabularyClient.get()` returns `VocabularyResponse`: `triggerKinds` and `actionKinds` of `VocabularyKindResponse` `{kind, label, description, parameters}`; each parameter `{name, iri, label, description, valueType, required}` plus `choices` (A-VOCAB, index 5.3.8). |
| Is automation running | `SettingsClient.get()`: `automation.running` and `automation.adapter` [C: U-CORE spec]. |
| Pending edits count | None exists. The change card says "pending" or "No pending changes" from `session.dirty()`. |

### Sharing the session (decision)

`SqStateMachineView` declares `providers: [OntologySession, ControlRegistry, ImportFlow]`, as the prototype does [C: `automation-prototype.ts:32`]. This session is separate from the `/ontology` session.

- Reason: `/automation` is a different lazy route tree from `/ontology`. Only `ontology.routes.ts:14` provides the session, on its inner route. Sharing needs a route edit that no unit owns.
- Consequence: unsaved edits do not cross between `/ontology/*` and `/automation/:type`, and a draft is lost when the user leaves the page. The host registers a `beforeunload` handler while `session.dirty()` is true, so reload and tab close warn. In-app navigation does not warn.
- After U-ONT-SAVE, a stale import is rejected with 409 `stale-ontology`, so two drafts cannot overwrite each other silently. Before it, import is last writer wins, as on main.
- Reversal: provide the three classes on a shared parent route and add a `canDeactivate` guard with `openConfirm`. That touches route files.

### Behaviours to keep

| # | Behaviour | Prototype reference | Real source |
|---|---|---|---|
| 1 | Header: title "`<Type>` rules", crumbs Automation then the type, lead sentence, view switch "Editor" and "Read all rules" (links `?view` unset or `rules`, merging other query params). | `automation-prototype.ts:37-43,96` | Route param; descriptor `label`. |
| 2 | Load once: `session.ensureLoaded()`, `describe(name)`. Reload the descriptor when `session.importRevision()` changes. | `:109` | `OntologyClient.load` via the session; `TypesClient`. |
| 3 | Change card above both views. | `variant-b-inspector.ts:34`, `variant-a-rules.ts:17` | `SqChangeCard` (`sq-change-card`) from `@sequeless/ontology` [C: exported by U-ONT-SHARED]. |
| 4 | Automation notice: when `running` is false, an attention notice says automatic transitions do not run. When true, a quiet info line names the adapter. When settings fail, no notice. | `automation-prototype.ts:44-46` | `SettingsClient`. |
| 5 | Own SVG diagram: states in one row (sorted by `order`), forward and self arcs above, backward arcs below, arrowheads, dashed line for automatic, glyphs (condition, timer, signal, change), bold box for the initial state, selected edge highlighted. | `:36-53`, `:411-446`, styles `:265-274` | Rules from the session. |
| 6 | Diagram fixes: the view box grows to fit arcs (the prototype clips arcs of 3 or more hops, `:431`); the arrow marker is filled with an ink token and a selected variant; every edge is keyboard operable. | new | none |
| 7 | Choose a transition: click an edge or press Enter or Space on it; Enter on a table row. | `:41,60` | none |
| 8 | Table with Transition, From to To, Runs when, If, Side effects count; selected row marked. | `:56-69` | Rules; trigger phrase map. |
| 9 | "+ New transition": first state to second state, user action, name `rule<N>` with the first unused N (the prototype can duplicate, `:263`). No states: button disabled. | `:70`, `automation-editing.ts:250-269` | Session. |
| 10 | Wide layout selects the first transition when none is chosen. Phone layout selects nothing until a tap. | `:449-461` | none |
| 11 | `?transition=<name>` selects that transition once, then opens the sheet on phones. | `:463-472` | Query param. U-TURTLE links here with `transition=<name>`. |
| 12 | Name input (the API identity). Blank or duplicate names are refused with an inline error and no delta. | `:86-90`, `automation-editing.ts:247` | Session. |
| 13 | Label input: writes `sq:label` on the node; empty removes it. `[differs from prototype]`: the prototype says labels cannot be set yet (`:89`, #286); A-TLABEL makes them possible. | new | Session. |
| 14 | From and To selects. | `:91-103` | States of the machine. |
| 15 | Tabs Trigger, Condition, Actions. Extra tabs come from the seam. | `:105-109,364` | none |
| 16 | Trigger: four radios with phrase and help; the radio label and help come from `VocabularyClient.get().triggerKinds[].label` and `.description`; the control labels and hints for `watch`, `after` and `signalName` come from that kind's `parameters[]` (`label`, `description`, matched by `name`); the phrase "someone presses the button" and the other three stay in code. | `:113-118`, `automation-editing.ts:23-28` | Vocabulary `triggerKinds`. |
| 17 | Timer: `SqDurationField` replaces the hours or days box (`splitDuration` shows 24 hours for `P1DT12H`, `automation-editing.ts:279-283`). Default `PT24H`. A zero or invalid duration is refused with "A timer needs a positive duration." | `:121-129`, `automation-editing.ts:239-241` | Session; old rule from `trigger-form.ts:28-47`. |
| 18 | On change: one checkbox per relationship on another type that points at this type. Empty means the object itself. | `:131-141`, `automation-editing.ts:197-200` | Session `readProperties`. |
| 19 | Signal: name input, the endpoint line `POST /api/objects/<type>/{id}/signals/<name>`, an empty name refused, a warning (never a block) when another transition uses the name. | `:142-145` | Session; rule from `trigger-form.ts:47,61-80`. |
| 20 | Condition: Expression textarea and message input; blank saves null. "Values you can read" lists own and inherited properties as `self.<name>`; a click appends. Derived properties show the "may be stale" note. The static hint "checked by the server when the transition runs" shows only while the guard-check seam is null. | `:148-164`, `automation-editing.ts:180-195,244` | Session. |
| 21 | Side effects: numbered list with kind label and fields, Remove; add form for the chosen kind. Fields come from `actionKinds[].parameters[]`, shown by `valueType` (A-VOCAB): `property` is a text box with a `datalist` of the type's properties, `choice` is a `<select>` over `choices`, `text`, `value`, `expression` and `template` are text boxes with `description` as the hint. Any other `valueType` (`iso-duration`, `boolean`, `type`, `property-list`, `assignment-list`, `criterion-list`): an optional parameter is left out of the form; a kind with a required one is not offered. `CREATE_OBJECT` is never offered (decision 34). | `:166-193`, `automation-editing.ts:123-155` | Vocabulary `actionKinds`. |
| 22 | Delete transition (with its Side effect nodes). No confirmation: Undo exists in the change card. | `:254`, `automation-editing.ts:270-274` | Session. |
| 23 | Empty inspector text "Select a transition to edit it." | `:256` | none |
| 24 | Phone sheet below 901 px: list is the page, inspector opens as a sheet with a history entry (Back closes), Escape closes, list gets `inert`, page scroll locked, focus to "‹ Transitions" and back to the row, closes when the window widens. | `:7-10,72-78,321-342,505-556` | `matchMedia`. |
| 25 | Reading view: one card per transition with When, Only if, Otherwise, Then and the ordered Side effects; a "manual" or "automatic" badge; no inputs. | `variant-a-rules.ts:28-112` | Same `Rule[]`. |
| 26 | Reading view empty state; editor empty state: "This type has no state machine yet" with link to `/ontology/raw` with `view=code`. | `variant-a-rules.ts:148-150` | `[differs from prototype]`: Turtle link added (decision 17). |

Phone sheet position: the prototype measures `header.topbar` [C: `:512`], which exists only in the prototype shell. `[differs from prototype]`: the sheet is `position: fixed; inset: 0; z-index: 100` and carries its own header. Guard `matchMedia` with `typeof matchMedia === 'function'`, because jsdom has none.

### CreateObject Side effects

Not editable, as in the prototype (`automation-editing.ts:114`: "N field(s), edit in Turtle"). This unit does the following.
- `rule-actions.ts` reads each assignment (`sq:property` with `sq:value` or `sq:expression`) and shows "`<property label>` = `<value>`" lines instead of a count.
- The add form omits `CREATE_OBJECT` (constant `ACTION_KINDS_EDITED_ELSEWHERE`). Existing ones can be removed.
- Each such item links "Edit as Turtle" to `/ontology/raw` with `view=code`.

### Carried over from the deleted editors

Positive timer duration and non-empty signal name (behaviours 17, 19), the collision warning (19), and the guard and message fields (20). Dropped on purpose: `relationshipWatchOptions` offered the type's own relationships, which contradicts the library contract that `sq:watch` names relationships declared on the changed type that point back here [C: sequeless-ontology, `behaviour-contract/src/main/java/org/sequeless/ontology/behaviour/api/OnChangeTrigger.java:9-25`]. Behaviour 18 is correct. Dropped too: `ControlRegistry` registration of the signal control. Issues no control claims show in the change card, which already renders `ImportFlow.problems` [C: `import-bar.ts:27-29`].

### What is mock in the prototype and what replaces it

| Prototype | Replacement |
|---|---|
| `demo-data.ts` (states for stateless objects `:82-96`, in-browser guard checks `:108-122`, run history `:125-154`, waiting `:179`), `safe-guard.ts`, `mock-task-lifecycle.ts`, `addMockTaskLifecycle` effect and `mocked` (`automation-prototype.ts:98-120`), the mock notices (`:47-65`) | Dropped. Try it, Runs, counts and guard check move to U-AUTO-RUNS (A-HIST, A-DRYRUN). `ObjectsClient.transitions` is never called [C: contract AUT-VIEW, `state-machine-view.spec.ts:79-84`]. |
| `TRIGGERS` and `ACTIONS` tables (`automation-editing.ts:23-50`) | Vocabulary, plus the fixed phrases in behaviour 16. |
| Hard-coded "API does not report if automation runs" | Settings. |

### Seams for U-AUTO-RUNS (`extension-slots.ts`)

```ts
export interface InspectorTab { id: string; label: string; component: Type<unknown> }  // component inputs: rule, typeName, descriptor
export interface GuardCheckContract { expression: InputSignal<string>; typeName: InputSignal<string> }
export const EXTRA_TABS: readonly InspectorTab[] = [];
export const GUARD_CHECK: Type<GuardCheckContract> | null = null;
export function stateCounts(descriptor: Signal<TypeDetailResponse | null>): Signal<ReadonlyMap<string, number> | null> { return signal(null); }
```
`SqRuleInspector` inputs: `extraTabs: readonly InspectorTab[]` (default `[]`) and `guardCheck: Type<GuardCheckContract> | null` (default `null`; rendered under the guard textarea). `SqRuleDiagram` and `SqRuleSentences` input: `counts: ReadonlyMap<string, number> | null`, keyed by state IRI (null hides the lines). The host imports the three bindings from `extension-slots.ts` and passes them on; `stateCounts` is called once in the host's injection context. U-AUTO-RUNS replaces the bodies in `extension-slots.ts` and adds one provider to the host (index 6.1). It edits no other file of this unit.

## Steps

1. Create `testing/rules-fixture.ts`: Turtle for type `Task` with three ordered states, four transitions (one per trigger kind, one with `sq:label`, guard and message), Side effects of every kind including a CreateObject with two assignments, a relationship from a second type `Subtask` to `Task`, and `loadSession()`. Check: later specs import it. The fixture stubs `OntologyClient` with both `load` and `getWithEtag` (ruling 6).
2. `rule-model.ts`: `Rule`, `readRules`, `humanise` (the A-TLABEL rule and its five examples: `activate`, `autoClose`, `expire_hold`, `SLAReview`, `mark2Done`), `triggerPhrase`, `ruleChange`. Check: `rule-model.spec.ts` cases below.
3. `rule-actions.ts` and `rule-edits.ts`: port `automation-editing.ts:83-155` and `:158-276` with the changes in behaviours 9, 12, 13, 17, 19, 21 and the CreateObject rule. Action quad predicates come from the vocabulary parameter `iri`; the Side effect class from a table `LOG:Log, WEBHOOK:Webhook, SET_PROPERTY:SetProperty, CREATE_OBJECT:CreateObject`. The `property` parameter of `SET_PROPERTY` resolves to an IRI as in `:210-214`; an unknown name gives an inline error and no delta. Check: `rule-edits.spec.ts`, `rule-actions.spec.ts`.
4. `rule-diagram.ts`: `layoutDiagram` ports `:411-446` with the view box fix; `SqRuleDiagram` with `tabindex="0"`, `role="button"`, `aria-label` "`<label>`: `<from>` to `<to>`" on edges. Copy the four glyph characters from `:420,439`. Check: `rule-diagram.spec.ts`.
5. `inspector-sheet.ts` from `:351-360,505-556`. Check: `inspector-sheet.spec.ts`.
6. `rule-inspector.ts` from `:72-258` using `sq-field`, `SqDurationField`, vocabulary and the seams. Keep each component's styles under the 8 kB error, which is the gate, and under the 4 kB warning where it costs nothing (`angular.json:48-50`); split styles per component as listed. Check: `rule-inspector.spec.ts`.
7. `rule-sentences.ts` from `variant-a-rules.ts:28-112`, read only, with an "Edit" link carrying `queryParams: { transition: name }` and no `view`. Check: `rule-sentences.spec.ts`.
8. Rewrite `state-machine-view.ts` (call `scrollPageToTop()` on creation; the not-running notice of behaviour 4 lives here and nowhere else, ruling 15): selector and class name stay; `type` input stays; providers per "Sharing the session"; `?view=rules` toggles sentences; wide and phone selection; `beforeunload`. Check: `state-machine-view.spec.ts`.
9. Trim `transition-format.ts` to `compactDuration` and rewrite its spec as direct calls (the old cases at `transition-format.spec.ts:44-56` reach it through `describeTransition`: `PT72H` gives `72h`, `P3DT4H` gives `3d 4h`, `P1M` stays `P1M`). Check: that spec.
10. Delete `kit-state-machine-diagram.*`, `state-machine-diagram.*`, `gaps-note.*`. Before deleting run `git grep -nE "STATE_MACHINE_DIAGRAM|provideStateMachineDiagram|SqKitStateMachineDiagram|AutomationGapsNote|describeTransition|hasAutomatedTransitions|stateBrowseLink" -- sequeless-ui/projects sequeless-ui/e2e`. Pass: hits only in files this step deletes or rewrites. The old `state-machine-view.spec.ts` imports them, so it is rewritten in step 8.
11. Delete `trigger-editors/**` and `testing/editor-fixture.ts`. Run first `git grep -nE "provideAutomationEditors|SqTriggerEditor|SqGuardEditor|SqTimerField|SqSignalField|SqOnChangeField|editor-fixture" -- sequeless-ui/projects sequeless-ui/e2e`. Pass: hits only in `trigger-editors/**`, `public-api.ts`, shell `app.routes.ts` and its spec.
12. Shell: `ontology` route becomes `loadChildren: () => import("@sequeless/ontology").then((m) => m.ontologyRoutes)` (same form as `automation`, `app.routes.ts:30-32`). Drop its test in `app.routes.spec.ts`, the imports `SqGuardEditor`, `SqTriggerEditor`, `ONTOLOGY_EDITOR_PANELS`, `panelsFor`, and the header comment lines that name the token. Add a test that `ontology` loads `ontologyRoutes`.
13. Extension point: run `git grep -nE "ONTOLOGY_EDITOR_PANELS|panelsFor|provideOntologyEditorPanel|OntologyEditorPanel" -- sequeless-ui/projects sequeless-ui/e2e`. Pass: hits only in `ontology/src/lib/extension/**`, `ontology/src/public-api.ts` and the leftover comment in `ontology.routes.spec.ts` (step 12 already cleaned the shell spec). Then delete `extension/editor-panels.*`, remove `public-api.ts:12`, and remove any leftover mention in `ontology.routes.spec.ts`. If `type-editor/**` still matches, keep the file and its export, delete only the automation half, and say so in the PR (default, see "If blocked").
14. Update `public-api.ts` and the three README lines. Check: acceptance checks 1 to 3.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`) (lint with template accessibility rules, `ng test --watch=false`, shell production build). E2E is not edited by this unit; no Playwright spec touches `/automation` [C]. Nothing was run while specifying.

New cases by name:
- `rule-model.spec.ts`: reads all four trigger kinds; label prefers own `sq:label`, then descriptor, then humanise (the five A-TLABEL examples); states sorted by `order`; CreateObject assignments shown with `editable: false`; `ruleChange` returns same, changed and new.
- `rule-edits.spec.ts`: kind change defaults; timer refuses zero; signal refuses blank; collision warning list; guard blank saves null; rename refuses blank and duplicate; label set and clear; add transition picks an unused name and does nothing without states; remove transition removes Side effect nodes; add and remove Side effect at first, middle and last place; unknown property gives an error and no delta; undo restores; `watchable` lists only relationships pointing at the type; properties include inherited ones.
- `rule-diagram.spec.ts`: forward arcs above and backward below; view box covers a 4-hop arc; two edges between one pair differ; every path has `marker-end`; Enter, Space and click emit `select`; counts shown only when given.
- `inspector-sheet.spec.ts` (with a stubbed `matchMedia`): opens with `sqSheet` history state; Escape, popstate and widening close it; focus returns to the row; scroll lock is undone.
- `rule-inspector.spec.ts`: three tabs without extras; extra tab renders with inputs; guard-check seam renders; vocabulary-driven add form; add form hidden with a notice when the vocabulary failed; CreateObject not offered; derived-property note.
- `rule-sentences.spec.ts`: a sentence per trigger kind; guard and "Otherwise" text; ordered Side effects; edit link; no form controls in the view.
- `state-machine-view.spec.ts`: calls `describe` and never `ObjectsClient.transitions`; problem banner on error; no-machine message and Turtle link; `?view=rules` switches views and keeps `transition`; `?transition=` selects; running false shows the notice; settings failure shows none; descriptor reloads after `importRevision`; `beforeunload` only when dirty.
- `app.routes.spec.ts`, `ontology.routes.spec.ts`, `automation.routes.spec.ts`: as in "Owned files".

## Acceptance checks

1. `git ls-files sequeless-ui/projects/automation/src/lib/trigger-editors | wc -l` prints `0`. EXPECTED TO FAIL BEFORE CHANGE (prints 14).
2. `git grep -nE "provideAutomationEditors|ONTOLOGY_EDITOR_PANELS" -- sequeless-ui/projects sequeless-ui/e2e` exits 1 with no output. EXPECTED TO FAIL BEFORE CHANGE. Fail: exit 0.
3. D1 command from the index exits 1.
4. `git grep -nE "\.transitions\(|@angular/material" -- sequeless-ui/projects/automation/src/lib/state-machine-view ':!*.spec.ts'` exits 1. It fails on main at `type-list.ts:2` and passes once U-AUTO-LAND has merged.
5. `git grep -n "marker-end" -- sequeless-ui/projects/automation/src/lib/state-machine-view/rule-diagram.ts` exits 0.
6. `git ls-files sequeless-ui/projects/automation/src/lib/state-machine-view` lists no `kit-state-machine-diagram`, `state-machine-diagram` or `gaps-note`.
7. D4 gate exits 0.

## Not in this unit

- Try it, Runs, object counts, live guard validation: U-AUTO-RUNS.
- Landing cards: U-AUTO-LAND. The "Edit as Turtle" page itself: U-TURTLE.
- Editing CreateObject assignments (decision 34), editing a Side effect in place, a leave-page warning and a session shared with `/ontology` (decision 30; follow-up in index Section 9 and owner question Q8).
- Import concurrency (`If-Match`) and error display: U-ONT-SAVE. That unit edits only the `OntologyClient` stubs that still lack `getWithEtag`; `testing/rules-fixture.ts` already has it. The Material dialogs of the import flow: U-FORMS-ONT.
- The shared state graph stays in ui-kit for `/design-system`. `docs/architecture/02-decision-records.md:110` is history and stays.

## Rollback

Revert the PR. Nothing is published. The deleted files return with it.

## If blocked

- A client or model name differs from the U-CORE unit file (`choices` there is `choices?: readonly VocabularyChoiceResponse[] | null`): read `UI/core-api/src/public-api.ts` at the merge base, adapt call sites, and do not edit core-api (R3).
- `SqChangeCard` has another name: import what U-ONT-SHARED exports; if none, put `sq-import-bar` inside `sq-change-card-frame`.
- `type-editor/**` still injects `ONTOLOGY_EDITOR_PANELS`: keep `editor-panels.ts`, its export and its spec; delete the rest; the PR says why D12 still matches.
- Descriptor lacks `guard`, `guardMessage`, `actions` or `label` (older server): skip those comparisons and fall back to `humanise`.
- Vocabulary fails at run time: hide the add form and show a notice. Trigger radios still render from the four fixed kinds.
- Styles over the 4 kB warning (the gate is the 8 kB error): add a second `styles` entry (assumption 17). Do not edit `angular.json`.
