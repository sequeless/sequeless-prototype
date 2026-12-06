# L-QRY: Query library, a state Field over the state column

- Repository: `sequeless/sequeless-query` (not the prototype repository). Branch `ux/l-qry`.
- Issues: none. The index lists no `Closes` or `Refs` line for this unit. PR body first line: `Unit: L-QRY`.
- Wave: 1.
- Depends on: nothing.
- Can run in parallel with: L-ONT, L-STO, L-EXP, A-BOM1 and the UI wave 1 units. It shares no file with them.

Nothing was built, run or served while specifying this unit. Every claim comes from reading `origin/main` of the repository.
Labels: `[C]` file opened, `[R]` reported by an explorer, `[I]` inferred.

## Goal

A Browse over any root class can filter, sort and facet on the lifecycle state. The state is a Field in the scope. Its values are state IRIs, as stored in the `sq_object.state` column. The change is additive and reaches a released version on GitHub Packages, ready for L-BOM.
It serves done checks D13 (this unit reports the merged feature PR, the release PR and the released versions) and, through L-BOM, A-BOM2 and A-STATE, issue #271.

The index now fixes this design. The state Field is in the scope of every root class, because query-schema-adapter reads only the Schema half and cannot know which types have a state machine [C]. Types without a state machine have a NULL state column. The app (A-STATE) rejects `state` for those types.

This unit always edits `FieldExpressions.sqlOf` in `query-postgres-jsonb-adapter`, because the state Field needs its own SQL expression over the `state` column, not over `props`. The index row names that edit. `BrowseSql`, `PostgresFieldResolver` and `query-core` stay untouched.

## Owned files

All paths are in `sequeless-query`.

- `query-field/src/main/java/org/sequeless/query/field/api/StateField.java`: new. Public constants and one factory.
- `query-schema-adapter/src/main/java/org/sequeless/query/schema/SchemaFieldSource.java`: edit [C]. `resolve` (line 61, facets built at line 68) and `describe` (line 135).
- `query-postgres-jsonb-adapter/src/main/java/org/sequeless/query/postgres/FieldExpressions.java`: edit [C]. `sqlOf` (line 81; the first-segment line is 87).
- `query-testkit/src/main/java/org/sequeless/query/testkit/InMemoryBrowsePort.java`: edit [C]. Reads of `view.properties().get(...)` at lines 220, 337 and 356 change. Line 269 (the search score) is a fourth read and stays as it is, because the state Field is not searchable.
- `query-testkit/src/main/java/org/sequeless/query/testkit/ObjectViews.java`: edit [C]. Add an overload of `of` that takes `Optional<String> state` (the current one passes `Optional.empty()`).
- `query-testkit/src/main/java/org/sequeless/query/testkit/QueryFixtures.java`: edit [C]. Add `withStateField(FieldScope)`.
- `query-testkit/src/main/java/org/sequeless/query/testkit/BrowseContract.java`: edit [C]. New contract methods and one seed helper.
- Tests: `query-field/src/test/java/org/sequeless/query/field/api/StateFieldTest.java` (new), `query-schema-adapter/src/test/java/org/sequeless/query/schema/SchemaFieldSourceTest.java` (edit), `query-postgres-jsonb-adapter/src/test/java/org/sequeless/query/postgres/FieldExpressionsTest.java` (edit).

Do not edit `CHANGELOG.md` files, `.release-please-manifest.json` or `release-please-config.json`.

Reads only: `CONTRIBUTING.md`, `Makefile`, `CLAUDE.md`, `release-please-config.json`, `.release-please-manifest.json`, `query-postgres-jsonb-adapter/src/main/java/org/sequeless/query/postgres/BrowseSql.java`, `.../PostgresFieldResolver.java`, `.../BrowseValidation.java`, `.../PostgresIndexPreparation.java`, `query-core/src/main/java/org/sequeless/query/internal/DefaultQueryService.java`, `query-core/src/main/java/org/sequeless/query/api/FieldRegistries.java`, `query-postgres-jsonb-adapter/src/test/java/org/sequeless/query/postgres/PostgresObjectSeeder.java`. These files need no edit, because they already work from `scope.facets()` [C]: `DefaultQueryService.problemsOf` checks capabilities against `scope.facets()`, `FieldRegistries.of` builds the filter registry from it, `BrowseSql` builds its Field map and resolver from it.

## Contract

Repository rules [C]:
- Gate: `make verify`, which runs `./mvnw -B verify` (Spotless, Enforcer, ArchUnit, tests; Testcontainers integration tests need Docker). Format first with `./mvnw -q spotless:apply`. JDK 25.
- Reading from GitHub Packages needs `GITHUB_PACKAGES_TOKEN` in the environment. Never put it in a command line or a file.
- PR title: Conventional Commit, checked by the `pr-title` job. The subject must not start with an upper-case letter. Never use `feat!` or a `BREAKING CHANGE` footer.
- Merge by squash (`CONTRIBUTING.md` step 6). `CLAUDE.md` points to the shared home repository guidance and `GLOSSARY.md`.
- `release-please-config.json` has the `maven-workspace` plugin, no `bump-minor-pre-major` and no `always-bump-patch`. A `feat` gives a minor version.

New public class in `query-field` (package `org.sequeless.query.field.api`; query-field depends on kernel-identity only, so use JDK types):

```java
public final class StateField {
    public static final String IRI = "https://sequeless.dev/ns/query#state";
    public static final String KEY = IRI;              // FieldKey.encode of a one-segment path is its IRI
    public static final FieldPath PATH;                // one PathSegment(UUID.nameUUIDFromBytes(IRI UTF-8), IRI, "state", null)
    public static boolean isState(FieldPath path);     // path.equals(PATH)
    public static Field field(Set<OntologyVersionRef> versions);
}
```
- `field(versions)` returns: `path = PATH`, `type = FieldType.STRING`, `nativeDatatypeIri = null` (allowed), `cardinality = SINGLE`, `capabilities = new Capabilities(true, true, false, true)` (filterable, facetable, not searchable, sortable), label `LocalizedText("State", "en")`, a one-sentence description, `conceptScheme = Optional.empty()`, `OperatorRestriction.unrestricted()`, `InferenceSupport.ASSERTED_ONLY`, `definedInVersions = versions`, `conflict = Optional.empty()`.
- The UUID uses the same rule as `Iris.id` in query-schema-adapter (`UUID.nameUUIDFromBytes(iri.getBytes(UTF_8))`) [C], so ids agree.
- `Field` throws on an empty `definedInVersions` [C]. Callers pass the scope versions and skip the state Field when the set is empty.

`SchemaFieldSource`:
- `resolve`: after `mapper.unionFields(covered)`, append `StateField.field(view.versions())` unless a property of the covered types already has the IRI `StateField.IRI` (then skip it). In `resolve` the state Field is the last element of `facets`, so existing index positions of property Fields do not move. `expand` appends its added Fields after it, so the position holds for `resolve` only.
- `describe(request, path)`: before the property walk, if `StateField.isState(path)` return `StateField.field(view.versions())` (after the same `requireActiveVersion` check). A traversal path ending in state is not supported: leave the existing error.
- `expand` needs no change: it copies `scope.facets()` and appends.

`FieldExpressions.sqlOf` (postgres): after the traversal check and before line 87, add: if `StateField.KEY.equals(FieldKey.encode(field.path()))` return `"(state)"`. The value is the state IRI text of the `sq_object.state` column [C: store V1 migration, report 02]. `bucketTextOf` then yields `(((state))::text)` through its default branch, and `FieldExpressions.supports(STRING)` already holds, so `BrowseSql`, `PostgresFieldResolver` and the index preparation need no edit. `PostgresIndexPreparation` will now create an expression index on `((state))` for each tenant, once, as it does for every sortable or facetable Field [C lines 101 to 103].

`InMemoryBrowsePort`: add a private static helper `valueOf(ObjectView view, String iri)` that returns `view.properties().get(new PropertyRef(iri))`, or, when `iri` equals `StateField.IRI`, the view state as a text `Value` (empty `Optional` gives `null`). Use it at the three sites named above.

Semantics for callers (the app, unit A-STATE):
- Filter value, facet bucket value and sort key are state IRIs. Sorting is by IRI text with code-point order, not by machine order.
- A row of a type with no state machine has `state` NULL. It is missing for sort, absent from facet buckets and matched by `does not exist`.
- The filter operators are those of a STRING field. The app maps short names and labels to IRIs.

## Steps

1. Clone `sequeless/sequeless-query`, branch `ux/l-qry` from `origin/main`. Run `make verify` for a green baseline. Check: baseline passes.
2. Create `StateField` and `StateFieldTest`. Check: the test cases below pass.
3. Edit `SchemaFieldSource` as above. Update `SchemaFieldSourceTest`: it asserts `scope.facets()` sizes and positions (lines 75, 292, 456, 723, 757, 809, 844, 926, 990, 1007 and others [C]). Add a private test helper `propertyFields(FieldScope)` that drops the Field with key `StateField.KEY`, and use it where a size or an index is asserted. Add the new cases. Check: the whole class passes.
4. Edit `FieldExpressions.sqlOf` and add cases to `FieldExpressionsTest`. Check: the class passes.
5. Edit `InMemoryBrowsePort`, `ObjectViews`, `QueryFixtures`. Add `withStateField(scope)` to `QueryFixtures`: it returns the scope with `StateField.field(scope.ontologyVersions())` appended to the facets. Check: `InMemoryBrowsePortContractTest` compiles and passes.
6. Add the `BrowseContract` methods (names below) and a seed helper `seedTaskInState(env, createdAt, title, stateIri)` that stores an `ObjectView` built with the new `ObjectViews.of` overload. `PostgresObjectSeeder` already writes the `state` column [C], so `PostgresBrowsePortIT` inherits the cases. Check: both contract classes pass (the Postgres one needs Docker).
7. Search for other tests that count facets of a `SchemaFieldSource` scope: `git grep -n "facets()" -- '*Test*.java' '*IT.java'`. Fix each expectation with the same helper idea, in the file that fails. Check: `make verify` passes.
8. Run `./mvnw -q spotless:apply` then `make verify`. Check: exit status 0.
9. Open the feature PR. Title: `feat(query): add a state field over the state column`. Body: first line `Unit: L-QRY`, the signature of `StateField`, the `FieldExpressions.sqlOf` edit, and a "Not run" section if needed.
10. Merge by squash after all checks are green.
11. Release chain, in this order:
    1. The push to `main` runs the Release workflow. release-please opens or updates one PR titled `chore: release main`, label `autorelease: pending`. Find it with `gh pr list --repo sequeless/sequeless-query --label "autorelease: pending"`.
    2. Read its diff. Expect a minor bump for `query-field`, `query-schema-adapter`, `query-postgres-jsonb-adapter` and `query-testkit`, and patch bumps for dependents such as `query-core` and `query-spring-boot-autoconfig`.
    3. If any package moves to `1.0.0` or another major, or the label is `autorelease: snapshot`: stop, leave the PR open, report (Blocker 6).
    4. Otherwise wait for green checks and merge it. The merge tags and deploys the modules to GitHub Packages in the same run.
    5. Confirm the Release run is green and lists the deployed modules. Note every released version.
12. Edit the feature PR body: add the release PR link and all released versions (D13).
13. Hand over: L-BOM opens the `sequeless-bom` bump. The BOM lists `query-field`, `query-core`, `query-schema-adapter`, `query-postgres-jsonb-adapter`, `query-spring-boot-autoconfig` and `query-testkit`, so L-BOM must bump every one that this release moved, not only the four edited modules.

## Tests required

- `StateFieldTest` (new): `keyEqualsTheEncodedPathOfTheStateField`, `pathHasOneSegmentWithNoTargetClass`, `fieldIsFilterableFacetableAndSortableButNotSearchable`, `fieldIsAStringWithSingleCardinality`, `fieldRejectsAnEmptyVersionSet`, `isStateIsFalseForAPropertyPath`.
- `SchemaFieldSourceTest`: `everyRootScopeEndsWithTheStateField`, `aPropertyWithTheStateIriSuppressesTheStateField`, `describeOfTheStatePathReturnsTheStateField`, `expandKeepsTheStateField`. Existing size and index assertions switch to `propertyFields`.
- `FieldExpressionsTest`: `stateFieldIsTheStateColumn` (expects `(state)`), `stateFieldBucketTextCastsTheColumnToText`.
- `BrowseContract` (shared; runs in the in-memory and Postgres adapters): `stateFilterMatchesTheStateIri`, `stateFilterInMatchesSeveralIris`, `stateSortOrdersByStateIriWithMissingLast`, `stateFacetCountsEachStateAndSkipsMissing`, `stateFilterIsRejectedAsInvalidQueryWhenTheScopeLacksTheStateField` (uses the plain `QueryFixtures.taskScope`).
- Gate: `./mvnw -q spotless:apply && ./mvnw -B verify`, token in the environment. No e2e spec is touched. If Docker is missing locally, the Postgres integration tests do not run: say so under "Not run" and rely on CI.

## Acceptance checks

Run in a clone at the PR head. They search tracked files only.
1. `git grep -n "StateField" -- query-field/src/main`. Pass: exit 0 with `StateField.java`. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "StateField" -- query-schema-adapter/src/main query-postgres-jsonb-adapter/src/main query-testkit/src/main`. Pass: exit 0 with matches in `SchemaFieldSource.java`, `FieldExpressions.java` and `InMemoryBrowsePort.java`. Fail: exit 1. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "StateField" -- query-core/src/main query-spring-boot-autoconfig/src/main`. Pass: exit 1 and no output (those modules stay untouched). Fail: exit 0.
4. `./mvnw -B verify`. Pass: exit 0. Fail: any other status.
5. After the release, `git show origin/main:.release-please-manifest.json` shows `query-field` above `0.1.2`, `query-schema-adapter` above `0.4.0`, `query-postgres-jsonb-adapter` above `0.3.0` and `query-testkit` above `0.3.0`, all still `0.x`. Pass: yes. Fail: a `1.x` value or no change.
6. The feature PR body names the release PR and the released versions (D13). Pass: present. Fail: absent.

## Not in this unit

- The BOM pin: L-BOM. The prototype bump: A-BOM2.
- Mapping short state names and labels to IRIs, the `filter[state]` parameter, rejecting `state` for types with no state machine, and facet labels for states: A-STATE.
- Traversal evaluation (a filter or sort through a relationship path) and sort on a path: out of the change (decision 6).
- A change to `query-core`, `BrowseSql` or `PostgresFieldResolver`. If a test shows one is needed, see "If blocked".
- A state Field in `InMemoryFieldSource` (query-field-testfixtures). Contract tests add it through `QueryFixtures.withStateField`.

## Rollback

Revert the feature PR with a new `revert:` PR. Published versions cannot be unpublished. A bad release gets a corrective patch release. Nothing in the prototype uses the new versions until A-BOM2 merges, so a revert before L-BOM has no consumer effect. After A-BOM2, revert A-STATE first, then the bump.

## If blocked

- A test shows `DefaultQueryService`, `FieldRegistries` or `BrowseSql` rejects the state Field: read the failing message. The likely cause is a missing capability or a duplicate key. Fix it inside the files this unit owns. If a file outside the list must change, make the smallest edit and list it in the PR body.
- Adding a Field to every scope breaks more tests than step 7 can fix in this PR (for example in `query-spring-boot-autoconfig`): fix their expectations with the same filtering helper. Do not remove the state Field to make tests pass.
- `PostgresIndexPreparation` fails on the `((state))` index in an integration test: exclude `StateField.IRI` from the `indexed` map in that class and say so in the PR. The unit then ships without a state index. A-STATE still works.
- The Postgres integration tests cannot run (no Docker): rely on the CI result and record it under "Not run".
- release-please proposes a major, or the Release workflow fails: stop, leave the PR open, and report. Never edit the manifest or the config by hand.
- The release PR has no checks: close and reopen it once. If it stays blocked by the update rule alone with every required check green on a current head, `gh pr merge --admin` is allowed. Record the use in the PR body.
