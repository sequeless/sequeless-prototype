# L-ONT: Ontology library, issue positions, transition label and validate-only import

- Repository: `sequeless/sequeless-ontology` (not the prototype repository). Branch `ux/l-ont`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: L-ONT`.
- Wave: 1.
- Depends on: nothing.
- Can run in parallel with: L-QRY, L-STO, L-EXP, A-BOM1 and the UI wave 1 units. It shares no file with them.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repository.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred.

## Goal

Three additive library changes reach a released version on GitHub Packages, ready for the BOM bump of unit L-BOM:

1. An `OntologyIssue` can carry a code, a line and a column. Malformed Turtle fills them (issue #278 on the app side).
2. A `Transition` can carry an optional label read from `sq:label` (issue #286 on the app side).
3. `OntologyAdministration` gains a validate-only method that builds and checks a document without adopting it (the dry run of #10, decision 5).

Serves done checks D13 (this unit reports the merged feature PR, the release PR and the released versions) and, through L-BOM and A-BOM2, D5 and D6.
No release of this unit may be a major version (decision 26, Blocker 6).

## Owned files

All paths are in `sequeless-ontology`. All are `edit` unless marked `new`.

- `ontology-core/src/main/java/org/sequeless/ontology/api/OntologyIssue.java` [C]: record declared at line 19, compact constructor at line 21.
- `ontology-core/src/main/java/org/sequeless/ontology/api/OntologyAdministration.java` [C]: new default method after `importDocument` (line 101), and the amended clause in the interface Javadoc (lines 48 to 53).
- `ontology-core/src/main/java/org/sequeless/ontology/api/ImportReport.java` [C]: Javadoc only, lines 8 to 11 (`accepted` is false only for `validate`).
- `behaviour-contract/src/main/java/org/sequeless/ontology/behaviour/api/Transition.java` [C]: record at line 36, last component at line 42, last null check at line 56.
- `ontology-jena-adapter/src/main/java/org/sequeless/ontology/jena/JenaOntologyPort.java` [C]: `buildState` (lines 443 to 460), `failureState` (line 573), new `validate` method next to `importDocument` (line 371).
- `ontology-jena-adapter/src/main/java/org/sequeless/ontology/jena/internal/SnapshotMapper.java` [C]: lines 1294 to 1302 (guard, guard message, `new Transition(...)`).
- `ontology-testfixtures/src/main/java/org/sequeless/ontology/testfixtures/InMemoryOntologyPort.java` [C]: override `validate` (next to `importDocument`, line 86).
- `ontology-testfixtures/src/main/java/org/sequeless/ontology/testfixtures/OntologyContract.java` [C]: new contract methods for `validate`.
- Tests: `ontology-core/src/test/java/org/sequeless/ontology/api/OntologyIssueTest.java`, `behaviour-contract/src/test/java/org/sequeless/ontology/behaviour/api/BehaviourTest.java`, `ontology-jena-adapter/src/test/java/org/sequeless/ontology/jena/JenaOntologyPortTest.java`, `ontology-jena-adapter/src/test/java/org/sequeless/ontology/jena/internal/SnapshotMapperTest.java`. All edit.

Do not edit `CHANGELOG.md` files, `.release-please-manifest.json` or `release-please-config.json`. release-please owns them.

Reads only: `CONTRIBUTING.md`, `Makefile`, `release-please-config.json`, `.release-please-manifest.json`, `ontology-jena-adapter/src/main/java/org/sequeless/ontology/jena/internal/OntModelBuilder.java`, `ontology-jena-adapter/src/test/java/org/sequeless/ontology/jena/JenaOntologyPortContractTest.java`, `ontology-testfixtures/src/main/java/org/sequeless/ontology/testfixtures/Fixtures.java`.

## Contract

Repository rules [C]:
- Gate: `make verify`, which runs `./mvnw -B verify` (Spotless, Enforcer, ArchUnit, tests). Format first with `./mvnw -q spotless:apply`. JDK 25. CI runs the same through the reusable `maven-ci.yml` at `workflows-v0.1.4`.
- Reading from GitHub Packages needs `GITHUB_PACKAGES_TOKEN` in the environment. Never put it in a command line or a file.
- PR title: Conventional Commit, checked by the `pr-title` job with commitlint. Allowed types: `feat fix docs style refactor perf test build ci chore revert`. The subject must not start with an upper-case letter. Keep the header under 100 characters.
- There is no `CLAUDE.md` in this repository. `release-please-config.json` has no `bump-minor-pre-major` and no `always-bump-patch`. A `feat` gives a minor version. A `feat!` or a `BREAKING CHANGE` footer would give a major, so never use them.

Final signatures (the index names these only in outline):

```java
// ontology-core, package org.sequeless.ontology.api
public record OntologyIssue(
        Severity severity,
        Optional<String> subjectIri,
        String message,
        Optional<String> code,
        OptionalInt line,
        OptionalInt column) {
    public static final String CODE_SYNTAX_ERROR = "SYNTAX_ERROR";
    public OntologyIssue(Severity severity, Optional<String> subjectIri, String message) { /* the old 3-argument form */ }
}
```
- The compact constructor keeps its three existing checks and adds `Objects.requireNonNull` for `code`, `line` and `column`. A present `line` or `column` below 1 throws `IllegalArgumentException`.
- The 3-argument constructor delegates with `Optional.empty()`, `OptionalInt.empty()`, `OptionalInt.empty()`. Callers in the store, automation and app repositories use it [C: `git grep "new OntologyIssue("`].
- `OntologyReport.describe()` stays as it is.

```java
// behaviour-contract, package org.sequeless.ontology.behaviour.api
public record Transition(String name, String fromStateIri, String toStateIri, TriggerSpec trigger,
        Optional<String> guard, Optional<String> guardMessage, Optional<String> label) {
    public Transition(String name, String fromStateIri, String toStateIri, TriggerSpec trigger,
            Optional<String> guard, Optional<String> guardMessage) { /* label = Optional.empty() */ }
}
```
- The compact constructor adds `Objects.requireNonNull(label, ...)`. A present label must not be blank. `SqAnnotations.string` returns a present Optional for any literal, even an empty one [C: `SqAnnotations.java` lines 79 to 82]. So `SnapshotMapper` must filter blank values itself and pass `Optional.empty()` for them. Otherwise the constructor throws and `SnapshotMapper` turns that into an ERROR issue and drops the transition (lines 1304 to 1308). An Ontology with `sq:label ""` on a transition loads today, because main never reads that label, and it must still load.
- The 6-argument constructor must stay. The store and automation tests build transitions with it [C].

```java
// ontology-core, interface OntologyAdministration
default ImportReport validate(Scope scope, OntologyDocument document) {
    Objects.requireNonNull(scope, "scope must not be null");
    Objects.requireNonNull(document, "document must not be null");
    throw new UnsupportedOperationException("this OntologyAdministration does not support validate");
}
```
- Contract of an implementation: build and check `document` exactly as `importDocument` does, then stop. It never changes the halves, the version or the document store.
- A consistent document returns `new ImportReport(true, report, typeCount)`. An inconsistent one returns `new ImportReport(false, report, 0)` and does not throw `OntologyException`. This differs from `importDocument`, on purpose: the REST layer shows the issues without an error path.
- The Javadoc of `OntologyAdministration` and the clause in `OntologyContract` (line 54) say an inconsistent ontology is "always thrown, never returned". Amend both in this unit: the clause covers `reload` and `importDocument` only. `validate` returns a report with `accepted = false` instead. Amend the `ImportReport` Javadoc (lines 8 to 11) the same way: `accepted` is false only for `validate`.
- No `ImportMode` argument and no new enum value: `ImportMode` stays `REPLACE` only.

Behaviour of the Jena adapter:
- `buildState` catches `org.apache.jena.riot.RiotParseException` before the general `RuntimeException`. The message stays `"Failed to parse the ontology: " + describe(e)` so old readers see the same text [C line 450].
- The single ERROR issue gets code `SYNTAX_ERROR`, and `line` and `column` from `getLine()` and `getCol()` when they are at least 1. RIOT reports a negative number when the position is unknown [R, checked with javap per index assumption 12]. Cast `long` to `int` with a cap at `Integer.MAX_VALUE`.
- Other failures (mapping failure at line 455, plugin issues) keep `code` empty.
- `validate` in `JenaOntologyPort` calls `buildState(streamOf(document))` and never `adopt`. It does not need the `synchronized` lock, because it does not touch `current`.
- `SnapshotMapper` reads the label as `SqAnnotations.string(node, SqVocabulary.LABEL)` then `SqAnnotations.string(node, RDFS.label)`, and drops any blank result with `.filter(label -> !label.isBlank())` on each Optional before the `or`. It does not fall back to the local name: an unlabelled transition has an empty label, and unit A-TLABEL humanises the name.

## Steps

1. Clone `sequeless/sequeless-ontology`, branch `ux/l-ont` from `origin/main`. Run `make verify` once to confirm a green baseline. Check: the baseline passes before any edit.
2. Edit `OntologyIssue` as in the contract. Check: `OntologyIssueTest` cases below pass.
3. Edit `Transition` as in the contract. In `SnapshotMapper`, read the label before line 1302 with the blank filter named under "Behaviour of the Jena adapter", and call the 7-argument constructor. Check: `SnapshotMapperTest` label cases pass and the existing mapper tests still pass.
4. Edit `OntologyAdministration`: add the default `validate` with Javadoc that states the contract above. Also amend the "Inconsistency is always thrown" clause in the interface Javadoc as named in the contract, and add one sentence to the list: `validate` never adopts.
5. In `JenaOntologyPort`, add the `RiotParseException` branch and a `failureState` overload that takes code, line and column. Add the `validate` override. Check: `JenaOntologyPortTest` cases below pass.
6. In `InMemoryOntologyPort`, override `validate`: null checks, then an inconsistent result when `document.content()` equals `Fixtures.inconsistentOntology().content()`, else `ImportReport(true, new OntologyReport(true, List.of()), TYPES.size())`. Change no state.
7. In `OntologyContract`, amend the "always thrown, never returned" clause text (line 54) and add the four `validate` methods named in "Tests required". `JenaOntologyPortContractTest` and `InMemoryOntologyPortContractTest` inherit them. Check: both contract classes pass.
8. Run `./mvnw -q spotless:apply` then `make verify`. Check: exit status 0.
9. Open the feature PR. Title: `feat(ontology): add issue positions, transition label and validate-only import`. Body: first line `Unit: L-ONT`, then what changed, the signatures above, and a "Not run" section if anything could not run.
10. Wait for all checks. Merge by squash (check `gh repo view sequeless/sequeless-ontology --json squashMergeAllowed,rebaseMergeAllowed` and use the allowed method). Check: the PR shows as merged.
11. Release chain, in this order:
    1. The push to `main` runs the Release workflow. release-please opens or updates one combined PR titled `chore: release main`, label `autorelease: pending`. Find it with `gh pr list --repo sequeless/sequeless-ontology --label "autorelease: pending"`.
    2. Read its diff: `.release-please-manifest.json` and the CHANGELOG hunks. Expect a minor bump for `ontology-core`, `ontology-jena-adapter`, `behaviour-contract` and `ontology-testfixtures`, and patch bumps for modules that only depend on them.
    3. If any package moves to `1.0.0` or any major number, or the label is `autorelease: snapshot`: stop, leave the PR open, report to the owner (Blocker 6).
    4. Otherwise wait for green checks and merge it. Merging creates the tags and deploys the modules to GitHub Packages in the same run.
    5. Open the Release workflow run and confirm it is green and that its deploy step lists the four modules. List the new tags with `git tag --list '*-v*' --sort=-creatordate`.
12. Edit the feature PR body: add the release PR link and the released versions of the four modules (D13). Check: the body names the three items.
13. Hand over. L-BOM (not this unit) opens the `sequeless-bom` bump in `sequeless-build`, and A-BOM2 bumps the prototype. State the released versions in the final report of the unit.

## Tests required

Existing files that change:
- `OntologyIssueTest`: add cases `threeArgumentConstructorLeavesCodeLineAndColumnEmpty`, `positionMustBePositiveWhenPresent`, `codeAndPositionAreKept`.
- `BehaviourTest` (it holds the behaviour record tests; add a nested group or methods): `sixArgumentTransitionConstructorLeavesLabelEmpty`, `transitionLabelIsKept`, `transitionLabelMustNotBeBlank`, `transitionLabelMustNotBeNull`.
- `SnapshotMapperTest`: add a Turtle text block modelled on the one at the `firstTransitionWinsWhenTwoShareATransitionRef` case. Cases (the blank case uses `sq:label ""` and `sq:label "  "` and expects the transition kept with an empty label and no issue): `transitionLabelComesFromSqLabel`, `transitionLabelFallsBackToRdfsLabel`, `transitionWithoutLabelHasAnEmptyLabel`, `blankSqLabelIsTreatedAsAbsent`.
- `JenaOntologyPortTest`: `malformedTurtleImportReportsSyntaxErrorWithLineAndColumn` (expects `OntologyException`; one ERROR issue; code `SYNTAX_ERROR`; line and column at least 1; message starts with `Failed to parse the ontology: `), `validateOfMalformedTurtleIsNotAcceptedAndKeepsPositions`, `validateOfAConsistentDocumentDoesNotChangeTheVersion`, `validateDoesNotWriteToTheDocumentStore` (use the store-backed port of `JenaOntologyPortStorePersistenceTest` as a model).
- `OntologyContract` (shared, main code of `ontology-testfixtures`): `validateRejectsNullScope`, `validateRejectsNullDocument`, `validateOfAConsistentDocumentIsAcceptedAndChangesNothing`, `validateOfAnInconsistentDocumentIsNotAcceptedAndDoesNotThrow`.

Gate: `./mvnw -q spotless:apply && ./mvnw -B verify`, token in the environment. No e2e specs are touched. Integration tests that need Docker run in CI; if Docker is missing locally, say so under "Not run".

## Acceptance checks

Run in a clone of the repository at the PR head. They search tracked files only.
1. `git grep -n "CODE_SYNTAX_ERROR" -- ontology-core ontology-jena-adapter`. Pass: exit 0 with matches in `OntologyIssue.java` and `JenaOntologyPort.java`. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "default ImportReport validate" -- ontology-core`. Pass: exit 0. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "Optional<String> label" -- behaviour-contract/src/main`. Pass: exit 0. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
4. `git grep -n "this(severity, subjectIri, message, Optional.empty()" -- ontology-core/src/main/java/org/sequeless/ontology/api/OntologyIssue.java`. Pass: exit 0 (the 3-argument constructor delegates and is kept). Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
5. `./mvnw -B verify`. Pass: exit 0. Fail: any other status.
6. After the release: the manifest on `origin/main` shows `ontology-core`, `ontology-jena-adapter` and `behaviour-contract` above `0.3.0`, `0.5.0` and `0.3.0`, with the same major number 0. `git show origin/main:.release-please-manifest.json`. Pass: all three are `0.x.y` and larger than before. Fail: any `1.x` or unchanged value.
7. The feature PR body names the release PR and the released versions (D13). Pass: present. Fail: absent.

## Not in this unit

- The BOM pin of the new versions: L-BOM. The bump in the prototype: A-BOM2.
- REST mapping of `code`, `line`, `column` and the `?mode=dryRun` parameter: A-IMPORT. In the prototype, `APP/config/IndexPreparingOntologyAdministration.java` implements the library interface as a decorator and overrides only `reload`, `export` and `importDocument` [C]. The default `validate` would throw `UnsupportedOperationException` through it. A-IMPORT must add an override that delegates without preparing indexes. The index lists that file under A-IMPORT. The app's own `org.sequeless.app.admin.OntologyAdministration` is a different type and needs no change here.
- The humanised fallback of a missing transition label: A-TLABEL.
- Actions on a transition, version listing, migrations and activating an old version (decision 5), and `expectedVersion` on `OntologyDocumentStore.activate` (decision 21).
- A change to the comment of `sq:label` in `ontology-jena-adapter/src/main/resources/ontology/sq-schema.ttl`. The comment names classes and properties only. Leave it.

## Rollback

Revert the feature PR with a new `revert:` PR. A published GitHub Packages version cannot be unpublished. If a release is bad, ship a corrective patch release and leave the BOM unchanged: nothing in the prototype uses the new versions until A-BOM2 merges. Before L-BOM merges, a revert has no consumer impact.

## If blocked

- Baseline `make verify` fails before any edit: confirm `GITHUB_PACKAGES_TOKEN` is exported in the same shell. If the failure is unrelated to this unit, record it in the PR body and continue only when the failing test is in a module you do not touch.
- `RiotParseException` is not the exception thrown (a test shows another class): catch its superclass `org.apache.jena.riot.RiotException`, read the position from the message with a pattern `line: (\d+), col: (\d+)`, and keep the same tests.
- Jena gives position 0 or negative: leave `line` and `column` empty, keep code `SYNTAX_ERROR`, and say so in the PR. A-IMPORT then returns `null` for both.
- Release PR has no checks (a PR opened with the default token may not trigger them): close and reopen it once. If still empty, merge with `--admin` only when the sole block is the update rule and the head is current, then record the use in the PR body.
- release-please proposes a major: stop. Do not edit the config. Leave the PR open and report.
- No release PR appears within 15 minutes of the merge: open the Release workflow run, read the log, and report the cause. Do not hand-edit the manifest.
