# A-SUGGEST: value suggestions and range bounds

- Repository: sequeless-prototype (module `sequeless-app`)
- Issues: `Closes #274`
- Wave: 4
- Depends on: A-OPS (uses `PropertyOperators.queryable` and `sortable`); A-FILTER (widens the ArchUnit rule so `org.sequeless.app.query.suggest..` may use core's `BrowseQuery`, and defines the `FilterValueSource` hook that this unit implements)
- Can run in parallel with: A-RELATED, A-STATE, A-IMPORT, A-DESC, A-VOCAB

Path shorthands as in the index. Nothing was built, run or served while specifying.

## Goal

A client asks for value suggestions of one property while it types a filter, and for the smallest and largest value of an ordered property to bound a range control. Exact counts come from facet buckets where the property is a facet; everything else is a bounded, flagged estimate (decision 8). The filter completion of A-FILTER gets its value candidates from the same service. Serves D3 and D6 (issue #274).

## Owned files

| File | Action | Note |
|---|---|---|
| `APP/rest/ObjectSuggestionsController.java` | new | two endpoints |
| `APP/rest/SuggestionsResponse.java`, `RangeResponse.java` | new | wire records |
| `APP/query/suggest/ValueSuggestions.java` | new | public service |
| `APP/query/suggest/SuggestionFilterValueSource.java` | new | implements A-FILTER's `FilterValueSource` |
| `APP/query/suggest/ValueSuggestionConfiguration.java` | new | `@Configuration`, two beans |
| tests | new | see below |

Reads only: `APP/query/PropertyOperators.java` (A-OPS), `APP/query/filter/FilterValueSource.java` (A-FILTER), `APP/query/ObjectQueryService.java`, `APP/admin/MetaModelService.java`, `APP/rest/ApiExceptionAdvice.java` (handles `InvalidQueryException`, lines 127 to 138), `APPT/query/DefaultObjectQueryServiceTest.java` (fake style), `APPT/QueryEndToEndTest.java` (helpers), `reference.ttl`. No existing file is edited.

## Contract

`GET /api/objects/{type}/properties/{property}/suggestions?q=<prefix>&limit=10`

```json
{ "property": "status", "approximate": false,
  "items": [ { "value": "OPEN", "count": 3 } ] }
```

An item is `{value, label?, count?}`. `label` is present only when it differs from `value` (the text form of a value never differs, so today no item has a label; the member exists for later use). `count` is present only for a facet property. `approximate` is present on both responses; a response with `count` always has `approximate: false`.

- `property` echoes the short name of the property. `{property}` may be a short name or a full IRI (encoded). `{type}` is a short name or IRI.
- `q` is a prefix, compared case-insensitively on the text form of the value; blank or absent means no prefix. `limit` defaults to 10, minimum 1, maximum 50 (a larger value is capped, as `size` is capped on Browse).
- Facet property (`PropertyDefinition.facet()` true): one Browse with page 0 size 1 and `facets=<property>`; the buckets are kept when their `value` starts with `q`, in the bucket order of the library (count descending, then value), cut at `limit`. `count` is present and exact. `approximate` is false.
- Any other queryable property: a Browse sorted ascending by the property, page 0, size 200. For a STRING property with a non-blank `q` the Browse also carries the filter `startswith` on `q` (the Postgres adapter renders it as a case-insensitive match [C: `PostgresQueryBuilder` uses ILIKE in filter-sql-postgres-adapter 0.1.5]). For other datatypes the prefix is applied in the application on the text form. Distinct values, in scan order, cut at `limit`; no `count`. `approximate` is true. If the property is not sortable (`PropertyOperators.sortable` false) the Browse has no sort. This follows decision 8.
- Text form of a value: text as is; integer as digits; decimal as plain string; boolean `true` or `false`; date as ISO day; date-time as an ISO instant.
- Errors: 404 for an unknown type (as Browse). 400 `invalid-query` with one violation (`property` set to the IRI, or the raw name when unknown) when the property is unknown, is a relationship (the picker uses target search), is multi-valued, or is a derived property that is not materialised. The service throws `org.sequeless.store.core.api.InvalidQueryException` and `ApiExceptionAdvice` renders it; no advice edit.

`GET /api/objects/{type}/properties/{property}/range`

```json
{ "property": "estimatedHours", "min": "0.5", "max": "120", "approximate": false }
```

- Allowed for attributes of datatype INTEGER, LONG, DECIMAL, DOUBLE, DATE, DATE_TIME that are filterable and sortable. Anything else: 400 `invalid-query`.
- Two Browses of size 1 with filter `notnull` on the property: one ascending, one descending. The filter is required because a descending sort puts missing values first [C: `BrowseSql.orderBy`: `DESC NULLS FIRST`]. `min` and `max` are the text forms above, or `null` when no object has a value. `approximate` is always false.

Both endpoints are read-only, send no `ETag`, and use the same hard-coded scope as `ObjectsController` (`TenantId.DEFAULT`, `Principal.ANONYMOUS`).

Service API (package `org.sequeless.app.query.suggest`, public):

```java
public ValueSuggestions(ObjectQueryService objects, MetaModelService metaModel)
public SuggestionResult suggest(Scope scope, String type, String property, String prefix, int limit)
public RangeResult range(Scope scope, String type, String property)
public record SuggestionResult(String property, boolean approximate, List<Item> items) { public record Item(String value, String label, Long count) {} }
public record RangeResult(String property, String min, String max, boolean approximate) {}   // approximate is always false
```

`SuggestionFilterValueSource.values(...)` calls `suggest` and returns the item values; it returns an empty list on `InvalidQueryException`, which is how relationship and multi-valued fields give no candidates.

## Steps

1. Create `ValueSuggestions`. Resolve the property in `metaModel.describeType(scope, type).type().properties()` by short name or IRI; a property declared only on a subtype is unknown here, which is acceptable. Check: `ValueSuggestionsTest`.
2. Implement the facet path, the scan path and `range` as above, always through `ObjectQueryService.browse(Scope, String, BrowseQuery)` so type resolution, authorization and Browse validation stay in one place. Check: `ValueSuggestionsTest`.
3. Create the two wire records in `APP/rest/`: `SuggestionsResponse(String property, boolean approximate, List<Item> items)` with `Item(String value, String label, Long count)` annotated `@JsonInclude(NON_NULL)` so a null `label` or `count` is omitted, and `RangeResponse(String property, String min, String max, boolean approximate)` (their JSON is the contract above; the controller maps the service records one to one). `min` and `max` may be JSON null, so `RangeResponse` keeps default inclusion. Then create `ObjectSuggestionsController` with `@GetMapping("/objects/{type}/properties/{property}/suggestions")` and `.../range`, `@Operation` and `@ApiResponse` annotations in the style of `ObjectsController` lines 142 to 151. Check: end-to-end test.
4. Create `ValueSuggestionConfiguration` with beans `ValueSuggestions` and `SuggestionFilterValueSource`. Mark the `ObjectQueryService` parameter of the `ValueSuggestions` bean method `@Lazy`, as `CoreConfiguration.objectQueryService` marks its ports (lines 207 to 211): `ObjectQueryService` is built by A-FILTER's bean, which holds a supplier of the value source and resolves it only at completion time (ruling 10), and the `@Lazy` proxy breaks any remaining cycle. `FilterValueSource.values` returns `List<String>`. (The bridge implements `FilterValueSource`, so `ObjectProvider<FilterValueSource>` in A-FILTER's `CoreConfiguration` change finds it). Check: `ValueSuggestionConfigurationContextRunnerTest`.
5. Run `mvn spotless:apply` and the gate; if A-FILTER is not merged yet, rebase onto it before the gate. Check: D3.

## Tests required

No existing test changes. New tests:

- `APPT/query/suggest/ValueSuggestionsTest` (fake `ObjectQueryService` that records the `BrowseQuery` and returns canned `QueryResult`s; fake `MetaModelService`): `facetPropertyReturnsExactCounts`, `facetPrefixIsCaseInsensitive`, `facetItemsAreCutAtLimit`, `stringScanUsesStartswithAndSortAscending`, `stringScanDeduplicatesAndKeepsOrder`, `integerScanFiltersPrefixInTheApplication`, `unsortablePropertyScansWithoutSort`, `scanIsFlaggedApproximate`, `relationshipIsRefused`, `multiValuedIsRefused`, `unknownPropertyIsRefused`, `limitIsCappedAtFifty`, `rangeUsesNotNullAndBothDirections`, `rangeOfEmptySetIsNull`, `rangeRefusesStringAndBoolean`, `dateTimeTextIsIso`.
- `APPT/query/suggest/ValueSuggestionConfigurationContextRunnerTest` (style of `APPT/config/CoreConfigurationContextRunnerTest`): `filterValueSourceBeanIsTheSuggestionBridge`, `contextStartsWithTheRealObjectQueryServiceBean` (no bean cycle).
- `APPT/ObjectSuggestionsEndToEndTest` (header and helpers copied from `QueryEndToEndTest`; random values so shared data does not interfere): `statusSuggestionsCarryExactCounts`, `emailSuggestionsOnPersonAreApproximate`, `suggestionsByIriWork`, `titleIsRefusedAs400`, `assignedToIsRefusedAs400`, `unknownTypeIs404`, `rangeOfEstimatedHours`, `rangeOfDueDate`, `rangeOfTextIs400`, `rangeCarriesApproximateFalse`, `scanItemsHaveNoCountMember`.

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (JDK 25, GitHub Packages token in the environment, Docker running). No Playwright spec is touched; the UI end-to-end suite is edited by reading and never runs in CI.

## Acceptance checks

1. `git grep -n "suggestions" -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectSuggestionsController.java` prints a line. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "implements FilterValueSource" -- sequeless-app/src/main` prints one line, in `SuggestionFilterValueSource.java`. EXPECTED TO FAIL BEFORE CHANGE.
3. `git diff --stat origin/main -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectsController.java sequeless-app/src/main/java/org/sequeless/app/rest/ApiExceptionAdvice.java` prints nothing. Pass: empty.
4. Observable: `GET /api/objects/Task/properties/status/suggestions` returns `approximate: false` and `count` on every item; `GET /api/objects/Person/properties/email/suggestions?q=a` returns `approximate: true` and no `count`.
5. D3 passes.

## Not in this unit

- The `FilterValueSource` interface and the completion endpoint: A-FILTER.
- Suggestions for relationship properties: the relationship picker searches the target type (`UI/objects/src/lib/relationship/`, U-PICKER).
- Exact distinct values or counts for properties that are not facets, and statistics in the library: a later swap behind the same endpoint (decision 8).
- Suggestions that respect the other active filters: not offered; the request carries only `q` and `limit`.

## Rollback

Revert the PR. The new endpoints disappear; nothing else depends on them except the UI units that call them (U-RES-1), which then fall back to no suggestions. No library is published.

## If blocked

- If A-FILTER is not merged, stop: it is a dependency. Do not define `FilterValueSource` yourself.
- If the ArchUnit rule `onlyAppRestConfigAndAutomationBindingsMayDependOnCore` fails because A-FILTER has not widened it, wait for A-FILTER. Do not edit `ArchitectureTest.java`.
- If `startswith` is case-sensitive in the pinned adapter, drop the server filter for STRING and apply the prefix in the application, like the other datatypes. Say so in the PR.
- If a page size of 200 is refused, use 100.
