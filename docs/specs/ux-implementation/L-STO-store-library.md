# L-STO: Store library, a read port over automation run history

- Repository: `sequeless/sequeless-store` (not the prototype repository). Branch `ux/l-sto`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: L-STO`.
- Wave: 1.
- Depends on: nothing.
- Can run in parallel with: L-ONT, L-QRY, L-EXP, A-BOM1 and the UI wave 1 units. It shares no file with them.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repository.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred.

## Goal

The store library offers a read-only port, `AutomationHistory`, over data it already writes: fired transitions in `sq_outbox` and failed automation work in `sq_automation_failure`. The port lists runs, counts them per transition over a time window, and tells when each object last entered a state. It adds no write path and no new table. The change is additive and reaches a released version on GitHub Packages, ready for L-BOM.
It serves done check D13 and, through L-BOM, A-BOM2 and A-HIST, issue #281 (decision 14).

## Owned files

All paths are in `sequeless-store`. All are `new` unless marked `edit`.

- `store-core/src/main/java/org/sequeless/store/spi/AutomationHistory.java`: the port.
- `store-core/src/main/java/org/sequeless/store/spi/RunQuery.java`, `RunRecord.java`, `RunCounts.java`, `RunOutcome.java`: value types in the same package.
- `store-postgres-jsonb-adapter/src/main/java/org/sequeless/store/postgres/PostgresAutomationHistory.java`: the adapter over `JdbcClient`.
- Tests: `store-core/src/test/java/org/sequeless/store/spi/RunQueryTest.java`, `RunRecordTest.java`, `RunCountsTest.java`, and `store-postgres-jsonb-adapter/src/test/java/org/sequeless/store/postgres/PostgresAutomationHistoryIT.java`.

No migration. The highest migration is `V12__automation_failure.sql`; there is no `V2` [C: `store-postgres-jsonb-adapter/src/main/resources/db/migration/sequeless/postgres/`]. The index says this unit adds no migration. A `V13` index is only an option under "If blocked", and this unit does not add one, see "If blocked".

Do not edit `CHANGELOG.md` files, `.release-please-manifest.json` or `release-please-config.json`.

Reads only: `CONTRIBUTING.md`, `Makefile`, `CLAUDE.md`, `docs/agents/design-preferences.md`, `docs/table-contract.md`, `store-core/src/main/java/org/sequeless/store/core/usecase/DefaultTransitionService.java` (payload built at lines 391 to 407), `store-core/src/main/java/org/sequeless/spi/outbox/OutboxEntry.java` (`KIND_TRANSITION_FIRED = "TransitionFired"`), `store-core/src/main/java/org/sequeless/spi/object/Page.java` and `PageResult.java`, `store-postgres-jsonb-adapter/src/main/java/org/sequeless/store/postgres/PostgresAutomationFailureRecorder.java`, `.../PostgresOutboxPort.java`, `store-postgres-jsonb-adapter/src/test/java/org/sequeless/store/postgres/PostgresOutboxPortIT.java` (model for seeding `sq_outbox`), `.../PostgresAutomationFailureRecorderIT.java`, `.../StoreTestSchema.java`, `store-core/src/test/java/org/sequeless/store/ArchitectureTest.java`.

## Contract

Repository rules [C]:
- Gate: `make verify`, which runs `./mvnw -B verify` (Spotless, Enforcer, `ArchitectureTest`, tests; Testcontainers integration tests need Docker). Format first with `./mvnw -q spotless:apply`. JDK 25.
- Reading from GitHub Packages needs `GITHUB_PACKAGES_TOKEN` in the environment. Never put it in a command line or a file.
- PR title: Conventional Commit, checked by the `pr-title` job. The subject must not start with an upper-case letter. Never use `feat!` or a `BREAKING CHANGE` footer.
- Merge: the repository permits only rebase merges [C: `CONTRIBUTING.md` step 6]. Each commit of the PR lands on `main` and release-please reads each one. So the PR must have one commit with a Conventional Commit message, equal to the PR title. Squash locally before you open the PR.
- `release-please-config.json` has the `maven-workspace` plugin, no `bump-minor-pre-major` and no `always-bump-patch`. A `feat` gives a minor version.
- Layering [C: `docs/agents/design-preferences.md`]: ports and their value types live in `org.sequeless.store.spi`. They use only the JDK, the released kernel and ontology contracts and each other. No Spring, Jena or Lombok there. Spring `JdbcClient` belongs to the adapter module.

Port and types (package `org.sequeless.store.spi`). `Scope` is `org.sequeless.kernel.identity.Scope`; `ObjectId` is `org.sequeless.kernel.values.ObjectId`; `Page` and `PageResult` are in `org.sequeless.spi.object`.

```java
public interface AutomationHistory {
    PageResult<RunRecord> runs(Scope scope, RunQuery query);
    List<RunCounts> counts(Scope scope, String typeIri, Optional<String> machineIri, Instant since);
    Map<ObjectId, Instant> lastEntered(Scope scope, Collection<ObjectId> objectIds, String stateIri);
}
public enum RunOutcome { FIRED, FAILED }
public record RunQuery(String typeIri, Optional<String> machineIri, Optional<ObjectId> objectId,
        Optional<String> transitionName, Optional<RunOutcome> outcome, Page page) {}
public record RunRecord(String id, Instant occurredAt, RunOutcome outcome, Optional<String> transitionName,
        Optional<ObjectId> objectId, Optional<String> typeIri, Optional<String> machineIri,
        Optional<String> fromStateIri, Optional<String> toStateIri, Optional<String> principalId,
        Optional<String> cause) {}
public record RunCounts(String transitionName, long fired, long failed) {}
```
- These shapes match the index (index 5.4): `RunQuery` takes the library `Page(number, size)` with size 1 to 500 [C] and `Optional<String> machineIri`, because failure rows name a machine and often no object [R]. `RunRecord.id` is a `String`, because a failure id is a workflow id such as `<uuid>:<index>` or a timer key.
- Compact constructors: `typeIri` not blank; every `Optional` not null; `RunCounts.transitionName` not blank and both counts at least 0; `RunRecord.id` not blank, `cause` present only for FAILED.
- All three methods filter by `scope.tenantId().value()`. There is no authorization check in the port. The host decides who may call it.
- `lastEntered` accepts at most 500 ids and throws `IllegalArgumentException` above that. An empty collection returns an empty map without a query. The result holds only objects that have a fired transition into `stateIri`. An object created in its initial state has no such row, and the caller falls back to its own creation time.

What `FIRED` and `FAILED` mean:
- `FIRED` is one `sq_outbox` row with `kind = 'TransitionFired'` [C]. Its `payload` keys are `objectId, tenantId, principalId, transitionName, fromState, toState, ontologyVersion, self, typeIri, machineIri` [C: lines 396 to 406]. `fromState` and `toState` are state IRIs. `occurredAt` is `occurred_at`. `id` is the row id. There is no trigger kind in the payload. A-HIST derives the trigger from the current definition by transition name.
- `FAILED` is one `sq_automation_failure` row [C: V12]: `workflow_id, tenant_id, workflow_type, machine_iri, from_state, transition_name, cause, failed_at`. `transition_name`, `machine_iri` and `from_state` are NULL for a change event and for a timer failure [R]. `id` is `workflow_id`. `toStateIri` and `principalId` are empty for FAILED.
- The object of a failure comes from `workflow_id`. Its first 36 characters are a UUID. For a change event or a transition action it is the `sq_outbox.id` (the action form adds `:<index>`), so `object_id` comes from that outbox row. For a timer it is the object id (the key is `objectId|stateIri|transitionName`) [R]. Resolve the outbox row first. When none matches, use the prefix as the object id. The type is `sq_object.type_iri` for that object [C: V1 columns `id, tenant_id, type_iri, state, deleted_at`]. A failure whose object cannot be resolved has no type. It is returned only through the machine IRI rule below.
- Not recorded, so never returned: guard refusals and stale timers [R]. Dead-lettered outbox rows (`dead_lettered_at`, `error`) are a separate failure record and are not read here.
- A run belongs to a type when its object has exactly that type IRI (the payload `typeIri` for FIRED, `sq_object.type_iri` for FAILED), or when `machineIri` is present and the run names that machine in `machine_iri` (FIRED payload `machineIri`, FAILED column). The second rule finds transition failures that have no resolvable object. Objects of a subtype carry the subtype IRI, so the caller passes each IRI it needs. A-HIST passes both the type and the machine IRI [C: its unit file asks for both].

SQL shape for `runs` (named parameters; build the optional predicates only when present; the two parts are combined with `UNION ALL` only when no outcome filter is set; order `ORDER BY occurred_at DESC, id`; `LIMIT`/`OFFSET` from `Page`; total from a `count(*)` over the same union):

```sql
-- FIRED
SELECT id::text AS id, occurred_at, payload->>'transitionName' AS transition_name, object_id,
       payload->>'typeIri' AS type_iri, payload->>'machineIri' AS machine_iri,
       payload->>'fromState' AS from_state, payload->>'toState' AS to_state,
       payload->>'principalId' AS principal_id, NULL AS cause, 'FIRED' AS outcome
FROM sq_outbox
WHERE tenant_id = :tenant AND kind = 'TransitionFired'
  AND (payload->>'typeIri' = :typeIri OR payload->>'machineIri' = :machineIri)
-- FAILED (key_id is left(workflow_id, 36)::uuid when it matches the UUID pattern, else NULL)
SELECT f.workflow_id AS id, f.failed_at AS occurred_at, f.transition_name,
       COALESCE(o.object_id, f.key_id) AS object_id, s.type_iri, f.machine_iri, f.from_state,
       NULL AS to_state, NULL AS principal_id, f.cause, 'FAILED' AS outcome
FROM (SELECT x.*, CASE WHEN left(x.workflow_id, 36) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                       THEN left(x.workflow_id, 36)::uuid END AS key_id
      FROM sq_automation_failure x WHERE x.tenant_id = :tenant) f
LEFT JOIN sq_outbox o ON o.id = f.key_id AND o.tenant_id = f.tenant_id
LEFT JOIN sq_object s ON s.id = COALESCE(o.object_id, f.key_id) AND s.tenant_id = f.tenant_id
WHERE (s.type_iri = :typeIri OR f.machine_iri = :machineIri)
```
When `machineIri` is empty, bind it as `NULL`, so its comparison never matches. Optional predicates, added to the `WHERE` of each part with `AND`: for FIRED, `object_id = :objectId` and `payload->>'transitionName' = :transition`; for FAILED, `COALESCE(o.object_id, f.key_id) = :objectId` and `f.transition_name = :transition`. The pattern admits only a full UUID layout, so the `::uuid` cast cannot fail the query. `counts` groups the same two parts by transition name over `occurred_at >= :since` and merges the two result sets in Java; FAILED rows with a NULL transition name are skipped. `lastEntered` is `SELECT object_id, max(occurred_at) FROM sq_outbox WHERE tenant_id = :tenant AND kind = 'TransitionFired' AND payload->>'toState' = :state AND object_id IN (:ids) GROUP BY object_id`.

Performance: `sq_outbox` has an index on `tenant_id` and the partial claim index [C: V1 for the tenant index; V4, V5, V9 and V10 for the claim index]. Each query scans the tenant's outbox rows and filters them inside the database. That is acceptable at the expected size (assumption 14). The follow-up index is described under "If blocked".

## Steps

1. Clone `sequeless/sequeless-store`, branch `ux/l-sto` from `origin/main`. Run `make verify` for a baseline. Check: it passes.
2. Create the five types in `store-core` and their three unit tests. Check: tests pass, `ArchitectureTest` passes.
3. Create `PostgresAutomationHistory` with a public constructor `PostgresAutomationHistory(JdbcClient)` that rejects null, like `PostgresAutomationFailureRecorder` [C]. Use `JdbcClient` named parameters. Convert `object_id` with `ObjectId` and timestamps with `OffsetDateTime` to `Instant`. Check: it compiles under the adapter module's Enforcer rules.
4. Create `PostgresAutomationHistoryIT` (Testcontainers `postgres:18`, `StoreTestSchema.migrate(dataSource)`), modelled on `PostgresOutboxPortIT` for the outbox inserts and `PostgresAutomationFailureRecorderIT` for failures. Insert `sq_object` rows with a plain `INSERT` of the V1 columns. Check: the cases below pass.
5. Run `./mvnw -q spotless:apply` then `make verify`. Check: exit status 0.
6. Squash to one commit. Open the feature PR. Title: `feat(store): add a read port over automation run history`. Body: first line `Unit: L-STO`, the port signature, the SQL notes, and "Not run".
7. Merge by rebase after all checks are green (`gh pr merge <n> --rebase`).
8. Release chain, in this order:
    1. The push to `main` runs the Release workflow. release-please opens or updates the PR `chore: release main`, label `autorelease: pending`. Find it with `gh pr list --repo sequeless/sequeless-store --label "autorelease: pending"`.
    2. Read its diff. Expect a minor bump for `store-core` (to 0.2.0) and `store-postgres-jsonb-adapter` (to 0.3.0), and a patch bump for `store-testkit`.
    3. If any package moves to `1.0.0` or another major, or the label is `autorelease: snapshot`: stop, leave the PR open, report (Blocker 6).
    4. Otherwise wait for green checks and merge with `--rebase`. The merge tags and deploys to GitHub Packages in the same run.
    5. Confirm the Release run is green and lists the deployed modules. Note every released version.
9. Edit the feature PR body: add the release PR link and the released versions (D13).
10. Hand over: L-BOM opens the `sequeless-bom` bump (`store-core`, `store-postgres-jsonb-adapter`, `store-testkit`). A-BOM2 bumps the prototype. A-HIST then wires `new PostgresAutomationHistory(jdbcClient)` in `APP/config/AutomationHistoryConfiguration.java`.

## Tests required

- `RunQueryTest`: `rejectsBlankTypeIri`, `rejectsNullOptionals`, `keepsThePage`.
- `RunRecordTest`: `rejectsBlankId`, `causeOnlyForFailed`, `keepsAllFields`.
- `RunCountsTest`: `rejectsNegativeCounts`, `rejectsBlankTransitionName`.
- `PostgresAutomationHistoryIT` cases: `listsFiredTransitionsNewestFirst`, `filtersByObjectTransitionAndOutcome`, `pagesWithTheCorrectTotal`, `listsAChangeEventFailureWithItsObjectAndType`, `listsATimerFailureByTheObjectPrefix`, `listsATransitionFailureByMachineIriWhenItsObjectCannotBeResolved`, `machineIriAloneDoesNotMatchAnotherMachine`, `skipsAFailureWithNoObjectAndNoMachineMatch`, `isTenantScoped`, `countsFiredAndFailedPerTransitionInTheWindow`, `lastEnteredReturnsTheLatestFiredIntoTheStateAndSkipsOthers`, `lastEnteredWithNoIdsReturnsAnEmptyMapWithoutAQuery`, `lastEnteredRejectsMoreThan500Ids`.
- No testkit contract and no in-memory adapter: there is one adapter, and the design preferences say to avoid unifying early [C].
- Gate: `./mvnw -q spotless:apply && ./mvnw -B verify`, token in the environment. No e2e spec is touched. If Docker is missing locally, the integration test does not run: say so under "Not run" and rely on CI.

## Acceptance checks

Run in a clone at the PR head. They search tracked files only.
1. `git ls-files store-core/src/main/java/org/sequeless/store/spi/AutomationHistory.java store-postgres-jsonb-adapter/src/main/java/org/sequeless/store/postgres/PostgresAutomationHistory.java`. Pass: both paths print. Fail: fewer than two lines. EXPECTED TO FAIL BEFORE CHANGE.
2. `git ls-files store-postgres-jsonb-adapter/src/main/resources/db/migration`. Pass: no `V13` line (this unit adds no migration). Fail: a `V13` file appears.
3. `git grep -n "INSERT INTO\|UPDATE \|DELETE FROM" -- store-postgres-jsonb-adapter/src/main/java/org/sequeless/store/postgres/PostgresAutomationHistory.java`. Pass: exit 1 and no output (read only). Fail: exit 0.
4. `./mvnw -B verify`. Pass: exit 0. Fail: any other status.
5. After the release, `git show origin/main:.release-please-manifest.json` shows `store-core` above `0.1.1` and `store-postgres-jsonb-adapter` above `0.2.0`, both still `0.x`. Pass: yes. Fail: a `1.x` value or no change.
6. The feature PR body names the release PR and the released versions (D13). Pass: present. Fail: absent.

## Not in this unit

- The BOM pin: L-BOM. The prototype bump: A-BOM2.
- The REST endpoints `GET /api/automation/{type}/runs` and `/summary`, the trigger kind, object labels, the derived `waiting` counts and `nextDueAt`: A-HIST.
- Recording guard refusals and stale timers, a per-object pending-timers endpoint, and reading dead-lettered outbox rows (decision 14, Section 9).
- A write path, a run table, a retention policy, and a trigger kind in the `TransitionFired` payload (`DefaultTransitionService` stays unchanged).
- An index migration. See "If blocked".

## Rollback

Revert the feature PR with a new `revert:` PR (a rebase repository: the revert is also one commit). Published versions cannot be unpublished. A bad release gets a corrective patch release. The prototype does not use the port until A-HIST merges, so a revert before A-BOM2 has no consumer effect. After A-HIST, revert A-HIST first.

## If blocked

- A reviewer or a slow query asks for an index: add `V13__outbox_fired_type_index.sql` with `CREATE INDEX CONCURRENTLY IF NOT EXISTS sq_outbox_fired_type_idx ON sq_outbox ((payload->>'typeIri'), occurred_at DESC) WHERE kind = 'TransitionFired'`, start the file with the line `-- flyway:executeInTransaction=false` as V10 does [C], and update `PostgresMigrationFrozenSetsTest.liveCommandSetContainsV1AndV3ToV12AndNoV2` and `docs/table-contract.md`. Say in the PR why. Do this only on request.
- The `workflow_id` rule does not resolve timer failures (the key format differs from the report): return those failures with an empty object and type, let the machine IRI rule find them when they name a machine, and say so in the PR body. A-HIST then shows fewer failures, not wrong ones.
- `ArchitectureTest` rejects a type in `org.sequeless.store.spi`: keep the type free of Spring and JDBC, and use only the allowed packages listed in the test.
- Docker is missing: rely on CI for the integration test and record it under "Not run".
- release-please proposes a major, or the Release workflow fails: stop, leave the PR open, and report. Never edit the manifest or the config by hand.
- The release PR has no checks: close and reopen it once. If it stays blocked by the update rule alone with every required check green on a current head, `gh pr merge --admin --rebase` is allowed. Record the use in the PR body.
