# A-DRYRUN: transition dry run and expression validation

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Closes #282`.
- Wave: 6.
- Depends on:
  - A-BOM2: the app must run on the `expression` release that has `ExpressionPort.validate` (library unit L-EXP) and the `ontology` release that has `Transition.label()` (L-ONT).
  - A-DESC: it creates `ActionResponse.from(Action)`, which this unit reuses for the `actions` member.
  - A-TLABEL: the response has a `label`; the one label rule is `TypeResponseMapper.transitionLabel`.
- Can run in parallel with: A-STATE, A-HIST, A-JSONLD, A-IMPORT.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## Goal

A client can ask what a transition would do, for a made-up object, without storing anything and without running a Side effect (`POST /api/types/{type}/transitions/{name}/dry-run`). A client can check an Expression for syntax errors and for property names the type does not have (`POST /api/types/{type}/expressions/validate`). A failing guard on the existing object endpoints answers 422 with a problem body instead of a server error. Serves D3 and D6 (#282).

## What this unit needs from the library (L-EXP)

The L-EXP unit file fixes the signatures. The implementer reads the released `expression-api` artifact and confirms:

```java
// package org.sequeless.expression.api
public record ExpressionDiagnostic(Severity severity, String message, int line, int column, int length) {
    public enum Severity { ERROR, WARNING }
}
// interface ExpressionPort
default List<ExpressionDiagnostic> validate(String expression)   // syntax only, never evaluates; an empty list means "no diagnostic"
```

1. `line` and `column` are 1-based and `0` means unknown; `length` is `0` when unknown. The app maps `0` to JSON `null` for `line`, `column` and `length` (the A-DRYRUN and U-CORE shapes are nullable).
2. The default method returns an empty list meaning "this adapter did not check", so test doubles compile. This unit treats an empty list as "valid" only because the app's adapter is the JEXL one, which really parses. Say so in the javadoc of `ExpressionChecker`. The JEXL adapter implements it by parsing only. A blank expression gives one ERROR with position `0, 0, 0`.
3. The release is a patch release (`always-bump-patch` in that repository), so the version bump is small but real.

If the released names differ, use them. Do not change the library. Today `ExpressionException` carries a message and a cause only `[C]`; a runtime failure therefore has no position.

## Owned files

| Path | Action |
|---|---|
| `APP/rest/TransitionDryRunController.java` | new |
| `APP/rest/ExpressionValidationController.java` | new |
| `APP/rest/ExpressionErrorAdvice.java` | new |
| `APP/rest/DryRunRequest.java`, `DryRunResponse.java`, `ExpressionValidationRequest.java`, `ExpressionValidationResponse.java` | new |
| `APP/expression/TransitionDryRun.java`, `ExpressionChecker.java`, `GuardContexts.java`, `JsonValues.java`, `package-info.java` | new |
| `APP/config/ExpressionToolsConfiguration.java` | new |
| `APPT/expression/TransitionDryRunTest.java`, `ExpressionCheckerTest.java`, `TransitionDryRunParityTest.java` | new |
| `APPT/rest/ExpressionErrorAdviceTest.java` | new |
| `APPT/ExpressionToolsEndToEndTest.java` | new |

Reads only: `APP/rest/ObjectsController.java` (guards run in `transitions` and in `fireTransition` `[C]`), `APP/rest/ActionResponse.java` (A-DESC), `APP/rest/TypeResponseMapper.java` (`transitionLabel`), `APP/rest/ApiExceptionAdvice.java` (problem style), the released `StateMachineInterpreter` (`org.sequeless.store.core.statemachine`; it builds the guard context from `self.<short name>`, `self.state` as the state IRI and the principal id `[C]`), and `ObjectState`.

`ArchitectureTest` forbids `org.sequeless.store.core..` in `APP/expression` `[C]`. So the dry run does not call the interpreter. It rebuilds its three context rules in `GuardContexts` and a parity test pins them.

## Contract

`POST /api/types/{type}/transitions/{name}/dry-run`

Request (all members optional; `{}` is valid):
```json
{"state":"Draft","properties":{"owner":"0b9d...","amount":5},"guard":"self.amount > 3"}
```
- `state`: a state short name, default the transition's `from` state. `properties`: values by short name, shaped as on `POST /objects/{type}`; derived and read-only properties are allowed here, because guards read them. `guard`: replaces the stored guard for this call; length at most 2000.

Response 200:
```json
{"transition":"activate","label":"Activate","trigger":"USER_ACTION","fromState":"Draft","toState":"Active",
 "available":false,"reason":"Project must have an owner before it can be activated",
 "guard":{"expression":"self.owner != null","result":false,"error":null},
 "actions":[ACTION]}
```
- `guard` is `null` when the transition has no guard and none was given. `result` is `true`, `false` or `null` (when `error` is set). A guard that returns anything but `true` gives `false`, as the interpreter does `[C]`.
- `error` is `{"message","line","column"}`. Syntax errors come from `validate` (first ERROR diagnostic); line and column `0` from the library become `null`. A runtime failure gives the exception message and `null` line and column.
- `available` is true when the object state equals `fromState` and the guard result is `true` or the guard is absent. `reason`: if the state differs, `Transition 'activate' leaves state 'Draft', not 'Active'` (the app writes this text itself; the released interpreter has no entry for such a transition); if the guard is false, the guard message or `Guard for transition 'activate' was not satisfied` (the interpreter's text `[C]`); if the guard has an error, `Guard could not be evaluated: <message>`; otherwise `null`.
- `actions` are the stored Side effects of the transition, unrendered, as in A-DESC. Nothing is stored, fired, rendered or sent.
- `trigger`, `fromState`, `toState` and `label` come from the stored transition. The trigger kind is not checked: any kind can be tried.

Status codes: 200; 400 (problem type `bad-request` with a detail naming the problem: guard longer than 2000 characters, unknown state, unknown property, a value that does not fit the property's datatype); 404 (unknown type: `ErrorResponse` as today; unknown transition or a type without a state machine: problem type `transition-not-found`, listed in index 5.2). No 422 here: a guard error is reported in the body.

`POST /api/types/{type}/expressions/validate`

Request `{"expression":"self.amount > 5"}`. Response 200:
```json
{"valid":true,"diagnostics":[{"severity":"ERROR","message":"...","line":1,"column":8,"length":2}],"unknownProperties":["foo"]}
```
- `line`, `column` and `length` of a diagnostic are `null` when the library reports `0`.
- `valid` is true when no diagnostic has severity `ERROR`. Unknown properties do not make it false: the app finds them with its own check against the type's properties, and the UI shows them as a warning.
- `unknownProperties`: after removing string literals, every `self.<identifier>` whose identifier is neither a property short name of the type nor `state`, distinct, in order of first use.
- Status codes: 200; 400 (`bad-request`) for a blank expression or one longer than 2000; 404 for an unknown type.

Existing endpoints: `ExpressionException` thrown while a guard runs on `GET /objects/{type}/{id}/transitions`, `POST .../transitions/{name}` and `POST .../signals/{name}` now gives 422 `application/problem+json`: type `https://sequeless.dev/problems/invalid-expression`, title `Invalid expression`, `errors:[{"message":"...","line":null,"column":null}]`. This replaces a server error `[R: no handler exists today]`. It is the one deliberate behaviour change under R1 (index 5.2).

## Steps

1. Write `GuardContexts.of(TypeDefinition, Optional<String> stateIri, Map<PropertyRef,Value>, String principalId)` that returns an `ExpressionContext` with the rules above. Check: `TransitionDryRunParityTest`.
2. Write `JsonValues` that turns a raw JSON value into a kernel `Value` by the property's datatype and cardinality (text-like datatypes to `TextValue`, `INTEGER` and `LONG` to `IntegerValue`, `DECIMAL` and `DOUBLE` to `DecimalValue`, `BOOLEAN`, `DATE`, `DATE_TIME`, a relationship to `ReferenceValue`, several values to `ListValue`). Read the kernel constructors. Check: `TransitionDryRunTest.rejectsValueThatDoesNotFitTheDatatype`.
3. Write `ExpressionChecker` (validate plus unknown properties) and `TransitionDryRun`. Evaluate with the app's `ExpressionPort` after `validate` returned no ERROR. Check: the two unit tests.
4. Write the controllers. Resolve the type with `MetaModelService.describeType` and the actions with `AutomationSource`, injected `@Lazy` as `CoreConfiguration` does `[C]`. Map actions with `ActionResponse.from`, the label with `TypeResponseMapper.transitionLabel`. Declare the beans in `ExpressionToolsConfiguration`. Check: `ExpressionToolsEndToEndTest`.
5. Write `ExpressionErrorAdvice` as `@RestControllerAdvice(assignableTypes = {ObjectsController.class, TransitionDryRunController.class, ExpressionValidationController.class})` with handlers for `ExpressionException` (422) and for the new not-found and bad-request exceptions of this unit (own exception classes in `APP/expression`). Do not edit `ApiExceptionAdvice`. Check: `ExpressionErrorAdviceTest`.
6. Add `@Operation` and `@ApiResponse` text in plain sentences to both controllers.

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (D3). Docker is needed for the end-to-end class.

- `TransitionDryRunTest`: `noGuardIsAvailableFromTheFromState`, `trueGuardIsAvailable`, `falseGuardUsesGuardMessage`, `stateMismatchIsUnavailableWithTheAppsOwnReason`, `overrideReplacesStoredGuard`, `syntaxErrorIsReportedInGuardErrorWithPosition`, `runtimeFailureIsReportedWithoutPosition`, `nonBooleanResultIsFalse`, `actionsAreReturnedAndNeverRun`, `rejectsUnknownState`, `rejectsUnknownProperty`, `rejectsValueThatDoesNotFitTheDatatype`, `rejectsOverrideLongerThan2000`.
- `ExpressionCheckerTest`: `validExpressionHasNoDiagnostics`, `syntaxErrorHasPosition`, `unknownPropertyIsListedOnce`, `stringLiteralsAreIgnoredWhenFindingProperties`, `stateIsNotUnknown`, `warningDoesNotMakeInvalid`.
- `TransitionDryRunParityTest`: for the transitions that leave the given state (no guard, guard true, guard false), `available` and `reason` equal the released `StateMachineInterpreter.availableTransitions` result for the same `ObjectState`. The wrong-state case is not in the parity test: the library returns no entry for a transition that does not leave the given state, so the response for it (`available: false` with the reason below) is the app's own and `TransitionDryRunTest` covers it. Tests are not scanned by `ArchitectureTest`, so they may import `store.core`.
- `ExpressionErrorAdviceTest` (plain, like `ApiExceptionAdviceTest`): `expressionExceptionMapsTo422InvalidExpression`, `notFoundMapsTo404TransitionNotFound`, `badRequestMapsTo400`.
- `ExpressionToolsEndToEndTest` (`@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-expression-tools")`, extends `PostgresTestcontainersSupport`): `dryRunOfActivateWithoutOwnerIsUnavailableWithMessage`, `dryRunOfActivateWithOwnerIsAvailableAndListsTwoActions`, `dryRunStoresNothing` (browse count of Task before and after), `dryRunOfUnknownTransitionIs404`, `dryRunWithAGuardErrorIs200NotA422` (a guard that fails at run time gives 200 with `guard.error` set, so the 422 handler is unreachable there), `validateReportsSyntaxErrorAndUnknownProperty`, `validateRejectsBlank`.
- Existing tests do not change. E2E (Playwright) is not touched; the UI units edit their specs by reading and do not run them in CI.

## Acceptance checks

1. `git grep -n "dry-run" -- sequeless-app/src/main/java` lists the controller. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "store.core" -- sequeless-app/src/main/java/org/sequeless/app/expression` exits 1 (no core import in the package).
3. `git grep -nE "renderTemplate|applyAction|fireAutomated|transitionService" -- sequeless-app/src/main/java/org/sequeless/app/expression sequeless-app/src/main/java/org/sequeless/app/rest/TransitionDryRunController.java` exits 1: nothing is fired or rendered.
4. D3 gate exits 0.

## Not in this unit

- A time limit or executor for evaluation: the 2000-character cap and the JEXL sandbox are the limits (ruling of round 2).
- Rendering Templates (URL and body) or running Side effects: out by design.
- Dry run of an Ontology document (A-IMPORT).
- A store method for previewing a transition (decision 15).
- Changing `ApiExceptionAdvice` (A-FILTER only).

## Rollback

Revert the PR. The only changed behaviour on existing endpoints is 500 to 422 for a failing guard, which reverts with it.

## If blocked

- `validate` is missing from the released port: stop and report. Do not parse JEXL in the app.
- A kernel `Value` constructor differs: follow the released one. Nothing else in the contract moves.
