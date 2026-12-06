# A-DESC: guard, guard message and Side effects on the type descriptor

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Closes #280`.
- Wave: 3.
- Depends on: A-OPS (it edits `TypeResponseMapper.java` first, property mapping only; this unit edits the transition mapping second).
- Can run in parallel with: A-FILTER, A-LABELS, A-SUGGEST, A-VOCAB, L-BOM.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## Goal

`GET /api/types/{type}` shows, for every transition of the type's state machine, the raw guard text, the guard message and the ordered list of Side effects. A client can draw a complete automation diagram from this one response. Existing members do not change. Serves D3 and D6 (#280).

## Owned files

| Path | Action |
|---|---|
| `APP/rest/ActionResponse.java` | new |
| `APP/rest/TransitionSummaryResponse.java` | edit (part, first; A-TLABEL adds `label` after this unit) |
| `APP/rest/TypeResponseMapper.java` | edit (part, second: transition mapping; A-OPS had it before, A-TLABEL has it after) |
| `APP/rest/TypesController.java` | edit |
| `APPT/rest/ActionResponseTest.java` | new |
| `APPT/rest/TypeResponseMapperTest.java` | edit |
| `APPT/TypesEndToEndTest.java` | edit |

Reads only: `APP/config/CoreConfiguration.java` (the `@Lazy AutomationSource` parameter at line 306 `[C]`); `APP/rest/ObjectPropertyMapper.java` (value rendering, `toWireValue` `[C]`); `docs/architecture/sq-vocabulary.md`; `APPT/WireCompatibilityTest.java` (it pins the top-level keys of the type detail only, so it stays green `[C]`); the released `automation-contract` (`Automation`, `TransitionRef`, `Action` and its four records, `PropertyAssignment`).

## Contract

Each entry of `stateMachine.transitions` in `TypeDetailResponse` keeps today's members `name, from, to, hasGuard, trigger, after, signalName, watch` `[C: TransitionSummaryResponse.java]` and gains:

```json
"guard": "self.owner != null",
"guardMessage": "Project must have an owner before it can be activated",
"actions": [ ACTION, ... ]
```

- `guard` is the raw Expression text, or `null` when the transition has none. `hasGuard` stays and equals `guard != null`.
- `guardMessage` is the text or `null`. It is never the generic fallback.
- `actions` is always an array, empty when the transition has no Side effect. The order is the order in the Ontology (`sq:action` is an `rdf:List`).
- Property and type names are short names, not IRIs, like everywhere else in this response.

ACTION shapes (a `kind` member first, then the members shown; absent values are JSON `null`, never omitted):

```json
{"kind":"SET_PROPERTY","property":"status","value":"x","expression":null}
{"kind":"CREATE_OBJECT","type":"Task","properties":[{"property":"title","value":null,"expression":"'Kickoff: ' + self.title"}]}
{"kind":"WEBHOOK","url":"https://example.org/hooks/project-activated","method":"POST","body":"{\"project\": \"${self.title}\"}"}
{"kind":"LOG","message":"Closed ${self.title}"}
```

`value` is the wire value of the kernel `Value`, rendered as `ObjectPropertyMapper` renders property values (text as string, integer and decimal as number, boolean, date and date-time as ISO text, reference as the id string, list as array). `expression` is bare Expression text. `url`, `body` and `message` are Templates and are returned unrendered.

Worked example `[I]`, Project `activate` from `reference.ttl` (`sequeless-app/src/main/resources/ontology/reference.ttl`): `guard` is `self.owner != null`; `actions[0]` is `CREATE_OBJECT` with `type` `Task` and one property `title` with `expression` `'Kickoff: ' + self.title`; `actions[1]` is `WEBHOOK` with the URL and body written in that file. `hold`, `resume` and `close` return `guard: null`, `guardMessage: null`, `actions: []`.

Status codes do not change: 200, 404 (unknown type), 403. Exposure: guard text and webhook URL and body become readable on this public descriptor. `GET /api/ontology` already returns the same facts to any caller `[R]`, and the app has no HTTP role check `[C]`. Decision 22 accepts this. Do not add a configuration flag in this unit.

## Steps

1. Create `APP/rest/ActionResponse` as a `public sealed interface` that permits four nested public records `SetProperty`, `CreateObject`, `Webhook` and `Log`, each with a first component `String kind`. Add a nested record `PropertyAssignment(String property, Object value, String expression)`. Add `static ActionResponse from(Action action)` with an exhaustive `switch` and no `default`, so a fifth `Action` fails to compile. Keep it public and independent of `TypeResponseMapper`: A-DRYRUN calls it. Check: `ActionResponseTest`.
2. Edit `TransitionSummaryResponse`: append `String guard`, `String guardMessage`, `List<ActionResponse> actions` after `watch`, and document them in the record javadoc. The javadoc paragraph at lines 11-20 that says the descriptor lists only `USER_ACTION` transitions is false `[C]` (`TypeResponseMapper.toStateMachineResponse` maps every transition without a filter). Replace it with one correct sentence. Check: compile, `TypesEndToEndTest.projectActivateShowsGuardMessageAndActions`.
3. Edit `TypeResponseMapper`: keep `toDetail(TypeDescription, Schema)` (line 93) as a delegate that passes `new Automation(schema.ontologyVersion(), Map.of())`; add `toDetail(TypeDescription, Schema, Automation)`. Pass the `Automation` to `toStateMachineResponse` (line 134) and `toTransitionSummary` (line 148). Look up `automation.actions(new TransitionRef(machine.iri(), transition.fromStateIri(), transition.name()))` and map with `ActionResponse::from`. Check: `TypeResponseMapperTest`.
4. Edit `TypesController`: add a constructor parameter `@Lazy AutomationSource automationSource` (null check like the existing one), and in `describeType` call `automationSource.automation(TenantId.DEFAULT)` and the three-argument mapper. `@Lazy` is required for the reason `CoreConfiguration` documents: the port registry validates in the second singleton pass `[C]`. Update the class javadoc. Check: the end-to-end test starts the context.
5. Do not touch `ObjectsController`, `ApiExceptionAdvice`, `CoreConfiguration` or `application.yaml`.

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (D3).

- `APPT/rest/TypeResponseMapperTest.java` (edit): keep `rollupSummaryRendersAnInCriterionValueAsAList`. It calls the two-argument `toDetail` at line 85 and must still pass. Add:
  - `transitionSummaryCarriesGuardGuardMessageAndActions`
  - `transitionWithoutActionsHasAnEmptyActionsArray`
  - `twoArgumentToDetailGivesEmptyActionsForEveryTransition`
- `APPT/rest/ActionResponseTest.java` (new): `setPropertyKeepsValueAndExpression`, `createObjectListsAssignmentsWithShortNames`, `webhookKeepsUrlMethodAndBody`, `webhookWithoutBodyHasNullBody`, `logKeepsMessage`, `valuesRenderLikeObjectProperties`.
- `APPT/TypesEndToEndTest.java` (edit): add `projectActivateShowsGuardMessageAndActions` (the example above) and `projectHoldHasNoGuardAndNoActions`. Existing tests stay as they are: `projectShowsStateMachineWithStatesAndTransitions` asserts seven transitions and `hasGuard` and is not affected `[C]`.
- `APPT/WireCompatibilityTest.java`: no change expected. Do not edit it (A-LABELS and A-JSONLD own those key sets).

E2E (Playwright) is not touched.

## Acceptance checks

1. `git grep -n "guardMessage" -- sequeless-app/src/main/java/org/sequeless/app/rest/TransitionSummaryResponse.java` exits 0. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "AutomationSource" -- sequeless-app/src/main/java/org/sequeless/app/rest/TypesController.java` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -nF "user-actionable transitions" -- sequeless-app/src/main/java/org/sequeless/app/rest/TransitionSummaryResponse.java` exits 1 after the change (the line of the false javadoc sentence is gone). EXPECTED TO FAIL BEFORE CHANGE: it exits 0 on main today `[C]`.
4. D3 gate exits 0.

## Not in this unit

- `label` on transitions (A-TLABEL) and on the per-object transitions list.
- Behaviour-detail hiding (decision 22's reversal).
- Rendering Templates or Expressions (A-DRYRUN reports their results).
- Documentation of the new members (A-DOCS).

## Rollback

Revert the PR. The change only adds members, so older clients are not affected either way.

## If blocked

- `AutomationSource` cannot be injected into the controller (assumption 3 fails): create `APP/automation/TypeActions.java`, a small class that reads the source, and inject that. Say so in the PR. Do not edit `MetaModelService`.
- A context test fails with two `AutomationSource` beans: the Temporal test configuration declares a `@Primary` one `[C]`. Production wiring has one bean; do not change the test.
- A-OPS has not merged `TypeResponseMapper` property changes: wait; do not merge the two edits by hand.
