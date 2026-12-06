# L-BOM: BOM release that pins the four library releases

- Repository: `sequeless/sequeless-build` (parent POM, BOM, reusable workflows; not the prototype repository). Branch `ux/l-bom`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: L-BOM`.
- Wave: 2. Start as each library releases: prepare the pin list early and update it as each release lands. The PR is opened and merged after the last of the four is published.
- Depends on: L-ONT, L-QRY, L-STO and L-EXP, each merged, released and deployed. The BOM may pin only released versions, and the `bom-contracts` job resolves them from GitHub Packages.
- Can run in parallel with: A-OPS, A-LABELS, A-VOCAB, A-FILTER and the UI units. It shares no file with them.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repository.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred.

## Goal

`sequeless-bom` pins the released versions of the artifacts that L-ONT, L-QRY, L-STO and L-EXP published. A new BOM version is released and deployed to GitHub Packages, ready for A-BOM2 to import.
It serves done checks D13 (this unit reports the merged feature PR, the release PR and the released BOM version) and, through A-BOM2, D5.
This unit does not touch the prototype repository. A-BOM2 does.

## Owned files

All paths are in `sequeless-build`.

- `sequeless-bom/pom.xml`: edit [C]. Only the `<version>` lines of the managed `org.sequeless` dependencies named below. The BOM has no parent and its own version is `0.9.1` [C].
- `bom-contracts/pom.xml`: not owned by this unit and expected to stay unchanged. Earlier pin PRs edited only `sequeless-bom/pom.xml` [C: commits `c02f949`, `4ced674`, `92d54b9`]. The `sequeless-bom` import there sits between `x-release-please-start-version` and `x-release-please-end` markers, and release-please rewrites it inside the release PR [C]. Do not edit that block.

Do not edit `CHANGELOG.md` files, `.release-please-manifest.json`, `release-please-config.json` or anything under `.github/`.

Reads only: `CLAUDE.md`, `README.md`, `release-please-config.json`, `.release-please-manifest.json`, `.github/workflows/release.yml`, `.github/workflows/maven-release.yml`, `.github/workflows/ci.yml`, `bom-contracts/src/test/java/org/sequeless/build/bom/BomListsOnlyReleasesTest.java`, and the `.release-please-manifest.json` of the four library repositories.

## Contract

Repository rules [C: `CLAUDE.md`, `release-please-config.json`, workflows]:
- There is no Maven wrapper in this repository. Use `mvn` on JDK 25. CI runs two jobs through `maven-ci.yml`: `build` (`verify`) and `bom-contracts` (`-pl bom-contracts -am verify`). Reading from GitHub Packages needs `GITHUB_PACKAGES_TOKEN` in the environment. Never put it in a command line or a file. `bom-contracts` starts Testcontainers, so it needs Docker.
- No `pr-title.yml` exists here. Still use a Conventional Commit title with a lower-case subject, as the earlier BOM pin PRs did (`feat(bom): pin store and query releases at their released versions (#91)`).
- Merge PRs with a rebase: `gh pr merge <n> --rebase` after checks pass [C: `CLAUDE.md`].
- `release-please-config.json` has `"bump-minor-pre-major": true` for the whole repository [C]. A `feat(bom)` title therefore gives a minor BOM version (expected `0.10.0`). A `fix(bom)` title gives a patch version. Use `feat`. Never use `feat!` or a `BREAKING CHANGE` footer.
- The BOM lists released versions only. `BomListsOnlyReleasesTest` fails on any SNAPSHOT [C].
- One combined release PR titled `chore: release main`, label `autorelease: pending`, covers the parent, the BOM and the workflows [C: `CLAUDE.md`]. A PR with label `autorelease: snapshot` merges without tagging or deploying and must not be merged as a release.
- Renovate runs only before 6am on Mondays and its BOM pin PRs have `automerge` off [R]. This unit opens the pin PR by hand. If a Renovate PR for the same lines is open, do not merge it: close it with a comment that this unit replaced it.

Which versions to pin:
- Pin every `org.sequeless` artifact in `sequeless-bom/pom.xml` that belongs to the four repositories and whose version in the repository's manifest on `main` is higher than the BOM pin. The artifacts are:
  - `sequeless-ontology`: `ontology-core`, `ontology-jena-adapter`, `schema-contract`, `behaviour-contract`, `automation-contract`, `ontology-testfixtures`, `ontology-postgres-adapter`.
  - `sequeless-query`: `query-field`, `query-field-testfixtures`, `query-core`, `query-schema-adapter`, `query-testkit`, `query-postgres-jsonb-adapter`, `query-spring-boot-autoconfig`.
  - `sequeless-store`: `store-core`, `store-testkit`, `store-postgres-jsonb-adapter`.
  - `sequeless-expression`: `expression-api`, `expression-testkit`, `expression-jexl-adapter`, `expression-spring-boot-autoconfig`.
- Read the manifests with the `gh` tool, which needs no secret in a command line:
  `for r in sequeless-ontology sequeless-query sequeless-store sequeless-expression; do printf '%s ' "$r"; gh api "repos/sequeless/$r/contents/.release-please-manifest.json?ref=main" --jq .content | base64 -d; echo; done`
- At the time of writing the BOM is already behind the manifests for `ontology-jena-adapter` (BOM 0.4.1, manifest 0.5.0), `ontology-postgres-adapter` (0.2.0 and 0.2.1), and all four expression artifacts (0.1.2, 0.1.2, 0.1.3, 0.1.4 against 0.1.3, 0.1.3, 0.1.4, 0.1.5) [C]. They are in the list above and need no special step. The new library releases move the rest.
- Do not change artifacts of other repositories (`kernel-*`, `filter-*`, `automation-*`, `knowledge-*`), and do not change `sequeless-build-parent`.
- Pin a version only when it is published. The `bom-contracts` job fails on an unresolved artifact. If a manifest version is not on GitHub Packages (for example a module the release run did not deploy), keep the old pin for that artifact and list it in the PR body.

`The index agrees: the four libraries own 21 BOM entries, and a release moves a module together with its dependents (release-please cascades patch bumps). L-BOM bumps every entry of the four repositories whose manifest version is higher than the pin.`

## Steps

1. Wait until the four library units report merged feature PRs, merged release PRs and green Release runs (their PR bodies hold the released versions). Check: the four manifests show the new versions.
2. Clone `sequeless/sequeless-build`, branch `ux/l-bom` from `origin/main`. Check: `git show origin/main:sequeless-bom/pom.xml` shows `<version>0.9.1</version>` for the BOM itself.
3. Read the four manifests (command above). For each artifact in the list, edit only its `<version>` line in `sequeless-bom/pom.xml` to the manifest value. Check: `git diff --stat` lists one file, `sequeless-bom/pom.xml`.
4. Run `mvn -B -ntp verify` and then `mvn -B -ntp -pl bom-contracts -am verify`. Check: both exit 0. A failure in a contract test names the artifact: stop and see "If blocked".
5. Open the feature PR. Title: `feat(bom): pin the ontology, query, store and expression releases`. Body: first line `Unit: L-BOM`, then a table of old and new pins, then "Not run" if needed.
6. Wait for checks `build` and `bom-contracts` (and CodeQL). Merge with `gh pr merge <n> --rebase`. Check: the PR is merged.
7. Release chain, in this order:
    1. The push to `main` runs the Release workflow. release-please opens or updates the `chore: release main` PR, label `autorelease: pending`. Find it with `gh pr list --repo sequeless/sequeless-build --label "autorelease: pending"`.
    2. Read its diff: the BOM version in `sequeless-bom/pom.xml`, the marker in `bom-contracts/pom.xml`, the manifest and the CHANGELOG. Expect the BOM at `0.10.0` and the `bom-contracts` import at the same version.
    3. If the BOM version is `1.0.0` or higher, or the label is `autorelease: snapshot`: stop, leave the PR open, report (Blocker 6).
    4. Otherwise wait for green checks and merge with `gh pr merge <n> --rebase`. The merge creates the tag `sequeless-bom-vX.Y.Z` and deploys the BOM to GitHub Packages in the same run.
    5. Confirm the Release run is green. Run `gh api repos/sequeless/sequeless-build/tags --jq '.[].name' | grep '^sequeless-bom-v' | head -3` and note the new tag.
8. Edit the feature PR body: add the release PR link and the released BOM version (D13).
9. Hand over: A-BOM2 reads the released BOM version from this PR body and from the tag, and bumps the prototype. State the version in the final report of the unit.

## Tests required

- No new test file. The existing tests are the gate: `BomListsOnlyReleasesTest` (no SNAPSHOT) and the contract classes in `bom-contracts/src/test/java/org/sequeless/build/bom/` (`OntologyBomContractTest`, `QueryBomContractTest`, `StoreBomContractTest`, `ExpressionBomContractTest`, `PostgresObjectStoreContractTest` and others). They now run the new testkit contracts of L-ONT, L-QRY and L-EXP against the new pins.
- Gate: `mvn -B -ntp verify` and `mvn -B -ntp -pl bom-contracts -am verify`, token in the environment, Docker available. No e2e spec is touched. If Docker is missing, say so under "Not run" and rely on CI.

## Acceptance checks

Run in a clone at the PR head. They search tracked files only.
1. `git diff --name-only origin/main...HEAD`. Pass: exactly `sequeless-bom/pom.xml`. Fail: any other path.
2. `git grep -n "SNAPSHOT" -- sequeless-bom/pom.xml`. Pass: exit 1 and no output. Fail: exit 0.
3. For each pinned artifact, `git grep -n -A1 "<artifactId>expression-api</artifactId>" -- sequeless-bom/pom.xml` (repeat with each name). Pass: the `<version>` line equals the manifest value read in step 3. Fail: it differs. EXPECTED TO FAIL BEFORE CHANGE for every artifact the releases moved.
4. `mvn -B -ntp -pl bom-contracts -am verify`. Pass: exit 0. Fail: any other status.
5. After the release, `git show origin/main:.release-please-manifest.json` shows `sequeless-bom` above `0.9.1`, still `0.x`. Pass: yes. Fail: a `1.x` value or no change.
6. The feature PR body names the release PR and the released BOM version (D13). Pass: present. Fail: absent.

## Not in this unit

- Any change in the prototype repository, including the root `pom.xml`: A-BOM2.
- A change to `sequeless-build-parent` (0.1.3 is out; the prototype stays on 0.1.2) and to artifacts of other repositories.
- Edits to the `x-release-please` marker in `bom-contracts/pom.xml`, to `.github/` workflows, or to the stale prose comments inside `sequeless-bom/pom.xml`.
- Pinning an artifact that is not yet published.

## Rollback

Revert the feature PR with a new `revert:` PR (it needs its own release to republish the old pins). A published BOM version cannot be unpublished. The prototype keeps importing its pinned BOM until A-BOM2 merges, so a revert before A-BOM2 has no consumer effect. After A-BOM2, point the prototype back to the previous BOM version first.

## If blocked

- A library unit is not released yet (for example a major proposal waits for the owner): do not pin a partial set silently. Default: wait, and report which library blocks. If the owner stops one library, pin the three released ones in this PR, say so in the body, and open a second pin PR when the fourth is released. A-BOM2 then runs after the last one.
- A `bom-contracts` test fails on a new pin: read the failing contract name. If it is a new contract clause from L-ONT, L-QRY or L-EXP failing against its own adapter, the library release is wrong: report it and do not weaken the test. If it is a resolution error, the version is not on GitHub Packages: keep the old pin for that artifact and list it in the body.
- A Renovate PR already pins some of the same lines: finish this PR first, then close the Renovate PR with a comment. Do not merge Renovate's PR.
- release-please proposes `1.0.0` or the Release workflow fails: stop, leave the PR open, and report. Never edit the manifest or the config by hand.
- The release PR shows no checks: close and reopen it once. If it stays blocked by the update rule alone with every required check green on a current head, `gh pr merge --admin --rebase` is allowed. Record the use in the PR body.
- The manifest drifts ahead of the published versions (a known failure mode in `CLAUDE.md`): do not fix it here. Report it. The fix is a manifest change PR, which is an owner decision when it touches release state.
