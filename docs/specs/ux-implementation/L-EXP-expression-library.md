# L-EXP: Expression library, syntax validation on the Expression port

- Repository: `sequeless/sequeless-expression` (not the prototype repository). Branch `ux/l-exp`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: L-EXP`.
- Wave: 1.
- Depends on: nothing.
- Can run in parallel with: L-ONT, L-QRY, L-STO, A-BOM1 and the UI wave 1 units. It shares no file with them.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repository.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred.

## Goal

An Expression can be checked for syntax without being evaluated, and a syntax error reports where it is. The `ExpressionPort` gains a default method `validate`. The JEXL adapter implements it by parsing only. The change is additive and reaches a released version on GitHub Packages, ready for L-BOM.
It serves done check D13 and, through L-BOM, A-BOM2 and A-DRYRUN, issue #282 (decision 15: evaluating with null data cannot tell syntax errors from runtime ones).

## Owned files

All paths are in `sequeless-expression`.

- `expression-api/src/main/java/org/sequeless/expression/api/ExpressionDiagnostic.java`: new.
- `expression-api/src/main/java/org/sequeless/expression/api/ExpressionPort.java`: edit [C]. New default method after `renderTemplate` (line 82; the interface closes at line 83).
- `expression-jexl-adapter/src/main/java/org/sequeless/expression/jexl/JexlExpressionPort.java`: edit [C]. New override after `renderTemplate`. The engine is built in the constructor with `strict(true)` and `silent(false)`.
- `expression-testkit/src/main/java/org/sequeless/expression/testkit/ExpressionContract.java`: edit [C]. New contract methods next to `malformedExpressionIsRejected` (line 142).
- Tests: `expression-api/src/test/java/org/sequeless/expression/api/ExpressionDiagnosticTest.java` (new), `expression-api/src/test/java/org/sequeless/expression/api/ExpressionPortValidateDefaultTest.java` (new), `expression-jexl-adapter/src/test/java/org/sequeless/expression/jexl/JexlExpressionPortValidateTest.java` (new).

The testkit module has no test directory of its own beyond `BoundaryRulesTest` [C]; the contract runs through `JexlExpressionPortContractTest` [C], which needs no edit.

Do not edit `CHANGELOG.md` files, `.release-please-manifest.json` or `release-please-config.json`.

Reads only: `CONTRIBUTING.md`, `Makefile`, `CLAUDE.md`, `release-please-config.json`, `.release-please-manifest.json`, `.github/workflows/release.yml`, `expression-api/src/main/java/org/sequeless/expression/api/ExpressionException.java`, `.../ExpressionContext.java`, `expression-api/src/test/java/org/sequeless/expression/api/BoundaryRulesTest.java`, `expression-jexl-adapter/src/test/java/org/sequeless/expression/jexl/JexlExpressionPortContractTest.java`.

## Contract

Repository rules [C]:
- Gate: `make verify`, which runs `./mvnw -B verify` (Spotless, Enforcer, ArchUnit boundary tests, tests). Format first with `./mvnw -q spotless:apply`. The build JDK is 25. Library modules compile with `--release 21`: use no language feature newer than Java 21.
- Reading from GitHub Packages needs `GITHUB_PACKAGES_TOKEN` in the environment. Never put it in a command line or a file.
- PR title: Conventional Commit, checked by the `pr-title` job. The subject must not start with an upper-case letter. Never use `feat!` or a `BREAKING CHANGE` footer.
- Merge by squash (`CONTRIBUTING.md` step 6).
- `expression-api` may depend only on the JDK, itself and `kernel-values`, and never on Spring [C: `BoundaryRulesTest`]. `ExpressionDiagnostic` uses JDK types only.
- All four packages in `release-please-config.json` use `"versioning": "always-bump-patch"` [C]. So the release is a patch bump for each changed package and for its dependents, even for a `feat`. A major cannot be proposed unless the config changes. The next versions are expected to be `expression-api` 0.1.4, `expression-jexl-adapter` 0.1.5, `expression-testkit` 0.1.4 and `expression-spring-boot-autoconfig` 0.1.6, read the real values from the release PR.
- `.github/workflows/release.yml` calls `maven-release.yml` at the older tag `workflows-v0.1.2` [C]. At that tag the deploy runs only when release-please reports a created release [R]. A merged release PR therefore deploys. A dependency-only bump is not deployed by the "deploy missing modules" logic that exists only from `workflows-v0.1.4`.

Final signatures:

```java
// expression-api, package org.sequeless.expression.api
public record ExpressionDiagnostic(Severity severity, String message, int line, int column, int length) {
    public enum Severity { ERROR, WARNING }
    // compact constructor: severity not null; message not blank; line, column, length not negative
}

// interface ExpressionPort
default List<ExpressionDiagnostic> validate(String expression) {
    Objects.requireNonNull(expression, "expression must not be null");
    return List.of();
}
```
- Position fields: `line` and `column` are 1-based. The value `0` means the position is unknown. `length` is the length of the offending text, `0` when unknown. A client that needs JSON `null` maps `0` to `null` (A-DRYRUN). This keeps the record free of `Optional` and boxed numbers. The index names the five components and leaves the unknown value open.
- Javadoc of `validate`: it checks syntax only. It never evaluates, never reads an `ExpressionContext`, and never runs a method call. A name that does not exist is not a syntax error, and a sandbox rejection happens at evaluation time, so neither is reported. The default returns an empty list meaning "not checked by this adapter", not "parses", so every existing implementation of `ExpressionPort` keeps compiling and behaving as before. An adapter that overrides `validate` returns an empty list only for text that parses. A caller may read an empty list as "parses" only when it knows its adapter overrides `validate`; the app does, because it uses the JEXL adapter (A-DRYRUN says so).

JEXL adapter:
- `validate(expression)`: `Objects.requireNonNull`; a blank expression returns one ERROR with message `expression must not be blank` and position `0, 0, 0`; otherwise call `engine.createExpression(expression)` and return `List.of()`; catch `JexlException` and return one ERROR built from the exception.
- Position: `JexlInfo info = e.getInfo();` use `info.getLine()` and `info.getColumn()` when `info` is not null and both are at least 1; else `0`. This relies on `JexlException.getInfo()` [I, index assumption 11; the JEXL version is 3.6.2 [R]]. `length` is `0`.
- Message: `e.getMessage()` when not blank, else the exception class simple name. Do not include the expression text again.
- `createExpression` parses without evaluating. It does not apply `PERMISSIONS`, which act at evaluation time.

## Steps

1. Clone `sequeless/sequeless-expression`, branch `ux/l-exp` from `origin/main`. Run `make verify` for a baseline. Check: it passes.
2. Create `ExpressionDiagnostic` and its test. Check: the test passes and `BoundaryRulesTest` of `expression-api` passes.
3. Add the default `validate` to `ExpressionPort` with the Javadoc above. Add `ExpressionPortValidateDefaultTest` using an anonymous `ExpressionPort` stub. Check: the test passes.
4. Implement `validate` in `JexlExpressionPort` and add `JexlExpressionPortValidateTest`. Check: the test passes.
5. Add two methods to `ExpressionContract`: `validateRejectsNullExpression` and `validateAcceptsAWellFormedGuard` (the input `self.amount > 5` returns an empty list). Do not assert an ERROR for malformed input there, because the default implementation returns an empty list and the contract binds every adapter. Check: `JexlExpressionPortContractTest` passes.
6. Run `./mvnw -q spotless:apply` then `make verify`. Check: exit status 0.
7. Open the feature PR. Title: `feat(expression): add syntax validation to the expression port`. Body: first line `Unit: L-EXP`, the signatures, and "Not run" if needed.
8. Merge by squash after all checks are green.
9. Release chain, in this order:
    1. The push to `main` runs the Release workflow. release-please opens or updates the PR `chore: release main`, label `autorelease: pending`. Find it with `gh pr list --repo sequeless/sequeless-expression --label "autorelease: pending"`.
    2. Read its diff: the manifest and CHANGELOG hunks. Expect patch bumps for the four packages.
    3. If any package moves by a minor or major step, or the label is `autorelease: snapshot`: stop, leave the PR open, report (Blocker 6).
    4. Otherwise wait for green checks and merge it. The merge tags and deploys.
    5. Confirm the Release run is green and that its deploy step ran. If the run created the release but deployed nothing, see "If blocked". Note every released version.
10. Edit the feature PR body: add the release PR link and the released versions (D13).
11. Hand over: L-BOM opens the `sequeless-bom` bump. The BOM currently pins `expression-api` 0.1.2, `expression-testkit` 0.1.2, `expression-jexl-adapter` 0.1.3 and `expression-spring-boot-autoconfig` 0.1.4 [C], behind the manifest. L-BOM moves all four to the released versions. A-BOM2 bumps the prototype. A-DRYRUN then calls `ExpressionPort.validate`.

## Tests required

- `ExpressionDiagnosticTest`: `rejectsNullSeverity`, `rejectsBlankMessage`, `rejectsNegativePositions`, `keepsAllFields`.
- `ExpressionPortValidateDefaultTest`: `defaultReturnsAnEmptyList`, `defaultRejectsNullExpression`.
- `JexlExpressionPortValidateTest`: `acceptsAGuardOverSelfAndPrincipal`, `reportsAnErrorWithLineAndColumnForAnUnfinishedExpression` (`self.amount >`; one ERROR; line and column at least 1), `reportsLineTwoForAnErrorOnTheSecondLine` (a newline in the input; line at least 2), `blankExpressionIsOneErrorWithUnknownPosition`, `doesNotEvaluate` (the input `self.missing.deep > 1` parses and returns an empty list although evaluation would fail), `doesNotApplyTheSandbox` (a call that evaluation rejects still parses).
- `ExpressionContract` (shared): `validateRejectsNullExpression`, `validateAcceptsAWellFormedGuard`.
- Gate: `./mvnw -q spotless:apply && ./mvnw -B verify`, token in the environment. No e2e spec is touched.

## Acceptance checks

Run in a clone at the PR head. They search tracked files only.
1. `git grep -n "default List<ExpressionDiagnostic> validate" -- expression-api/src/main`. Pass: exit 0. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
2. `git ls-files expression-api/src/main/java/org/sequeless/expression/api/ExpressionDiagnostic.java`. Pass: the path prints. Fail: no output. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "public List<ExpressionDiagnostic> validate" -- expression-jexl-adapter/src/main`. Pass: exit 0. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
4. `git grep -n -A15 "public List<ExpressionDiagnostic> validate" -- expression-jexl-adapter/src/main/java/org/sequeless/expression/jexl/JexlExpressionPort.java | grep -c "evaluate("`. Pass: prints `0`. Fail: prints a larger number (the method calls `evaluate`).
5. `./mvnw -B verify`. Pass: exit 0. Fail: any other status.
6. After the release, `git show origin/main:.release-please-manifest.json` shows `expression-api` above `0.1.3`, `expression-jexl-adapter` above `0.1.4` and `expression-testkit` above `0.1.3`, all `0.1.x`. Pass: yes. Fail: no change or a different minor.
7. The feature PR body names the release PR and the released versions (D13). Pass: present. Fail: absent.

## Not in this unit

- The BOM pin: L-BOM. The prototype bump: A-BOM2.
- `POST /api/types/{type}/expressions/validate`, the 2000 character cap, the unknown property check, mapping `ExpressionException` to 422: A-DRYRUN.
- Positions on `ExpressionException` itself. It stays `message` and `cause` only [C].
- Validation of JXLT templates (`renderTemplate`), a Signature type, a Dialect type, and warnings (the JEXL adapter emits none).
- Any change to the sandbox `PERMISSIONS` or to `strict(true)`.

## Rollback

Revert the feature PR with a new `revert:` PR. Published versions cannot be unpublished. A bad release gets a corrective patch release (the next patch is automatic under `always-bump-patch`). The prototype does not use `validate` until A-DRYRUN merges, so a revert before A-BOM2 has no consumer effect. After A-DRYRUN, revert A-DRYRUN first.

## If blocked

- `JexlException.getInfo()` is missing in the JEXL version in use, or returns no position: report `0` for line and column, keep the message, and say so in the PR body. The index allows this (assumption 11).
- JEXL accepts an empty string without error: keep the explicit blank check, which comes first.
- `createExpression` rejects a multi-statement script such as `a; b` with a parse error: that is acceptable, because guards are single expressions. Do not switch to `createScript`.
- Spotless or ArchUnit rejects the new record: keep it free of imports outside the JDK and `java.util`.
- The release run created the release but did not deploy (the pin `workflows-v0.1.2` skipped it): stop and report to the owner. Changing the release workflow pin affects every release of this repository, so it is an owner decision and not a step of this unit. Leave the release PR merged, write the missing modules and versions in the PR body, and do not edit `.github/workflows/release.yml`.
- release-please proposes anything other than patch bumps, or the Release workflow fails: stop, leave the PR open, and report. Never edit the manifest or the config by hand.
- The release PR has no checks: close and reopen it once. If it stays blocked by the update rule alone with every required check green on a current head, `gh pr merge --admin --squash` is allowed. Record the use in the PR body.
