# A-FILTER: filter language, OR, one-hop paths and filter completion

- Repository: sequeless-prototype (module `sequeless-app`)
- Issues: `Closes #285`, `Closes #273`, `Refs #287`
- Wave: 3
- Depends on: A-OPS (uses `PropertyOperators` to build the field registry and to keep one operator rule)
- Can run in parallel with: A-LABELS, A-DESC, A-VOCAB, A-BOM2. A-SUGGEST, A-RELATED and A-STATE start after this unit

Path shorthands as in the index.
Nothing was built, run or served while specifying. Library facts are read at the tags the BOM pins: filter-core 0.1.6, query-core 0.2.3, query-postgres-jsonb-adapter 0.3.0, store-core 0.1.1 [C: the BOM of sequeless-build on main lists them].

## Goal

A caller sends `GET /api/objects/{type}?filter=<text>` and gets OR, AND, `any`, and one-hop relationship paths such as `assignedTo.name is 'Ada'`. A caller asks `GET /api/objects/{type}/filter-completion` for field, operator and value suggestions. Parse errors come back as a 400 problem with positions. Serves D3 and D6 (#285, #273); Refs #287 for the paths half.

## Owned files

| File | Action | Note |
|---|---|---|
| `SPI/query/CriterionTree.java` | new | (not `Criterion`: `org.sequeless.store.spi.Criterion` exists and `Query` imports it) sealed `Leaf(Criterion)`, `And(List)`, `Or(List)` |
| `SPI/query/Query.java` | edit | new last component `Optional<CriterionTree> tree`; the eight-argument constructor stays |
| `APP/query/CriterionMapper.java` | edit | new `toFilter(List<Criterion>, Optional<CriterionTree>)` |
| `APP/query/ObjectQueryService.java` | edit | two `default` methods |
| `APP/query/DefaultObjectQueryService.java` | edit (part 2 of 3, after A-OPS) | constructor, `browse`, `buildCriteria`, new private methods. A-STATE edits it next |
| `APP/query/filter/FilterExpressionService.java` | new | parse, validate, expand `any` |
| `APP/query/filter/QueryFieldRegistry.java` | new (part 1 of 2) | A-STATE adds the `state` entry |
| `APP/query/filter/PathResolver.java` | new | target ids for a one-hop path |
| `APP/query/filter/FilterCompletionService.java`, `FilterCompletion.java`, `FilterValueSource.java` | new | completion and its value hook |
| `APP/query/filter/InvalidFilterException.java`, `FilterProblem.java` | new | |
| `APP/rest/ObjectsController.java` | edit (part 1 of 3, first) | only the `browse` method (lines 142 to 191) and imports. Next owners: A-RELATED, then A-TLABEL |
| `APP/rest/FilterCompletionController.java`, `FilterCompletionResponse.java`, `FilterErrorResponse.java` | new | |
| `APP/rest/ApiExceptionAdvice.java` | edit | one handler after line 159 (this unit is the only owner) |
| `APP/config/CoreConfiguration.java` | edit | the `objectQueryService` bean, lines 205 to 216 |
| `sequeless-app/pom.xml` | edit (part 1 of 2) | declare `filter-core` after line 96 (no version, the BOM manages it) |
| `APPT/ArchitectureTest.java` | edit | rule `onlyAppRestConfigAndAutomationBindingsMayDependOnCore` (line 221; `resideOutsideOfPackages` at line 225) |
| tests | see below | |

Reads only: `docs/filter-dsl.md` of sequeless-filter at tag `filter-core-v0.1.6` (syntax, operators, completion), `APPT/query/CriterionMapperTest.java`, `APPT/query/DefaultObjectQueryServiceTest.java`, `APPT/rest/ApiExceptionAdviceTest.java`, `APPT/QueryEndToEndTest.java` (helpers), `reference.ttl`.

## Contract

Request. `filter` is a urlencoded filter-language text, at most 2000 characters. It combines with `filter[p][op]` and `q` by AND. `filter[rel.prop][op]` is also accepted (decision 6). Names are property short names. A dotted path has exactly two segments: a single-valued relationship of the browsed type, then a property of its target type (or a subtype). Multi-valued relationships and non-queryable properties are unknown fields.

Operator spelling (filter-core 0.1.6, [C]): `is`, `is not`, `is greater than`, `is greater than or equal to`, `is less than`, `is less than or equal to`, `contains`, `starts with`, `is in`, `exists`, `does not exist`, and aliases (`=`, `!=`, `>`, `>=`, `<`, `<=`, `in`). `is like` and `is not like` are refused. `x is null` means is-null, `x is not null` means not-null, `exists` means not-null, `does not exist` means is-null [I: the old mapper encodes null as `is` with a JSON null, `CriterionMapper.java:77`; the filter evaluator treats `exists` the same, to be proven by the end-to-end test].

Path semantics (decision 6): the operator applies on the target type, the Browse resolves the target ids, and the source is filtered by `in <ids>`. At most 1000 target ids; beyond that: 400 `invalid-query` with a violation that names the path. An empty target set matches no source object. `x.p does not exist` means targets whose `p` is empty; sources without a relationship value never match.

Errors. 400 `application/problem+json`, `type` `https://sequeless.dev/problems/invalid-filter`, `title` "Invalid filter", `detail` the first message, member `errors`:
`[{"message":"Unknown field path: 'foo'","offset":0,"line":1,"column":1,"length":3}]`. For a parse error `offset` is the 0-based character index, `line` and `column` are 1-based, `length` is the length of the token at the offset (a word run, a quoted string, otherwise 1, and 0 at the end of the text). For a semantic error with no position (unknown operator for a field, an operator not applicable to a field, an unknown state name, empty `any`, text too long) the four numbers are `null`. Everything wrong in the `?filter=` text is `invalid-filter`: syntax, unknown field, unknown state name, operator not applicable, unsupported form. Two things stay `invalid-query`: the 1000-id cap of a path filter (one violation that names the path) and every problem in `filter[p][op]` parameters (ruling 12).

Completion. `GET /api/objects/{type}/filter-completion?expression=<text>&cursor=<int>&limit=<int>`. `expression` is optional and defaults to the empty text (at most 2000 characters; longer is a 400 `invalid-filter`). `cursor` defaults to the text length and is clamped to `[0, length]`. `limit` defaults to 20 and is clamped to `[1, 50]`. 404 for an unknown type as for Browse. Always 200 otherwise:

```json
{ "complete": false, "replaceFrom": 0, "replaceTo": 3,
  "suggestions": [ { "kind": "field", "text": "status", "insert": "status", "detail": "string" } ],
  "error": { "message": "...", "offset": 7, "line": 1, "column": 8, "length": 1 } }
```

- `complete` is true exactly when the whole text parses as a filter (`FilterParser.parse` succeeds; the empty text is not complete).
- `error` is null when the text parses or is a valid prefix, and set otherwise. A syntax error whose offset is at or after the end of the trimmed text means unexpected end of input: a valid prefix, so `error` is null. Any other parse error (a syntax error before the end, an unknown path or operator found in a structurally complete condition) is the `error`. It always carries all four numbers. The client sends `filter=` only when `error` is null and `complete` is true (decision 31).
- `replaceFrom` and `replaceTo` are zero-based character offsets into `expression` with `0 <= replaceFrom <= replaceTo <= length`. The text between them is what a chosen suggestion replaces, so the client builds `expression[0:replaceFrom] + insert + expression[replaceTo:]`. They are equal to `cursor` when nothing is replaced. At a field, keyword or boolean position `replaceFrom` is the start of the word that ends at the cursor (letters, digits, `_`, `.`) and `replaceTo` is the end of the word run that contains the cursor. At an operator position `replaceFrom` is the first non-space character after the field path and `replaceTo` is the cursor extended over the word characters to its right. At a value position that starts with a quote, `replaceFrom` is the quote and `replaceTo` includes a closing quote that follows the cursor directly.
- The service replaces `\r` and `\n` by a space before parsing (same length) because the library reports `offset` as the column in the line [C: `CollectingErrorListener` stores `charPositionInLine`].
- `kind`: `field` (a direct property), `path` (contains a dot), `operator`, `keyword` (`and`, `or`, `any`), `value`. `text` is the candidate. `insert` is the text to put in place of the partial word: values are single-quoted with `'` doubled unless the datatype is numeric or boolean. `detail` is the lower-case datatype, `relationship to <Type>`, or `via <relationship label>`.
- Candidates start with the partial word before the cursor, compared case-insensitively. At an operator position the partial text is what follows the field path. Order is the library's order. `meets` and every operator that the field does not permit are dropped.
- Values come from the hook `FilterValueSource.values(Scope, String type, String property, String prefix, int limit)`. Default `NONE` returns an empty list. For a path field `type` and `property` are those of the target. Relationship fields return no values. An entry of `QueryFieldRegistry` may carry fixed values (`default List<String> fixedValues()`, empty by default); when it does, those values are used instead of the hook. A-STATE uses this for the state names.

Wire records: `FilterErrorResponse(String message, Integer offset, Integer line, Integer column, Integer length)` (used by the `errors` array of the 400 problem, where the numbers may be null), `FilterCompletionResponse(boolean complete, int replaceFrom, int replaceTo, List<Suggestion> suggestions, FilterErrorResponse error)`. In the completion `error` the numbers are never null.

## Real call sequence (filter-core 0.1.6)

Static, so one `OperatorRegistry ops = OperatorRegistry.defaults()` per service and one `FieldRegistry` per request.

1. `FieldRegistry fields = FieldRegistry.of(FieldRegistrySpec.builder().fields(defs).build())`. Each `FieldDefinition` has `path` (`status` or `assignedTo.name`), `jsonSchemaType`/`jsonSchemaFormat` from the datatype (STRING, ANY_URI string; TIME string/time; DURATION string/duration; INTEGER and LONG integer; DECIMAL and DOUBLE number; BOOLEAN boolean; DATE string/date; DATE_TIME string/date-time; relationship string/uuid, the same mapping as the private `shapeOf` of `FieldRegistries` in sequeless-query [C]) and `permittedOperators` from `PropertyOperators.operators(...)` mapped to filter names: eq `is`, ne `is not`, in `is in`, lt/lte/gt/gte to the four comparison names, contains `contains`, startswith `starts with`, isnull `does not exist`, notnull `exists`. Do not use `FieldRegistries.of(FieldScope)`: it keys fields by IRI.
2. `FilterNode node = FilterParser.parse(text, ops, fields)`. It throws `FilterParseException` with `getOffset()` only; the parse itself rejects unknown paths and operators [C: `FilterBuildingVisitor.resolvePath`].
3. `FilterValidator.validate(node, ops, fields)` returns `List<FilterViolation(path, message)>`; it enforces `permittedOperators`, so `is like` is refused here.
4. `AnyFilterExpander.expand(node, anyFields, ops)` where `anyFields` is a second registry holding direct, non-relationship fields only. An expansion to an empty `OrFilter`, or where every operand fails value coercion, is a problem.
5. Convert to `CriterionTree` in `DefaultObjectQueryService`: `FieldFilter` to a leaf by the entry kind of its path; `AndFilter` and `OrFilter` to `And` and `Or`. Values: JSON text, number and boolean become the raw string; an array becomes a list coerced element by element with the existing private `coerceFilterScalar`; JSON null is only valid with `is` and `is not`.
6. Completion: `ParseResult r = FilterParser.parsePartial(text, cursor, ops, fields)`; `Complete` means no suggestions; `Partial` carries `CompletionHint.getPosition()` (FIELD, OPERATOR, FUNCTION_NAME, FUNCTION_ARG, VALUE, BOOLEAN_OP), `getFieldPath()`. Candidate strings come from `new CompletionEngine(ops, fields).complete(text, cursor)` for every position except VALUE, which uses the hook. FUNCTION_NAME and FUNCTION_ARG give nothing.

`CriterionMapper.toFilter(criteria, tree)` returns an `AndFilter` of the flat leaves and of the tree, flattening a top-level `And`, so the released facet count still removes the conjuncts on its own facet [C: `BrowseSql.filterWithout` removes only top-level AND conjuncts]. An `Or` stays one conjunct, so a facet on a property inside an OR does not exclude itself (known, accepted).

## Steps

1. `sequeless-app/pom.xml`: declare `org.sequeless:filter-core`. Check: dependency resolution works.
2. `ArchitectureTest.java`, rule `onlyAppRestConfigAndAutomationBindingsMayDependOnCore` (starts at line 221; the `resideOutsideOfPackages` call is at line 225): add `"org.sequeless.app.query.filter.."`, `"org.sequeless.app.query.suggest.."` and `"org.sequeless.app.query.related.."` to `resideOutsideOfPackages(...)`, and extend the `.because` text (lines 253 to 260) with one sentence: these packages are Query-side use-case helpers that share core's BrowseQuery and checks. This is the only unit that edits the file; A-SUGGEST, A-RELATED and A-STATE rely on it. Check: `ArchitectureTest` passes.
3. Add `CriterionTree`, the `tree` component on `Query` (canonical constructor gets the ninth argument; keep the old eight-argument constructor with `Optional.empty()`), and `CriterionMapper.toFilter(List, Optional)` (keep the old overload; `toFieldFilter` and `toJson` are reused). The adapter call at `ReleasedBrowsePortAdapter.java:82` changes to pass `query.tree()`. Check: `CriterionMapperTest`, `ReleasedBrowsePortAdapterTest`.
4. Create the `filter` package classes and `PathResolver`: `targetIds(IntFunction<QueryResult> page)` reads page 0 of size 500, fails when `total > 1000`, reads page 1 when `total > 500`, and returns `List<ObjectId>`; `criteria(String relationshipIri, List<ObjectId> ids)` returns one `IS`-in list criterion, or the contradictory pair `IS_NULL` plus `NOT_NULL` on the relationship when `ids` is empty (matches nothing). Query-core allows page size 500 at most [C: `Page` record].
5. `ObjectQueryService`: add `default QueryResult browse(Scope, String, BrowseQuery, Optional<String> filterExpression)` (delegates to the three-argument method when the text is empty, otherwise throws `UnsupportedOperationException`) and `default FilterCompletion completeFilter(Scope, String type, String expression, int cursor, int limit)` (throws `UnsupportedOperationException`). `BindingFakes.RecordingObjects` then needs no edit.
6. `DefaultObjectQueryService`: keep the six-argument constructor (many tests call it), add a seven-argument one with a `java.util.function.Supplier<FilterValueSource>`, the six-argument one passes `() -> FilterValueSource.NONE`. The supplier is called at completion time, never in the constructor. Implement both new methods. In `browse` (lines 96 to 131): parse the expression first and throw `InvalidFilterException` on any problem; build the flat criteria with `scope` passed to `buildCriteria` (line 213) so a dotted property name is resolved through `PathResolver`, its target browse running the port directly after `BusinessObjectGuards.authorize(..., BROWSE, targetIri)`; pass the tree to `new Query(...)` at line 123. Name the leaf conversion `toTree(FilterNode, QueryFieldRegistry, Scope, List<Violation>)` (private, returns `CriterionTree`) with one `switch` over the sealed `QueryFieldRegistry.Entry`; A-STATE adds its branch there. Leave `operatorApplicable` and `resolveQueryableProperty` as A-OPS left them. Check: new unit tests.
7. `QueryFieldRegistry`: entries are a sealed `Entry` of `Direct(String name, PropertyDefinition)` and `Via(String path, RelationshipDefinition, PropertyDefinition target)`. Direct entries: properties of the type and its subtypes (the `propertyIndex` rule, lines 159 to 169) that pass `PropertyOperators.filterable`. Via entries: for each single-valued relationship Direct entry, the filterable properties of the target type and its subtypes. First short name wins on a clash. `Entry` has `default List<String> fixedValues()` returning an empty list; `FilterCompletionService` uses a non-empty result at a value position before it calls the hook.
8. `ObjectsController.browse` (lines 142 to 191): add `@Parameter @RequestParam(name = "filter", required = false) String filter` after `facets` (line 167); call the four-argument `browse`; add the `filter` sentence to the existing `@Parameter` text of `allParams` (lines 168 to 175). Do not touch other methods.
9. `ApiExceptionAdvice`: add `handleInvalidFilter(InvalidFilterException)` after line 159 returning the problem above. `FilterCompletionController` maps `FilterCompletion` to `FilterCompletionResponse`; its mapping is `GET /objects/{type}/filter-completion`, a literal segment that wins over `/objects/{type}/{id}` [I].
10. `CoreConfiguration.objectQueryService` (lines 205 to 216): add the parameter `ObjectProvider<FilterValueSource> valueSource` and pass the supplier `() -> valueSource.getIfAvailable(() -> FilterValueSource.NONE)` to the seven-argument constructor. Do not call `getIfAvailable` in the bean method: A-SUGGEST's bean needs `ObjectQueryService`, so an eager call is a constructor cycle (ruling 10). `FilterValueSource.values` returns `List<String>`. Run `mvn spotless:apply` and the gate.

## Tests required

Existing tests that change: `CriterionMapperTest` gains cases only; `ReleasedBrowsePortAdapterTest` line 76 still passes; `ApiExceptionAdviceTest` gains a case; `ArchitectureTest` stays green. `QueryFixtures.query` (line 109) keeps compiling through the old constructor.

New tests (JUnit 5, AssertJ):

- `APPT/query/CriterionMapperTreeTest`: `andOfLeavesAndTreeFlattensTopLevelAnd`, `orStaysOneConjunct`, `emptyTreeAndNoCriteriaIsEmpty`, `leafMapsLikeToFieldFilter`.
- `APPT/query/filter/FilterExpressionServiceTest`: `parsesAndOrPrecedence`, `refusesIsLike`, `refusesIsNotLike`, `anyExpandsOverDirectFieldsOnly`, `anyWithNoCompatibleFieldIsAProblem`, `unknownFieldHasOffsetLineColumnLength`, `parseErrorOffsetIsMappedToLineAndColumnOnTwoLines`, `tooLongExpressionIsAProblem`, `nullValueOnlyWithIsAndIsNot`, `permittedOperatorsAreEnforced`.
- `APPT/query/filter/QueryFieldRegistryTest`: `directEntriesSkipMultiValuedAndNonMaterialisedDerived`, `viaEntriesAreOneHopOverSingleValuedRelationships`, `datatypeShapes`, `firstShortNameWinsOnClash`.
- `APPT/query/filter/PathResolverTest`: `readsOnePageUpToFiveHundred`, `readsSecondPageUpToAThousand`, `failsAboveAThousand`, `emptyTargetsGiveAContradiction`.
- `APPT/query/filter/FilterCompletionServiceTest` (start from these inputs, the library fixes the hint): `emptyTextOffersFieldsPathsAndAny`, `afterFieldOffersPermittedOperatorsOnly`, `afterCompleteConditionOffersAndOr`, `valuePositionUsesTheHook`, `relationshipFieldGivesNoValues`, `prefixFiltersCandidates`, `limitIsApplied`, `completeIsTrueOnlyForAWholeFilter`, `validPrefixHasNullError`, `unknownPathInACompleteConditionIsAnError`, `syntaxErrorBeforeTheEndIsAnError`, `replaceRangeCoversThePartialWord`, `replaceRangeAtAnOperator`, `replaceRangeAtAQuotedValue`, `replaceRangeIsEmptyAtACleanPosition`, `newlinesDoNotShiftOffsets`.
- `APPT/query/DefaultObjectQueryServiceFilterTest` (fakes copied as in `DefaultObjectQueryServiceTest`): `filterTextBecomesATreeOnTheQuery`, `flatFiltersAndTextAreCombinedByAnd`, `dottedFlatFilterResolvesTargetIds`, `dottedPathOnMultiValuedRelationshipIsUnknown`, `invalidFilterIsThrownBeforeInvalidQuery`, `authorizesBrowseOnTheTargetType`.
- `APPT/rest/ApiExceptionAdviceTest`: `invalidFilterMapsTo400WithErrorsArray` and `positionlessProblemKeepsNullNumbers`.
- `APPT/FilterEndToEndTest` (header and helpers copied from `QueryEndToEndTest`, random names): `orReturnsBothSides` (two tasks with different `status`), `filterAndFacetParamsCombine`, `anyContainsMatchesAString`, `pathFilterOnAssignedToName` (`assignedTo.name is '<random name>'`), `flatBracketPathFilterAgrees`, `unknownFieldIs400InvalidFilter`, `isLikeIs400`, `completionOffersStatusFieldAndValuesHookIsEmpty`, `completionReturnsReplaceRangeAndComplete`, `typeWithoutMatchesGivesEmptyPage`.

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (JDK 25, token in the environment, Docker for end-to-end). The Playwright specs are edited by U-RES-1 by reading and never run in CI.

## Acceptance checks

1. `git grep -n "filter-completion" -- sequeless-app/src/main` prints a line. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "invalid-filter" -- sequeless-app/src/main` prints a line in `ApiExceptionAdvice.java` only. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "new AndFilter" -- sequeless-app/src/main/java/org/sequeless/app/query/CriterionMapper.java` still prints a line (flat criteria keep working for `AutomationBindingConfiguration`).
4. `git grep -n "app.query.filter" -- sequeless-app/src/test/java/org/sequeless/app/ArchitectureTest.java` prints a line. EXPECTED TO FAIL BEFORE CHANGE.
5. Observable: `GET /api/objects/Task?filter=status%20is%20%27OPEN%27%20or%20status%20is%20%27CLOSED%27` returns tasks of both states; `filter=foo is 1` returns 400 with `errors[0].offset` 0.
6. D3 passes.

## Not in this unit

- Value suggestions behind the hook, and the range endpoint: A-SUGGEST. A-SUGGEST adds the class that implements `FilterValueSource` and starts after this unit.
- `state` as a field: A-STATE adds the `state` entry.
- `expand`, the neighbourhood and any sort on a path: A-RELATED; sort on a path is not offered at all (#287 stays open).
- Browser-side parsing: dropped; the UI sends the text as typed (decision 7). The UI code is U-RES-1.
- Query-library traversal and `AnyFilter` evaluation in postgres: not available at the pinned versions.

## Rollback

Revert the PR. No library is published. `Query` keeps its old constructor, so a partial revert of the tree is also possible.

## If blocked

- If `FilterParser.parsePartial` returns hints that differ from `docs/filter-dsl.md`, keep the tests that pin your observed behaviour and write the observation in the PR body.
- If the postgres adapter rejects the empty-target contradiction (`IS_NULL` plus `NOT_NULL`) or `exists`, return an empty page directly from `browse` when the target set is empty, and map `exists` and `does not exist` to the `is` and `is not` JSON-null form used at `CriterionMapper.java:77-78`.
- If another unit changed `ObjectsController` first, rebase and keep their hunks; your hunk is limited to `browse`.
- If the page size 500 is refused by `org.sequeless.spi.object.Page`, use 200 per page and up to five pages.
