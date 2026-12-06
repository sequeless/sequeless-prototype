# A-STATE: state as a filter, sort and facet

- Repository: sequeless-prototype (module `sequeless-app`)
- Issues: `Closes #271`
- Wave: 4
- Depends on: A-FILTER (owns `DefaultObjectQueryService` part 2 and `QueryFieldRegistry` part 1), A-LABELS (the facet bucket carries `label`), A-BOM2 (the app must run the BOM that contains the released L-QRY artifacts)
- Library dependency: L-QRY (sequeless-query), whose final names are not released at the time of writing. See "Needs from L-QRY".
- Can run in parallel with: A-RELATED, A-SUGGEST, A-IMPORT. A-HIST and A-JSONLD start after it

Path shorthands as in the index. Line numbers refer to main before A-OPS and A-FILTER merged: find methods by name. Nothing was built, run or served while specifying.

## Goal

For a type with a state machine, a client filters, sorts and facets by `state` with state short names, and the facet buckets carry the state label. The row `state` stays the short name. The stored column holds the state IRI [C: `DefaultBusinessObjectService.java:149` in store-core, `m.initialState().iri()`], which is why a filter with the text `Draft` cannot work today. Serves D3 and D6 (issue #271).

## Needs from L-QRY (index 5.4; read the released artifact)

The index names these items; the released names may differ. Before step 1, read the sources of the released `query-field`, `query-schema-adapter` and `query-core` jars at the versions the BOM pins after A-BOM2, together with the L-QRY feature PR text in sequeless-query:

1. A public constant for the state field key (index: `StateField.KEY`). Called `STATE_KEY` below.
2. For every root class, `FieldScope.facets()` contains one `Field` with a path of depth 1 whose single segment IRI is `STATE_KEY`, with capabilities filterable, sortable and facetable all true (index 5.3.2: the library offers the Field for every root). The app refuses `state` for a type without a state machine, in step 3, before the Field is reached.
3. Values are state IRIs as text: a filter compares the text, a facet bucket's `value` is the IRI.
4. The postgres adapter serves it over the `state` column, with contract tests in the testkit.

If item 2 differs (another path shape), adapt `DirectFieldPaths.of` only as far as needed and report it in the PR. If item 1 has another name, use it everywhere below.

## Owned files

| File | Action | Note |
|---|---|---|
| `APP/query/StateNames.java` | new | public final class, no `store.core` types |
| `APP/query/DefaultObjectQueryService.java` | edit (part 3 of 3, after A-OPS and A-FILTER) | `buildCriteria`, `buildSorts`, `buildFacets`, the result of `browse`, the DSL leaf conversion |
| `APP/query/filter/QueryFieldRegistry.java` | edit (part 2 of 2, after A-FILTER) | a `State` entry |
| tests | new | see below |

Reads only: `APP/query/DirectFieldPaths.java` (resolves a depth-1 path by segment IRI [C]), `APP/query/ReleasedBrowsePortAdapter.java`, `APP/rest/FacetResponseMapper.java` (keys facets by `shortName(iri)`; the key `state` has no `#` or `/`, so it stays `state` [C]), `APP/rest/ObjectPropertyMapper.java` (row state is `shortName` of the IRI, line 66 [C]), `reference.ttl` (the `Project` lifecycle with states Draft, Active, OnHold, Closed).

## Contract

For a type whose state machine exists in the Behaviour (`behaviour.stateMachine(typeIri)` of the browsed type itself):

- `filter[state][eq|ne|in|isnull|notnull]=<state>` and the same inside `?filter=` as `state is 'Draft'`, `state is in ['Draft','Active']`, `state is not 'Closed'`, `state does not exist`.
- `sort=state` and `sort=-state`. The order is the order of the stored IRI text, not the display order of the states `[I: the library offers no display-order sort]`.
- `facets=state`, bucket `{"value":"OnHold","label":"On Hold","count":4}`. No `id`. `value` is the state short name; `label` is the state label. Library order (count descending) is kept. The map key is `state`.
- A state token matches, in this order: the short name exactly; the label ignoring case; the full IRI. In `filter[state][op]` parameters: an unknown token is 400 `invalid-query`, one violation with property `state` and the message `Unknown state 'X'`; an operator other than the five is 400 `invalid-query` with `Operator 'gt' is not applicable to property 'state'`. In `?filter=` text the same two problems are 400 `invalid-filter` with the same messages and no position numbers (ruling 12).
- A real property of the type named `state` wins over the state field. A type without a state machine, or an abstract type whose own machine is absent, keeps today's answer: `Unknown property 'state'` `[I: subtypes with their own machines are not merged]`.
- The row `state` member is unchanged (short name, or null).
- No new endpoint, no new member, and `state` is not added to the type descriptor properties (the UI adds its own pseudo property, U-RES-2), no change for types without a state machine (rule R1).
- The filter language gets one more field `state` (type string, permitted operators `is`, `is not`, `is in`, `exists`, `does not exist`). Completion offers the state short names at a value position through the entry's `fixedValues()`. A dotted path `rel.state` is not offered.

`StateNames` API:

```java
public static final String FIELD_NAME = "state";
public static boolean isStateField(String name)
public static Optional<StateMachineDefinition> machineOf(Behaviour behaviour, String typeIri)
public static Optional<String> iriOf(StateMachineDefinition machine, String token)   // short name, then label (ignore case), then IRI
public static String nameOf(String stateIri)                                        // same rule as ObjectPropertyMapper.shortName
public static List<String> names(StateMachineDefinition machine)                    // short names in displayOrder
public static List<org.sequeless.spi.query.FacetBucket> toBuckets(StateMachineDefinition machine, List<org.sequeless.spi.query.FacetBucket> iriBuckets)
```

`toBuckets` keeps each bucket whose value is a known state IRI as `new FacetBucket(nameOf(iri), count, null, label)`; an unknown IRI keeps `value = nameOf(iri)` and `label = null`.

## Steps

1. Read the released L-QRY artifacts (above) and note the final names in the PR body. Check: you can name the constant and the Field shape.
2. Create `StateNames`. Check: `StateNamesTest`.
3. `DefaultObjectQueryService`: where `browse` builds criteria, sorts and facets (the three private methods that call `resolveQueryableProperty`), handle the name `state` first: if `StateNames.isStateField(name)`, the property index has no entry `state`, and `StateNames.machineOf(behaviour, resolved.iri())` is present, build:
   - criterion: `new Criterion(STATE_KEY, operator, value)` where the value is `Value.text(iri)` for `eq` and `ne`, and `Value.list(...)` of such values for `in`; `isnull` and `notnull` carry no value. `CriterionMapper` already sends text as a JSON string.
   - sort: `new Sort(STATE_KEY, direction)`; facet: add `STATE_KEY` to the facet IRIs.
   Otherwise fall through to `resolveQueryableProperty` unchanged. Check: `DefaultObjectQueryServiceStateTest`.
4. After `browsePort.browse(...)` (in `browse`), if `result.facets()` holds the key `STATE_KEY`, replace that entry by the key `state` with `StateNames.toBuckets(machine, buckets)`, and pass the new map to the returned `QueryResult`. Other facet keys stay. Check: the same test.
5. `QueryFieldRegistry`: add a permitted `Entry` record `State(StateMachineDefinition machine)` with name `state`, string shape, the five permitted operators, and `fixedValues()` returning `StateNames.names(machine)`. Add it to the registry when the browsed type has a machine and no property is named `state`. In `DefaultObjectQueryService`, add the `State` branch to `toTree`, the A-FILTER method that converts a filter-language leaf into a criterion (its `switch` is over the sealed `Entry`, so the compiler points at it): the JSON value tokens go through `StateNames.iriOf`, and the criterion property is `STATE_KEY`. Check: `QueryFieldRegistryStateTest`, end-to-end test.
6. `mvn spotless:apply` and the gate. Check: D3.

## Tests required

Existing tests that change: `QueryFieldRegistryTest` (A-FILTER's) keeps passing because the state entry appears only for types with a machine; add no case there. `DefaultObjectQueryServiceTest` is not edited (the new cases live in a new class). `WireCompatibilityTest` is not affected.

New tests:

- `APPT/query/StateNamesTest`: `shortNameMatchesFirst`, `labelMatchesIgnoringCase`, `fullIriMatches`, `unknownTokenIsEmpty`, `namesAreInDisplayOrder`, `bucketsGetNameLabelAndKeepCount`, `unknownIriBucketKeepsNameWithoutLabel`, `nameOfUsesTheSameRuleAsObjectPropertyMapper`.
- `APPT/query/DefaultObjectQueryServiceStateTest` (fakes as in `DefaultObjectQueryServiceTest`, with a `Behaviour` that has a machine for the browsed type): `stateEqBecomesAnIriCriterionOnTheStateKey`, `stateInBecomesAListCriterion`, `stateIsNullCarriesNoValue`, `stateLabelWithSpaceMatches`, `unknownStateIsInvalidQueryOnPropertyState`, `operatorGtOnStateIsInvalidQuery`, `stateSortUsesTheStateKey`, `stateFacetIsRequestedAndRekeyedToState`, `typeWithoutMachineStillRejectsState`, `propertyNamedStateWinsOverTheStateField`.
- `APPT/query/filter/QueryFieldRegistryStateTest`: `registryHasStateForATypeWithAMachine`, `registryHasNoStateWithoutAMachine`, `stateFixedValuesAreTheNames`, `stateIsNotOfferedThroughAPath`.
- `APPT/StateQueryEndToEndTest` (header and helpers copied from `QueryEndToEndTest`; random titles; `Project` starts in `Draft`; `activate` needs an owner and fires a webhook to a placeholder URL, so use `Draft` and `Project` objects only unless the existing `TransitionsEndToEndTest` shows a safe way to reach `Active`): `filterStateEqDraftReturnsNewProjects`, `filterStateNeExcludesDraft`, `filterStateInTwoNames`, `unknownStateIs400`, `sortByStateIsAccepted`, `facetStateHasDraftBucketWithLabel`, `rowStateStaysTheShortName`, `taskStillRejectsStateFilter`, `dslStateIsDraft` (uses `?filter=`), `completionOffersStateNames`.

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (JDK 25, GitHub Packages token in the environment, Docker running). No Playwright spec is touched; the UI end-to-end suite is edited by reading and never runs in CI.

## Acceptance checks

1. `git grep -n "StateNames" -- sequeless-app/src/main` prints lines. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "STATE_KEY\|StateField" -- sequeless-app/src/main/java/org/sequeless/app/query/DefaultObjectQueryService.java` prints lines (use the real constant name found in step 1). EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "isStateField" -- sequeless-app/src/main/java/org/sequeless/app/query/DefaultObjectQueryService.java` prints at least three lines (criteria, sorts, facets). EXPECTED TO FAIL BEFORE CHANGE.
4. Observable: `GET /api/objects/Project?facets=state` answers with a `state` facet whose buckets carry `label`; `GET /api/objects/Task?filter[state][eq]=Draft` still answers 400 with `Unknown property`.
5. D3 passes.

## Not in this unit

- The state field itself in the library (field model, SQL over the `state` column, contract tests): L-QRY. This unit does not start before L-QRY is released and A-BOM2 has merged.
- A state facet over abstract types with different machines, sorting by display order, `rel.state` paths: not offered.
- The UI: U-RES-1 and U-RES-2 read the facet and the filter. The state badge in rows exists today.
- Automation run history by state: A-HIST.

## Rollback

Revert the PR. The `state` field goes away from the app; the library keeps its field, which does no harm. Do not unpublish L-QRY.

## If blocked

- If L-QRY is not released or A-BOM2 has not merged, stop. Do not stub the library. Report the state of both and wait.
- If the released state Field does not appear in `FieldScope.facets()` for the root type, or its path is not depth 1, read its contract tests and adapt `DirectFieldPaths.of`; describe the change in the PR body.
- If `StateField.KEY` is absent and the library names the Field by another constant, use that; if it names it by a path only, build a `Criterion` property from `FieldKey.encode(path)`.
- If `facets` keyed by `STATE_KEY` do not reach `QueryResult.facets()` (the adapter drops unknown keys), keep the re-keying step and add a test that fails until the adapter returns them; report it to the L-QRY owner.
- If the end-to-end test cannot reach a second state without a webhook, assert on `Draft` only and say so in the PR.
