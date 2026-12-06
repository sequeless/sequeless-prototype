# A-BOM2: Bump the prototype to the BOM that carries the four library releases

- Repository: `sequeless/sequeless-prototype`. Branch `ux/a-bom2`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: A-BOM2`.
- Wave: 3.
- Depends on: L-BOM (the new BOM version must be released and deployed, because the build resolves it from GitHub Packages) and A-BOM1 (both units write the root `pom.xml`; A-BOM1 is first and moved the import from 0.6.0 to 0.9.1).
- Can run in parallel with: A-RELATED, A-FILTER, A-DESC and the UI units. A-STATE, A-TLABEL, A-HIST, A-DRYRUN and A-IMPORT wait for this unit, because each reads a new library feature.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repositories.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred. `APP/` is `sequeless-app/src/main/java/org/sequeless/app/`; `APPT/` is `sequeless-app/src/test/java/org/sequeless/app/`.

## Goal

The root `pom.xml` imports the `sequeless-bom` version that L-BOM released (expected `0.10.0`; read the real value, see step 1). The application builds against the new releases of the ontology, query, store and expression libraries, and the Java gate passes. No application code uses the new library features yet: each feature unit does that later.
It serves done check D3 and completes D5 (the BOM is neither 0.6.0 nor 0.9.1).

## Owned files

- `pom.xml` (repository root): edit, part second. A-BOM1 had it first. The only intended change is the `<version>` line inside the `sequeless-bom` import (line 55 after A-BOM1 [I: A-BOM1 changes the value only, so the line number holds]; locate it with `git grep -n -A2 "<artifactId>sequeless-bom</artifactId>" -- pom.xml`).
- Any file, in any module, that this unit's own gate needs changed to restore compilation or tests, each listed in the PR body with a one-line reason. Expect none: the library changes are additive. Rebase on `main` first. This unit makes every fix its own gate needs, even in a file that another open unit owns (for example A-FILTER, A-DESC or A-LABELS), and lists each such file in the PR. It merges alone. The open PRs of other units rebase on `main` after it merges.
- The `jena.version` property in the root `pom.xml` (line 35), only when step 4 shows that the new BOM's Jena adapter needs a higher version than the pin.
- If A-BOM1 left a `TEMPORARY` pin in the root `pom.xml`, this unit removes it when the new BOM fixes the cause, and keeps it when it does not. Record the choice in the PR body.

No UI file changes. Do not touch `sequeless-app/pom.xml`: A-FILTER is its first owner (index 5.9) and A-JSONLD its second.

Reads only: `docs/agents/handoff.md`, `GLOSSARY.md`, `sequeless-app/pom.xml`, `.github/workflows/ci.yml`, the PR bodies of L-ONT, L-QRY, L-STO, L-EXP and L-BOM (in their repositories), and the changed classes named below.

## Contract

Repository rules [C]:
- Gate (done check D3): in the repository root on JDK 25, with the GitHub Packages token in the environment (never in a command line or a file): `mvn spotless:apply && mvn -B -Prelease verify`. CI runs `mvn -B -ntp verify` and, for the UI, `npm run ci:ui`. Integration tests need Docker.
- PR title form `<type>(<scope>): <summary>`, never `feat!` (index 5.10).

What the new BOM brings. The released versions come from the PR bodies of the four library units. The classes below are the planned additive changes; read the released artifacts for the final names.

| Library unit | Artifacts moved | What the application can use afterwards | Used by |
|---|---|---|---|
| L-ONT | `ontology-core`, `ontology-jena-adapter`, `behaviour-contract`, `ontology-testfixtures` | `OntologyIssue` with `code`, `line`, `column`; `Transition` with `label`; `OntologyAdministration.validate` | A-IMPORT, A-TLABEL |
| L-QRY | `query-field`, `query-schema-adapter`, `query-postgres-jsonb-adapter`, `query-testkit` | `StateField` (`KEY`, `PATH`) and a state Field in every root scope | A-STATE |
| L-STO | `store-core`, `store-postgres-jsonb-adapter` | `AutomationHistory` port and `PostgresAutomationHistory` | A-HIST |
| L-EXP | `expression-api`, `expression-jexl-adapter` | `ExpressionPort.validate` and `ExpressionDiagnostic` | A-DRYRUN |

Dependent patch bumps (for example `query-core`, `store-testkit`, `automation-contract`) also arrive. L-BOM also moves the artifacts where BOM 0.9.1 lagged the repositories: `expression-api`, `expression-spring-boot-autoconfig`, `ontology-jena-adapter` and `ontology-postgres-adapter` [R].

Places where an additive change can still break the build or a test (check these first if the gate fails):
- A new Field in every query scope. `APP/query/DirectFieldPaths.java` and `APP/query/ReferenceFacetLabels.java` look Fields up by path, so they should not notice [C: both read `scope.facets()` and match a path]. Tests that count the Fields of a scope would. Search `APPT/` with `git grep -n "facets()" -- sequeless-app/src/test`.
- `OntologyIssue` has three more components. Code that builds one with three arguments still compiles. Code that serialises one directly would add keys. `APP/rest/OntologyReportResponse.java` maps issues field by field into `Issue(severity, subjectIri, message)` [C], so the 422 body should not change. Check `APPT/rest/ApiExceptionAdviceTest.java`, which builds an `OntologyIssue` [C].
- `Transition` has one more component. Code that uses accessors or the six-argument constructor still compiles. `APP/rest/TypeResponseMapper.java` and the interpreter use accessors [R].
- Fakes that implement the library interfaces: `FakeOntologyAdministration` in `APPT/admin/DefaultOntologyAdministrationTest.java`, the one in `APPT/admin/DefaultMetaModelServiceTest.java`, `ActivatingAdministration` in `APPT/config/IndexPreparingOntologyAdministrationTest.java`, and the anonymous `ExpressionPort` in `APPT/config/CoreConfigurationContextRunnerTest.java` [C]. New default methods keep them compiling. A class that does not compile here means a library method is not a default: report it to the library unit. The production decorator `APP/config/IndexPreparingOntologyAdministration.java` also implements the library interface [C]. It compiles, but its inherited `validate` throws `UnsupportedOperationException` until A-IMPORT overrides it. Leave it alone in this unit.
- Index preparation. With the state Field in every scope, the released query side will create an expression index on the state column for each tenant the first time it prepares indexes. No test under `sequeless-app/src/test` asserts the set of indexes that the released adapter creates today: the index tests (`APPT/config/IndexPreparationTest.java` and the proof tests) use hand-built doubles [C]. So this unit lists no test for the state index, and the gate run is the check. If a Testcontainers test fails on an unexpected index, fix its expectation and list it in the PR body.

## Steps

1. Read the released BOM version. Primary source: the PR body of L-BOM. Cross-check: `gh api repos/sequeless/sequeless-build/tags --jq '.[].name' | grep '^sequeless-bom-v' | sort -V | tail -3`. The two must agree. Call it `<bom>` below. Check: the tag exists and is above 0.9.1.
2. Confirm A-BOM1 is merged: `git show origin/main:pom.xml | grep -n -A2 "<artifactId>sequeless-bom</artifactId>"` shows `0.9.1`. If it shows `0.6.0`, stop and wait. Check: 0.9.1 is on `main`.
3. Branch `ux/a-bom2` from `origin/main`. Edit only the BOM `<version>` line to `<bom>`. Check: `git diff` shows one changed line.
4. Compare the Jena pin with the new BOM. Read the `jena.version` that the released `ontology-jena-adapter` of `<bom>` was built with (sequeless-ontology, `ontology-jena-adapter/pom.xml`, at the adapter's release tag; main builds with 6.3.0). If it is higher than `jena.version` in the root `pom.xml` (6.1.0 on main, or the value A-BOM1 left), raise the pin to it. Otherwise leave it. Record both versions in the PR body. Check: the PR body names both.
5. Run `mvn spotless:apply && mvn -B -Prelease verify`. Check: exit 0, or a list of failures.
6. Confirm the application resolves the new artifacts: `mvn -B -ntp -pl sequeless-app dependency:list -DincludeGroupIds=org.sequeless` and compare `ontology-core`, `query-field`, `store-core` and `expression-api` with the versions in the four library PR bodies. Check: they match.
7. For each failure, apply the same rule as A-BOM1 step 5: the smallest fix at the call site, no refactor, a test fixture changed only when a library now enforces documented behaviour, and every touched file listed in the PR body under "Files changed only to restore the build". Never weaken a test. If a library method that should be a default is abstract, report it and do not work around it in a fake.
8. Remove a `TEMPORARY` pin left by A-BOM1 if the gate stays green without it. Check: the root `pom.xml` has no `TEMPORARY` text, or the PR body says why one remains.
9. Open the PR. Title: `build(deps): bump sequeless-bom from 0.9.1 to <bom>`. Body, in this order: `Unit: A-BOM2`; the library PR links and versions from L-ONT, L-QRY, L-STO, L-EXP and L-BOM; "Files changed only to restore the build" (or `none`); "Temporary pins" (or `none`); "Not run".
10. Wait for `build`, `ui` and CodeQL. Merge by squash. An update-rule-only block, with every required check green on a current head, may use `--admin`; record each use in the PR body.
11. If Renovate has opened its own BOM PR, do not merge it. Close it with a comment that this unit replaced it.
12. Announce in the final report that A-STATE, A-TLABEL, A-HIST, A-DRYRUN and A-IMPORT may start.

## Tests required

- No new test. The whole `sequeless-app` suite must pass as before.
- Test files change only under step 7, and each is listed in the PR body.
- E2E: the Playwright specs under `sequeless-ui/e2e/` are not touched and not run (opt-in, never in CI [C]). Say so in the PR body.
- Gate command: `mvn spotless:apply && mvn -B -Prelease verify` (D3).

## Acceptance checks

Run in a clone at the PR head. They search tracked files only.
1. `git grep -n -A2 "<artifactId>sequeless-bom</artifactId>" -- pom.xml`. Pass: the output shows `<bom>` from step 1 and not `0.9.1`. Fail: it shows `0.9.1` or `0.6.0`. EXPECTED TO FAIL BEFORE CHANGE.
2. D5: `! git grep -n -A2 "<artifactId>sequeless-bom</artifactId>" -- pom.xml | grep -Eq "<version>(0\.6\.0|0\.9\.1)</version>"`. Pass: exit 0 (the BOM is neither 0.6.0 nor 0.9.1). Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
3. `git diff --name-only origin/main...HEAD`. Pass: `pom.xml` plus only the files listed in the PR body section. Fail: any other path.
4. `git grep -n "TEMPORARY" -- pom.xml`. Pass: exit 1, or each match is explained in the PR body. Fail: an unexplained match.
5. `mvn -B -ntp -pl sequeless-app dependency:list -DincludeGroupIds=org.sequeless`. Pass: the four artifact versions in step 6 equal the library release versions. Fail: any lower version.
6. `mvn spotless:apply && mvn -B -Prelease verify`. Pass: exit 0. Fail: any other status.
7. The D1 command from the index (section 1, with the `filter-dsl` import forms and `/prototype/`). Pass: exit 1 and no output (D1 still holds). Fail: exit 0.

## Not in this unit

- Any use of the new library features: A-STATE, A-TLABEL, A-HIST, A-DRYRUN, A-IMPORT.
- The BOM release itself and its pins: L-BOM.
- The parent POM bump, the docs that name old pins, `docs/overview/repository-landscape.md`: A-DOCS or a follow-up.
- Wiring `PostgresAutomationHistory` as a bean: A-HIST (`APP/config/AutomationHistoryConfiguration.java`).

## Rollback

Revert the PR (one commit). That returns the import to BOM 0.9.1 together with any restoring fix. Nothing is published by this unit. Revert the feature units that already use the new library classes first, or the build will not compile.

## If blocked

- L-BOM is not merged and released: wait. Do not point the import at a version that is not on GitHub Packages. The unit starts only when the tag in step 1 exists.
- The BOM resolves but one artifact is missing from GitHub Packages (a 404 on one module): report the artifact and the library unit that skipped its deploy. Do not add a repository or a local install.
- A fake or a test double fails to compile because a library method is abstract: report it to the library unit. As a stop-gap, add the one method to the double in the test file, list it in the PR body, and keep the production code unchanged.
- A test that counts scope Fields or indexes fails: change the expected count by the one state Field, and say so in the PR body. Do not hide the Field in the application.
- The gate fails on a test that also fails on `origin/main`: record it in the PR body with the CI run link, and continue.
- Docker is missing: run the gate with what the machine allows, list the integration tests under "Not run", and rely on CI.
- Two or more libraries need a temporary pin back: stop and report the failing tests to the owner. Open the PR as a draft.
