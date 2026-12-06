# A-OPS: operators, filterable and sortable on every property

- Repository: sequeless-prototype (module `sequeless-app`)
- Issues: `Closes #275`
- Wave: 2
- Depends on: A-BOM1 (the app must compile against the BOM that main of sequeless-build pins, so this unit does not fix compile errors that belong to A-BOM1)
- Can run in parallel with: A-LABELS, L-BOM, every UI unit that does not read the descriptor. A-VOCAB and A-FILTER start after it

Path shorthands as in the index.
Nothing was built, run or served while specifying. Every claim comes from reading code.

## Goal

The type descriptor `GET /api/types/{type}` tells a client which operators each property accepts, whether it can be filtered, and whether it can be sorted. The list comes from one class that the Browse validation also calls, so the descriptor and the 400 answers cannot drift apart. Serves done check D3 and D6 (issue #275).

## Owned files

| File | Action | Note |
|---|---|---|
| `APP/query/PropertyOperators.java` | new | public final class, the single source of operator rules |
| `APP/query/DefaultObjectQueryService.java` | edit (part 1 of 3, first) | only the body of `operatorApplicable` (lines 368 to 380) and one now-unused import. Next owners: A-FILTER, then A-STATE |
| `APP/rest/AttributePropertyResponse.java` | edit | three new trailing record components |
| `APP/rest/RelationshipPropertyResponse.java` | edit | the same three components |
| `APP/rest/TypeResponseMapper.java` | edit (part 1 of 3, first) | only the method `toProperty` (lines 229 to 273 (the relationship arm is lines 251 to 271)) and one import. Next owners: A-DESC (transition mapping, `toStateMachineResponse` and `toTransitionSummary`, lines 134 to 198), then A-TLABEL |
| `APPT/query/PropertyOperatorsTest.java` | new | unit tests |
| `APPT/rest/TypeResponseMapperOperatorsTest.java` | new | mapper tests |
| `APPT/PropertyCapabilitiesEndToEndTest.java` | new | wire test against the reference ontology |

Reads only: `APP/rest/PropertyResponse.java`, `APPT/rest/TypeResponseMapperTest.java` (fixture style), `APPT/query/DefaultObjectQueryServiceTest.java` (fixture style, fakes), `APPT/TypesEndToEndTest.java` (helper style), `sequeless-app/src/main/resources/ontology/reference.ttl`, `GLOSSARY.md`.

## Contract

Both property responses gain three trailing components. Existing keys keep their meaning and position.

```json
{ "kind": "attribute", "name": "status", "datatype": "STRING",
  "filterable": true, "sortable": true,
  "operators": ["eq","ne","in","contains","startswith","isnull","notnull"] }
```

- `operators`: names from this fixed order: `eq ne in lt lte gt gte contains startswith isnull notnull`. The array is empty when `filterable` is false. [C: `DefaultObjectQueryService.java:382-397` spells the same eleven tokens.]
- `filterable` is true when all three hold: the property is single-valued (cardinality maximum exactly 1), it is not a derived property whose rule is not materialised, and the ontology flag `PropertyDefinition.filterable()` is true. The first two are today's rules in `resolveQueryableProperty` (lines 191 to 204) [C]. The third is read by the released query schema adapter, which refuses a filter on a Field that is not filterable [C: `query-schema-adapter` `SchemaFieldSource` line 178 and `PropertyMapper` line 257 in sequeless-query].  The index (5.3.3) states this rule.
- `sortable` is the same rule with `PropertyDefinition.sortable()` in place of `filterable()`.
- Operator applicability, moved verbatim from `operatorApplicable` [C, lines 368 to 380]:
  - `eq ne in isnull notnull`: every property, attribute or relationship.
  - `lt lte gt gte`: attributes of datatype INTEGER, LONG, DECIMAL, DOUBLE, DATE, DATE_TIME only.
  - `contains startswith`: attributes of datatype STRING only.
  - Relationships get only `eq ne in isnull notnull`.
- A multi-valued property has `filterable: false`, `sortable: false` and `operators: []`.

`PropertyOperators` public API (package `org.sequeless.app.query`, no dependency on `org.sequeless.store.core`):

```java
public static boolean applicable(Operator operator, PropertyDefinition property)      // datatype rules above
public static boolean queryable(PropertyDefinition property, Optional<DerivationRule> derivation) // single-valued, not unmaterialised
public static boolean filterable(PropertyDefinition property, Optional<DerivationRule> derivation)
public static boolean sortable(PropertyDefinition property, Optional<DerivationRule> derivation)
public static List<Operator> operators(PropertyDefinition property, Optional<DerivationRule> derivation) // fixed order, empty if not filterable
public static String token(Operator operator)                                          // "eq", "startswith", "isnull" ...
```

`Operator` is `org.sequeless.store.spi.Operator` (values EQ, NE, IN, LT, LTE, GT, GTE, CONTAINS, STARTS_WITH, IS_NULL, NOT_NULL) [C]. Later units use `queryable` and `applicable`: A-FILTER builds its field registry from them, and A-SUGGEST reads `sortable`.

Status codes: unchanged. No new endpoint.

## Steps

1. Create `PropertyOperators` with the API above. `applicable` holds exactly the `switch` that sits at `DefaultObjectQueryService.java:369-379`. `token` holds the table that `TypeResponseMapper.OPERATOR_TOKENS` (lines 59 to 70) holds. Do not delete `OPERATOR_TOKENS`; the rollup summary still uses it. Check: `PropertyOperatorsTest`.
2. In `DefaultObjectQueryService`, replace the body of `operatorApplicable` (lines 369 to 379) with `return PropertyOperators.applicable(operator, property);`. Keep the method and its signature. Remove the import of `Datatype` (line 21) if the compiler reports it unused; `AttributeDefinition` stays because `coerceFilterScalar` uses it. Check: every existing `DefaultObjectQueryServiceTest` case still passes (for example `browseWithOperatorNotApplicableToDatatypeThrowsInvalidQueryException`, line 382).
3. Append `boolean filterable, boolean sortable, List<String> operators` to `AttributePropertyResponse` (after `derivation`, line 46) and to `RelationshipPropertyResponse` (after `derivation`, line 51). Add one javadoc `@param` line each. Check: compiles; step 4 supplies the values.
4. In `TypeResponseMapper.toProperty` (lines 229 to 273 (the relationship arm is lines 251 to 271)), compute `Optional<DerivationRule> rule = Optional.ofNullable(derivations.get(property.iri()))` once before the `switch`, and pass `PropertyOperators.filterable(property, rule)`, `PropertyOperators.sortable(property, rule)` and `PropertyOperators.operators(property, rule).stream().map(PropertyOperators::token).toList()` as the last three arguments of both constructors. Add the import of `org.sequeless.app.query.PropertyOperators`. Check: `TypeResponseMapperOperatorsTest`, `PropertyCapabilitiesEndToEndTest`.
5. Run `mvn spotless:apply`, then the gate. Check: D3.

## Tests required

Existing tests that must change: none are expected to fail. `APPT/WireCompatibilityTest.typeDetailHasExactlyTheTypeDetailKeys` (line 105) checks top-level keys only, so it stays. `APPT/TypesEndToEndTest.assertProperty` (line 475) checks named keys only, so it stays. If any test builds `AttributePropertyResponse` or `RelationshipPropertyResponse` directly, add the three arguments there. [C: no such call exists on main outside `TypeResponseMapper`.]

New tests:

- `APPT/query/PropertyOperatorsTest`:
  - `ordersOperatorsInTheFixedOrder`
  - `stringAttributeAcceptsContainsAndStartswithButNotOrder`
  - `orderedDatatypesAcceptLtLteGtGte` (INTEGER, LONG, DECIMAL, DOUBLE, DATE, DATE_TIME, one assertion each)
  - `timeDurationAnyUriAndBooleanAcceptOnlyTheCommonOperators`
  - `relationshipAcceptsOnlyTheCommonOperators`
  - `multiValuedPropertyIsNotFilterableNorSortable`
  - `nonMaterialisedDerivedPropertyIsNotFilterable` and `materialisedDerivedPropertyIsFilterable`
  - `ontologyFlagsFalseTurnOffFilterableAndSortable`
  - `tokenSpellsEveryOperatorAsTheRestFilterGrammarDoes` (all eleven)
  - `parityWithBrowseValidation`: for each datatype, build a single-valued attribute, for each of the eleven tokens call `DefaultObjectQueryService.browse` through the fakes of `DefaultObjectQueryServiceTest` (copy the small fake setup into this test; the originals are private), and assert that the token is in `operators(...)` exactly when the call does not throw `InvalidQueryException` about the operator.
- `APPT/rest/TypeResponseMapperOperatorsTest`: `descriptorCarriesFilterableSortableAndOperatorsForAttributeAndRelationship`; `rollupSummaryStillUsesTheOperatorTokens` (guards the untouched `OPERATOR_TOKENS`).
- `APPT/PropertyCapabilitiesEndToEndTest` (copy the setup of `TypesEndToEndTest`: `@SpringBootTest(RANDOM_PORT)` over `PostgresTestcontainersSupport`): `taskStatusIsFilterableWithStringOperators`; `taskTitleIsMultiValuedSoNotFilterable` (title has minimum 1 and no maximum in `reference.ttl`); `taskAssignedToIsARelationshipWithCommonOperators`; `everyPropertyOfEveryTypeHasThePropertiesCapabilityKeys`.

Gate command (JDK 25, GitHub Packages token already in the environment, never in argv): `mvn spotless:apply && mvn -B -Prelease verify`. Docker must run for the end-to-end classes. No Playwright spec is touched by this unit; the end-to-end suite of the UI is edited by reading and never runs in CI.

## Acceptance checks

1. `git grep -n "class PropertyOperators" -- sequeless-app/src/main` prints one line. EXPECTED TO FAIL BEFORE CHANGE. Pass: exit 0. Fail: exit 1.
2. `git grep -nE "case INTEGER, LONG, DECIMAL, DOUBLE, DATE, DATE_TIME" -- sequeless-app/src/main` prints exactly one match, inside `PropertyOperators.java`. Pass: one line, that file. Fail: a second match in `DefaultObjectQueryService.java`.
3. `git grep -nE "boolean filterable, boolean sortable, List<String> operators" -- sequeless-app/src/main/java/org/sequeless/app/rest` prints two lines. EXPECTED TO FAIL BEFORE CHANGE.
4. Observable: against a running app, `GET /api/types/Task` returns for `status` the operators `["eq","ne","in","contains","startswith","isnull","notnull"]` and for `title` an empty array with `filterable: false`. Not run while specifying; the end-to-end test asserts it.
5. D3 passes.

## Not in this unit

- The vocabulary endpoint and its operator lists per datatype: A-VOCAB.
- Filter values, the filter language and the `filterable` check inside the Browse path itself: A-FILTER.
- Removing the five hand-written operator tables in the UI (`operatorsFor` in `browse-columns.ts`): U-RES-1.
- Any change to what the server accepts. Only the descriptor changes.

## Rollback

Revert the PR. No library version is published by this unit and no data changes.

## If blocked

- If `PropertyDefinition.filterable()` or `sortable()` does not exist after A-BOM1 (a different schema-contract version), use `true` for `filterable` and `maxIsExactlyOne()` for `sortable`, and say so in the PR body.
- If A-BOM1 changes `operatorApplicable` or `TypeResponseMapper.toProperty`, rebase onto it and keep both changes.
- If the parity test cannot reuse the fakes, test `PropertyOperators.applicable` against a table copied from the `switch` and drop `parityWithBrowseValidation`, with a note in the PR.
- If Docker is missing, run the unit tests only and list the end-to-end class under "Not run".
