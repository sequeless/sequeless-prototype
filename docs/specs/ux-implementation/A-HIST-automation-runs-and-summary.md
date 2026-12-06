# A-HIST: automation runs and summary endpoints

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Refs #281`. The PR says that pending timers per object (`GET /api/objects/{type}/{id}/timers`) are not built and that guard refusals and stale timers leave no record. The owner closes or splits #281.
- Wave: 6.
- Depends on:
  - A-BOM2: the app must run on the store release that carries the history port (library unit L-STO).
  - A-STATE: the summary counts objects per state and lists the objects in a state through the `state` field (`facets=state`, `filter[state][eq]`).
  - A-TLABEL: `transitionLabel` uses its `TypeResponseMapper.transitionLabel`, the one label rule.
  - A-LABELS (through A-STATE): `APP/query/ReferenceLabelResolver.java` gives `objectLabel`.
- Can run in parallel with: A-DRYRUN, A-IMPORT, A-JSONLD. U-AUTO-RUNS follows it.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## What this unit uses from the library (L-STO)

The L-STO unit file fixes these signatures (package `org.sequeless.store.spi`, in `store-core`; `Page` and `PageResult` are in `org.sequeless.spi.object`). The implementer reads the released `store-core` artifact and checks that they match. The port is not core, so `APP/automation/history` may use it under `ArchitectureTest`.

```java
public interface AutomationHistory {
    PageResult<RunRecord> runs(Scope scope, RunQuery query);
    List<RunCounts> counts(Scope scope, String typeIri, Optional<String> machineIri, Instant since);
    Map<ObjectId, Instant> lastEntered(Scope scope, Collection<ObjectId> objectIds, String stateIri); // at most 500 ids
}
public record RunQuery(String typeIri, Optional<String> machineIri, Optional<ObjectId> objectId,
        Optional<String> transitionName, Optional<RunOutcome> outcome, Page page) {}
public record RunRecord(String id, Instant occurredAt, RunOutcome outcome, Optional<String> transitionName,
        Optional<ObjectId> objectId, Optional<String> typeIri, Optional<String> machineIri,
        Optional<String> fromStateIri, Optional<String> toStateIri, Optional<String> principalId,
        Optional<String> cause) {}
public record RunCounts(String transitionName, long fired, long failed) {}
```

- The app passes both the type IRI and the machine IRI of the type's state machine in every `RunQuery`.
- `Page` size is 1 to 500. This unit caps `size` at 100.
- `lastEntered` holds only objects with a fired transition into the state. An object created in the initial state has no entry; use its creation time (`ObjectView` audit).
- Failure rows can lack the object, the transition name, the states and the principal: those fields are empty `Optional`s and become JSON `null`.
- The adapter `PostgresAutomationHistory(JdbcClient)` is not auto-configured. This unit builds it (step 4).
- No migration exists. If the released signatures differ, use the released ones and say so in the PR; do not add SQL to the app.

## Owned files

| Path | Action |
|---|---|
| `APP/rest/AutomationRunsController.java` | new |
| `APP/rest/RunResponse.java`, `APP/rest/RunPageResponse.java`, `APP/rest/AutomationSummaryResponse.java` | new |
| `APP/automation/history/RunHistoryService.java`, `AutomationSummaryService.java`, `package-info.java` | new |
| `APP/config/AutomationHistoryConfiguration.java` | new |
| `APPT/automation/history/RunHistoryServiceTest.java`, `AutomationSummaryServiceTest.java` | new |
| `APPT/AutomationRunsEndToEndTest.java` | new |

Reads only: `APP/rest/ObjectsController.java` (the ETag and scope idiom), `APP/automation/OutboxRelay.java` (how `AutomationPort` is resolved through `ObjectProvider` `[C]`), `APP/query/ObjectQueryService.java`, `APP/query/ReferenceLabelResolver.java` (A-LABELS), `APPT/ChangeEventFailureRecordIT.java` (how a failure is recorded in a test), `docs/architecture/automation.md`.

## Contract

Both endpoints are under the API base path. The type is a short name or IRI, resolved by `MetaModelService.describeType`; an unknown type gives 404 `ErrorResponse` as today `[C]`. A type without a state machine returns an empty page and an empty summary, not an error.

`GET /api/automation/{type}/runs?page=0&size=20&outcome=FIRED|FAILED&transition=<name>&objectId=<uuid>`

Status codes: 200, 400 (problem type `invalid-query`, with a `violations` array, for an unknown `outcome` or a malformed `objectId`), 404. `page` below 0 becomes 0; `size` is capped at 100 and below 1 becomes 20. Items are ordered newest first, ties by id descending. Response is the page envelope with `facets` always `{}`:

```json
{"items":[{"id":"fired:42","occurredAt":"2026-12-01T10:15:30Z","outcome":"FIRED","transition":"activate","transitionLabel":"Activate","trigger":"USER_ACTION","objectId":"7f0c...","objectLabel":"Alpha","fromState":"Draft","toState":"Active","principal":"anonymous","cause":null}],
 "page":0,"size":20,"totalItems":1,"totalPages":1,"facets":{}}
```

- `id` is a string: `fired:` or `failed:` followed by `RunRecord.id`. The two ids come from different tables, so the prefix keeps them unique. Clients treat the id as opaque.
- `trigger` comes from the current definition, found by transition name. A name that the current Ontology no longer has gives `trigger: null` and `transitionLabel: null`.
- `transitionLabel` is `TypeResponseMapper.transitionLabel(transition)` from A-TLABEL, called in the controller (package `rest`; the helper is package-private). The history package only returns the matching `Transition` object.
- `fromState` and `toState` are short names: convert the library's state IRIs with `StateNames.nameOf(String)` from A-STATE (the same rule as `ObjectPropertyMapper.shortName`). The summary's `states[].state` and `transitions[].name` are short names too, so a client joins them to descriptor states by short name.
- Nullable members: `transition`, `transitionLabel`, `trigger`, `objectId`, `objectLabel`, `fromState`, `toState`, `principal`, `cause`. `cause` is set only for FAILED. `transition` is `null` for a failure of a change event or timer, which the store records without a transition name `[R]`; such rows are excluded when `transition` is given. `objectId` is `null` when a failure cannot be tied to an object. `fromState` and `toState` are short names.

`GET /api/automation/{type}/summary?days=30`

Status codes: 200, 400 (`days` outside 1 to 365), 404.

```json
{"running":true,
 "states":[{"state":"Draft","objects":12}],
 "transitions":[{"name":"expireHold","trigger":"TIMER","fired":4,"failed":1,"waiting":2,"nextDueAt":"2026-12-03T08:00:00Z"}],
 "waitingDerived":true}
```

- `running` is true when `ObjectProvider<AutomationPort>.getIfAvailable()` is not null (the same test the relay uses).
- `states` lists every state of the machine in machine order, with the exact object count (from `facets=state`, A-STATE). A state with no object shows `0`.
- `transitions` lists every transition of the machine. `fired` and `failed` are counts since now minus `days`. `waiting` and `nextDueAt` are only non-zero for `TIMER` transitions: `waiting` is the number of objects now in the transition's `from` state; `nextDueAt` is the smallest of (the instant the object last entered that state, or its creation time when no entry is recorded) plus `after`. At most 500 objects per state are scanned for `nextDueAt` (the `lastEntered` limit); `waiting` stays exact (it is the browse total). Other trigger kinds give `waiting: 0` and `nextDueAt: null`.
- `waitingDerived` is always `true`: the numbers are derived, never read from a scheduler.

## Steps

1. Read the released history port and compare it with the signatures above. Put any difference in the PR body.
2. Create `RunHistoryService` and `AutomationSummaryService` in `APP/automation/history/`. They take the port, `MetaModelService`, `ObjectQueryService` and `ReferenceLabelResolver`. They hold no state. If a type in `org.sequeless.store.core..` is needed, `ArchitectureTest` forbids it in this package `[C]`; move only that class to `APP/rest/`. Check: both service tests.
3. Create the response records, `AutomationRunsController` (two `@GetMapping` methods with `@Operation` and `@ApiResponse` in plain sentences). Invalid input throws the existing `org.sequeless.store.core.api.InvalidQueryException(List<Violation>)`, which `ApiExceptionAdvice` already renders as 400 `invalid-query` with a `violations` array. Add no advice class; the exception is thrown in `APP/rest` (the history package may not import `store.core`). Compute `transitionLabel` in the controller with `TypeResponseMapper.transitionLabel`. Check: `AutomationRunsEndToEndTest`.
4. Create `AutomationHistoryConfiguration`. Build the port as `new PostgresAutomationHistory(JdbcClient.create(dataSource))` with the `sequelessPersistenceDataSource` bean (the qualifier `CoreConfiguration` uses `[C]`), and declare the two services. Do not edit `CoreConfiguration`.

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (D3). Docker is needed for the end-to-end class.

- `RunHistoryServiceTest`: `mapsFiredRecordWithTriggerFromDefinition`, `mapsFailedRecordWithCauseAndNullObject`, `unknownTransitionHasNullTrigger`, `passesFiltersToTheQuery`, `shortensStateIris`, `transitionFilterExcludesFailuresWithoutATransitionName`.
- `AutomationSummaryServiceTest`: `countsObjectsPerStateInMachineOrder`, `waitingCountsOnlyTimerTransitions`, `nextDueIsEarliestEntryPlusAfter`, `usesCreationTimeWhenNoEntryIsRecorded`, `scansAtMost500ObjectsForNextDue`, `typeWithoutStateMachineGivesEmptySummary`.
- `AutomationRunsEndToEndTest` (`@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-runs")`, extends `PostgresTestcontainersSupport`): `firedTransitionAppearsAsFiredRun` (set an owner, fire `activate`; no automation adapter is needed because the commit writes the row `[R]`), `runsFilterByOutcomeAndTransition`, `failedRunAppearsWithCause` (record a failure through the released recorder bean), `summaryCountsTheFiredTransition`, `summaryRunningIsFalseWithoutAnAdapter`, `unknownTypeIs404`, `invalidOutcomeIs400`, `malformedObjectIdIs400`, `daysOutsideOneTo365Is400`, `pageSizeIsCappedAt100`. The controller parses and checks the parameters, so these checks live here and not in the service tests.
- No existing test changes. E2E (Playwright) is not touched.

## Acceptance checks

1. `git grep -n "automation/{type}" -- sequeless-app/src/main/java` lists the controller. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -nE "JdbcClient|JdbcTemplate|SELECT " -- sequeless-app/src/main/java/org/sequeless/app/automation/history sequeless-app/src/main/java/org/sequeless/app/rest/AutomationRunsController.java` exits 1: no SQL in the app. Fail: any line.
3. D3 gate exits 0.
4. The PR body names the released store version and the library PR, and says "Refs #281" with the two "not built" statements.

## Not in this unit

- Pending timers per object (`GET /api/objects/{type}/{id}/timers`), cancelling timers, recording guard refusals and stale timers (index Section 9).
- Any write path or new table. Reads only.
- The runs panel in the UI (U-AUTO-RUNS) and the docs (A-DOCS).

## Rollback

Revert the PR. The store library release stays published and is harmless: the port is only read.

## If blocked

- The released port differs from the signatures above in a way the services cannot absorb: stop, post the difference in the PR, and leave the PR open. Do not query the tables from the app.
- A-STATE is late: open the PR as draft with the service tests only, then finish when A-STATE merges.
- The failure table has no object id: show `objectId: null`; the UI must cope (U-AUTO-RUNS).
