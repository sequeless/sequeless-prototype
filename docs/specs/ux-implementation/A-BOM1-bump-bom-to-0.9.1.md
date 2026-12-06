# A-BOM1: Bump the prototype from BOM 0.6.0 to BOM 0.9.1

- Repository: `sequeless/sequeless-prototype`. Branch `ux/a-bom1`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: A-BOM1`.
- Wave: 1.
- Depends on: nothing. The BOM 0.9.1 is already released (tag `sequeless-bom-v0.9.1`, 2026-12-04) [C].
- Can run in parallel with: L-ONT, L-QRY, L-STO, L-EXP and the UI wave 1 units. Every backend unit that edits `sequeless-app` (A-OPS, A-LABELS, A-VOCAB, A-FILTER and the rest) waits for this unit, because a forced compile fix may land in a file that unit owns.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repositories.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred. `APP/` is `sequeless-app/src/main/java/org/sequeless/app/`; `APPT/` is `sequeless-app/src/test/java/org/sequeless/app/`.

## Goal

The root `pom.xml` imports `sequeless-bom` 0.9.1 instead of 0.6.0, and `main` still builds and passes its Java gate. The application then runs on the libraries as they are on their `main` branches (except three artifacts that the BOM 0.9.1 itself lags, see the table). No behaviour of the REST API changes except where a library changed it on purpose, and each such case is listed in the PR body.
It serves done check D3. D5 (the BOM is neither 0.6.0 nor 0.9.1) stays failing until A-BOM2 merges, so this unit does not satisfy it.

## Owned files

- `pom.xml` (repository root): edit. The only intended change is line 55, inside the `sequeless-bom` import (lines 52 to 58): `<version>0.6.0</version>` becomes `<version>0.9.1</version>` [C]. The parent `sequeless-build-parent` stays at 0.1.2 (lines 5 to 9). Version 0.1.3 of the parent only adds managed versions for two ArchUnit artifacts [C]; it is not needed.
- Any file, in any module, that this unit's own gate needs changed to restore compilation or tests. Each one is the smallest fix, and the PR body lists it with a one-line reason (index owned-file rule and rule R3). Likely places are listed under "Contract". This unit merges alone: no other unit is open on `sequeless-app` while it runs, so it makes every fix its gate needs, even in a file that a later unit owns. Open PRs rebase on `main` after it merges.
- The `jena.version` property in the root `pom.xml` (line 35, `6.1.0` on main), only when step 3 shows that the BOM's Jena adapter needs a higher version.

No UI file changes. Do not touch `sequeless-app/pom.xml`: its 24 `org.sequeless` dependencies have no version and come from the BOM [C].

Reads only: `GLOSSARY.md`, `docs/agents/handoff.md`, `sequeless-app/pom.xml`, `.github/workflows/ci.yml`, and the `CHANGELOG.md` of each module in the table below (read them in the sibling repository on GitHub).

## Contract

Repository rules [C]:
- Gate (done check D3): in the repository root on JDK 25, with the GitHub Packages token already in the environment (never in a command line or a file): `mvn spotless:apply && mvn -B -Prelease verify`. CI runs `mvn -B -ntp verify` through the reusable workflow at `workflows-v0.1.3`. Several integration tests start Testcontainers (Postgres, Temporal) and need Docker.
- The repository has no PR title lint, but the index fixes the form `<type>(<scope>): <summary>` (5.10). Never `feat!`.

Artifacts whose pinned version changes between the BOM at tag `sequeless-bom-v0.6.0` and the BOM at tag `sequeless-bom-v0.9.1` [C: both `sequeless-bom/pom.xml` files read]. Each BOM manages 36 artifacts besides its own version. Fourteen of them differ, and the BOM version itself differs too:

| Artifact | In 0.6.0 | In 0.9.1 | Declared in `sequeless-app/pom.xml` |
|---|---|---|---|
| `sequeless-bom` | 0.6.0 | 0.9.1 | not applicable |
| `ontology-core` | 0.2.1 | 0.3.0 | yes |
| `behaviour-contract` | 0.2.1 | 0.3.0 | yes |
| `automation-contract` | 0.2.1 | 0.3.0 | yes |
| `ontology-testfixtures` | 0.2.1 | 0.3.0 | yes (test) |
| `ontology-jena-adapter` | 0.4.0 | 0.4.1 | yes |
| `ontology-postgres-adapter` | 0.1.1 | 0.2.0 | no (arrives through the store adapter if at all) |
| `query-core` | 0.2.2 | 0.2.3 | yes |
| `query-schema-adapter` | 0.2.4 | 0.4.0 | yes |
| `query-postgres-jsonb-adapter` | 0.2.2 | 0.3.0 | yes |
| `query-spring-boot-autoconfig` | 0.4.1 | 0.7.0 | yes |
| `query-testkit` | 0.2.2 | 0.3.0 | yes (test) |
| `store-core` | 0.1.0 | 0.1.1 | yes |
| `store-postgres-jsonb-adapter` | 0.1.0 | 0.2.0 | yes |
| `store-testkit` | 0.1.0 | 0.2.0 | yes (test) |

Unchanged between the two BOMs: `kernel-identity`, `kernel-values`, all `filter-*`, all four `expression-*`, `automation-api`, `automation-core`, `automation-testkit`, `automation-inprocess-adapter`, `automation-temporal-adapter`, `automation-spring-boot-autoconfig`, `schema-contract`, `query-field`, `query-field-testfixtures` and the three `knowledge-*` entries.
BOM 0.9.1 still lags the repositories for `expression-api` (0.1.2, repository 0.1.3), `expression-spring-boot-autoconfig` (0.1.4, 0.1.5) and `ontology-jena-adapter` (0.4.1, 0.5.0) [R]. Do not fix that here. L-BOM and A-BOM2 close it.

Library changes that can break the build or a test (from the module changelogs [C]; none is a major version):
- `query-schema-adapter` 0.3.0 and 0.4.0 and `query-spring-boot-autoconfig` 0.5.0: sort honours the ontology `sortable` hint, and filter honours the `filterable` hint. A browse that sorts or filters on a property whose hint is false is now rejected. Watch `APP/query/ReleasedBrowsePortAdapter.java`, `APP/query/DefaultObjectQueryService.java`, `APP/query/DirectFieldPaths.java`, and the tests `APPT/QueryEndToEndTest.java` and `APPT/ObjectsEndToEndTest.java`.
- `ontology-core` 0.3.0: the validation API and a typed failure `NoConsistentOntologyException` when no consistent ontology exists. Watch `APP/admin/DefaultOntologyAdministration.java`, `APP/config/IndexPreparingOntologyAdministration.java`, `APPT/OntologyEndToEndTest.java`, `APPT/TypesEndToEndTest.java`, `APPT/ReasonerSwitchEndToEndTest.java`.
- `store-postgres-jsonb-adapter` 0.2.0 copies the Command Postgres adapter with migrations `V1` and `V3` to `V12`. The host has its own wiring in package `org.sequeless.store.postgres` under `sequeless-app/src/main/java/` (`ComposedMigrations.java`, `PostgresMigratingDataSource.java`, `PostgresPersistenceAutoConfiguration.java`). Its frozen migration copies sit in `sequeless-app/src/test/resources/frozen-migrations/`, and the test `sequeless-app/src/test/java/org/sequeless/store/postgres/PostgresMigrationsSettlingIT.java` covers them. Watch these first if a migration or startup test fails.
- `store-core` 0.1.1, `store-testkit` 0.2.0, `ontology-testfixtures` 0.3.0, `query-testkit` 0.3.0: new or moved contracts and fixtures. Watch test classes that extend a testkit contract.

## Steps

1. Branch `ux/a-bom1` from `origin/main`. Check: `git grep -n "<version>0.6.0</version>" -- pom.xml` prints line 55.
2. Edit `pom.xml` line 55 to `0.9.1`. Change nothing else in that file. Check: `git diff` shows one changed line.
3. Compare the Jena pin with the BOM. The root `pom.xml` pins `jena.version` 6.1.0; sequeless-ontology main builds `ontology-jena-adapter` with Jena 6.3.0 (`ontology-jena-adapter/pom.xml`, property `jena.version`). Read that file at the tag of the adapter version that BOM 0.9.1 manages (`ontology-jena-adapter` 0.4.1). If its Jena version is higher than the root pin, raise `jena.version` in the root `pom.xml` to it, and say so in the PR body. If it is not higher, leave the pin and record the comparison. Check: the PR body names both versions.
4. Run `mvn spotless:apply && mvn -B -Prelease verify`. Check: exit 0, or a list of failures to fix in step 5. Capture the failing class and test names.
5. For each compile or test failure, fix it with the smallest change that restores the old behaviour of the application:
    1. Read the failure and the changelog of the module named in it. Find the changed method, record or default.
    2. Edit the application file at the call site (a signature, an import, a constructor argument). Do not refactor, rename or move anything.
    3. If a test fails because a library now enforces documented behaviour (for example the `sortable` hint), fix the test fixture or the test input, not the production code. Say so in the PR body.
    4. Never weaken or delete a test to make it pass. Never change a REST response shape to hide a difference.
    5. Add the file and a one-line reason to the PR body section "Files changed only to restore the build".
    6. Rerun the gate after each batch of fixes. Check: the failure set shrinks.
6. If one artifact still breaks the build after step 5 and the cause is a library defect, pin that one artifact back as a temporary exception: add an explicit entry for it to `<dependencyManagement>` in the root `pom.xml`, above the `sequeless-bom` import, with the old version and a comment `TEMPORARY: pinned back, <reason>`. A direct entry wins over an imported one. Record it in the PR body and in the final report. A-BOM2 reviews it.
7. When the gate is green, open the PR. Title: `build(deps): bump sequeless-bom from 0.6.0 to 0.9.1`. Body, in this order: `Unit: A-BOM1`; the table of changed artifacts above; "Files changed only to restore the build" (or `none`); "Temporary pins" (or `none`); "Not run" (for example the Playwright specs, and the Java gate when Docker is missing).
8. Wait for the `build` and `ui` checks and CodeQL. Merge by squash. A block by the update rule alone, with every required check green on a current head, may be merged with `--admin`; record each use in the PR body.
9. If Renovate has opened its own BOM PR by then, do not merge it. Close it with a comment that this unit replaced it.
10. Tell the dependent units that `main` now holds BOM 0.9.1. State the merge commit in the final report.

## Tests required

- No new test. The gate is the proof: the whole `sequeless-app` test suite must pass as before.
- Test files may change only under step 5.3. List each in the PR body.
- E2E: the Playwright specs under `sequeless-ui/e2e/` are not touched and not run (they are opt-in and never run in CI [C]). Say so in the PR body.
- Gate command: `mvn spotless:apply && mvn -B -Prelease verify` (D3).

## Acceptance checks

Run in a clone at the PR head. They search tracked files only.
1. `git grep -n -A2 "<artifactId>sequeless-bom</artifactId>" -- pom.xml`. Pass: the output contains `<version>0.9.1</version>`. Fail: it shows 0.6.0. EXPECTED TO FAIL BEFORE CHANGE.
2. `! git grep -n -A2 "<artifactId>sequeless-bom</artifactId>" -- pom.xml | grep -q "<version>0.6.0</version>"`. Pass: exit 0 (the BOM is no longer 0.6.0). Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE. This is only the first half of D5; D5 itself also rejects 0.9.1 and passes only after A-BOM2.
3. `git diff --name-only origin/main...HEAD`. Pass: `pom.xml` plus only the files listed in the PR body section "Files changed only to restore the build". Fail: any other path.
4. `git diff origin/main...HEAD -- pom.xml | grep '^[+-] '`. Pass: the lines show only the BOM version, plus the `jena.version` line if step 3 raised it, plus any `TEMPORARY` entries named in the PR body. Fail: any other change.
5. `mvn spotless:apply && mvn -B -Prelease verify`. Pass: exit 0. Fail: any other status.
6. The D1 command from the index (section 1, with the `filter-dsl` import forms and `/prototype/`). Pass: exit 1 and no output (D1 still holds). Fail: exit 0.

## Not in this unit

- The final BOM version that carries the four library releases: L-BOM, then A-BOM2.
- The parent POM bump to 0.1.3, the stale text about BOM pins in `docs/overview/repository-landscape.md` and `docs/build-notes.md`, and the line in `README.md` that names parent 0.1.2. A-DOCS may refresh them; this unit leaves the docs alone.
- Any new feature, endpoint or API field. Any rename or cleanup beyond what a check needs.
- UI files.

## Rollback

Revert the PR (one commit). That restores BOM 0.6.0 and every restoring fix together. Nothing is published by this unit, so nothing else needs undoing. Later units that rely on the new libraries are reverted first.

## If blocked

- The token is missing or Maven cannot resolve `org.sequeless` artifacts: export the token in the shell that runs `mvn`, in the variable that the `github` server entry of your Maven settings reads. Never write it to a file in the repository. If it stays unresolved, push the branch, let CI run the gate, and read the CI log instead.
- Docker is missing: run `mvn -B -Prelease verify -DskipITs` when the build supports it, and record the integration tests as "Not run" in the PR body. CI runs them.
- A test fails only on a timing or port conflict that also fails on `origin/main`: record it in the PR body as a known flaky test, with the CI run link, and continue.
- A failure needs a change in a file that a later unit owns (for example `APP/query/DefaultObjectQueryService.java`): make the smallest fix here and list it. Later units start after this one merges, so they rebase on it. Open PRs that touch the file rebase after this unit merges.
- Two or more artifacts need a temporary pin: stop after the second, push the branch as a draft PR, and report the failing tests to the owner. Do not pin more than two.
- A library change looks like a defect in the library: do not edit the library from this unit. Pin that artifact back (step 6) and report it.
