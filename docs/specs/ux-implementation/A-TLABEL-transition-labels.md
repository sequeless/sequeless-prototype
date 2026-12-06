# A-TLABEL: transition labels

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Closes #286`.
- Wave: 5.
- Depends on:
  - A-RELATED: it edits `ObjectsController.java` before this unit (part order A-FILTER, A-RELATED, A-TLABEL).
  - A-DESC: it edits `TransitionSummaryResponse.java` and `TypeResponseMapper.java` before this unit.
  - A-BOM2: the app must run on the released `ontology` artifacts that carry `Transition.label()` (library unit L-ONT).
- Can run in parallel with: A-STATE, A-IMPORT. A-HIST and A-DRYRUN wait for this unit: they call `TypeResponseMapper.transitionLabel`.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## Goal

Every transition shown by the API has a display label: the `sq:label` of the transition in the Ontology (else its `rdfs:label`), or a humanised form of its name. The label appears on the type descriptor (`stateMachine.transitions[].label`) and on `GET /api/objects/{type}/{id}/transitions` (`label` on each element). The UI never has to format `autoClose` itself. Serves D3 and D6 (#286).

## What this unit needs from the library (L-ONT)

The L-ONT unit file fixes the signature. The implementer still reads the released `behaviour-contract` artifact and checks it matches:

```java
public record Transition(String name, String fromStateIri, String toStateIri, TriggerSpec trigger,
        Optional<String> guard, Optional<String> guardMessage, Optional<String> label)
// the six-component constructor stays and gives an empty label
```

1. `label()` is filled from `sq:label` (then `rdfs:label`) on the transition node. A transition without either has an empty label. The library does not humanise and does not fall back to the local name.
2. A present label is never blank in the library. This unit still treats a blank value as absent (see Contract).

If the released names differ, use the released names. Do not change the library.

## Owned files

| Path | Action |
|---|---|
| `APP/rest/TransitionSummaryResponse.java` | edit (part, second: adds `label` after A-DESC's `guard`, `guardMessage`, `actions`) |
| `APP/rest/TransitionResponse.java` | edit |
| `APP/rest/TypeResponseMapper.java` | edit (part, third: transition mapping and the label helper) |
| `APP/rest/ObjectsController.java` | edit (part, third: only the `transitions` method and one private helper) |
| `APPT/rest/TypeResponseMapperTest.java` | edit |
| `APPT/TypesEndToEndTest.java` | edit |
| `APPT/TransitionsEndToEndTest.java` | edit |

Reads only: `APP/config/CoreConfiguration.java`; `sequeless-app/src/main/resources/ontology/reference.ttl` (no `sq:label` on any transition `[C]`; do not edit it, because `OntologyFixtureDriftTest` pins it byte for byte to the released fixture `[C]`); `docs/architecture/sq-vocabulary.md` (A-DOCS updates the `sq:label` row).

## Contract

- `TransitionSummaryResponse` gains `String label` as its last component. JSON: `"label": "Auto Close"`.
- `TransitionResponse` becomes `(String name, String label, boolean available, String reason)`. JSON: `{"name":"activate","label":"Activate","available":false,"reason":"Project must have an owner before it can be activated"}`. This is the shape of index 5.3.7.
- `label` is never `null` and never blank.
- Rule for `label`: the library's `label()`, which is the transition's `sq:label`, else its `rdfs:label`, with blank values filtered (trimmed; L-ONT); when `label()` is empty or blank, `humanise(name)`. The UI repeats this rule for an old server (U-AUTO-EDIT).
- Rule for `humanise(String name)`: replace every run of `_`, `-` and white space by one space; insert a space between a lower-case letter or digit and a following upper-case letter, and between an upper-case letter and an upper-case letter that is followed by a lower-case letter; then upper-case the first letter of each word and leave the other letters as they are. Examples: `activate` gives `Activate`; `autoClose` gives `Auto Close`; `expire_hold` gives `Expire Hold`; `SLAReview` gives `SLA Review`; `mark2Done` gives `Mark2 Done`.
- Status codes do not change.
- Worked example with `reference.ttl` `[I]` (no transition has `sq:label` there): Project `activate`, `hold`, `resume`, `close` give `Activate`, `Hold`, `Resume`, `Close`; the automated `autoClose`, `expireHold`, `reopen` give `Auto Close`, `Expire Hold`, `Reopen`.

## Steps

1. In `TypeResponseMapper`, add package-private `static String transitionLabel(Transition transition)` and a private `humanise(String)`. Use `transition.label()`. Package-private is enough: A-HIST and A-DRYRUN call it from controllers in `APP/rest`, and it is the only label rule in the app. Check: `TypeResponseMapperTest.transitionLabelUsesSqLabelWhenPresent`, `transitionLabelFallsBackToHumanisedName`, `blankSqLabelFallsBackToHumanisedName`, `humaniseHandlesCamelCaseUnderscoresAndAcronyms`.
2. In `TransitionSummaryResponse`, append `String label`; document it. In `TypeResponseMapper.toTransitionSummary` (find it by name; line numbers moved) pass `transitionLabel(transition)`. Check: `TypesEndToEndTest.projectTransitionsCarryLabels`.
3. In `TransitionResponse`, add `label` as the second component and change the factory to `from(TransitionAvailability availability, String label)`. The only caller is `ObjectsController`. Check: compile.
4. In `ObjectsController.transitions` (the method that serves `GET /objects/{type}/{id}/transitions`), build a `Map<String,String>` from name to `TypeResponseMapper.transitionLabel(...)` over the object's state machine transitions (add a private static helper next to `userActionTransitionNames`) and call `TransitionResponse.from(availability, labels.get(availability.name()))`. Leave the filter to `USER_ACTION` names and the interpreter call exactly as they are. Check: `TransitionsEndToEndTest.draftProjectHasOnlyActivateUnavailableWithGuardMessage` (extended).
5. Do not change `StateMachineInterpreter`, `TransitionAvailability` or any store type. The label is read from the `Behaviour` the controller already holds `[C]`, so no store release is needed.

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (D3).

- `APPT/rest/TypeResponseMapperTest.java` (edit; A-DESC has already added cases): add the four cases named in step 1. Build `Transition` objects through the released constructor with and without a label.
- `APPT/TypesEndToEndTest.java` (edit): add `projectTransitionsCarryLabels` (the seven labels above). `perObjectTransitionsStillOfferOnlyUserActionTransitions` (`TypesEndToEndTest.java:275`) keeps its name-only assertions and passes, because it reads `TransitionResponse::name` `[C]`.
- `APPT/TransitionsEndToEndTest.java` (edit): in `draftProjectHasOnlyActivateUnavailableWithGuardMessage` (line 169) also assert `activate.label()` equals `Activate`. The helper `fetchTransitions` (line 500) deserialises `TransitionResponse` and keeps working because the record gains a component the JSON now carries.
- `APPT/TemporalTransitionActivationEndToEndTest.java`: no change. It deserialises the same record `[C]`; Docker and Temporal are needed to run it, so say "not run" in the PR when they are missing.

E2E (Playwright) is not touched. The UI reads `label` through U-CORE (optional field until this unit lands).

## Acceptance checks

1. `git grep -n "String label" -- sequeless-app/src/main/java/org/sequeless/app/rest/TransitionSummaryResponse.java sequeless-app/src/main/java/org/sequeless/app/rest/TransitionResponse.java` prints two lines. Fail: fewer. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "transitionLabel" -- sequeless-app/src/main/java` exits 0 (helper exists and is used by two classes). EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "humanise" -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectsController.java` exits 1: the controller calls only `transitionLabel`, so the rule lives in one place.
4. D3 gate exits 0 with the GitHub Packages token already in the environment.

## Not in this unit

- Editing labels in the UI or reading them in the ontology editor (U-AUTO-EDIT).
- `label` on states (already present: `StateResponse.label` `[C]`).
- Changing `reference.ttl` to add `sq:label` on a transition. A new fixture row belongs to the library (`ontology-testfixtures`) and is not needed here.
- The `sq:label` row of `docs/architecture/sq-vocabulary.md` (A-DOCS).

## Rollback

Revert the PR. A published library version cannot be unpublished, but the library change is additive, so the old app still runs with it.

## If blocked

- The released `Transition` has no label accessor: A-BOM2 did not pick up L-ONT. Stop and report. Do not add a label field in the app.
- A-RELATED has not merged its `ObjectsController` part: wait. Do not rebase by hand over its edits.
- `TransitionResponse.from(TransitionAvailability)` has a caller in a test: update that test in this PR and list it in the PR body.
