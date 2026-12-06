# A-LABELS: relationship labels on Object views and facet buckets

- Repository: sequeless-prototype (module `sequeless-app`)
- Issues: `Closes #272`
- Wave: 2
- Depends on: A-BOM1 (compile against the current BOM), U-CORE (the optional `label?` member of `FacetBucketResponse`, which the one old-page line below reads)
- Can run in parallel with: A-OPS, A-DESC, A-VOCAB, A-FILTER

Path shorthands as in the index.
Nothing was built, run or served while specifying.

## Goal

A client reads relationship values as `{id, type, label}` without a second request, and relationship facet buckets keep the target id. Today a relationship value is a bare UUID (`ObjectPropertyMapper.java:113` [C]) and the facet merges buckets by label and drops unlabelled targets (`ReferenceFacetLabels.java:97-108` [C]). The change only adds members (rule R1). Serves D3, D4 and D6 (issue #272).

## Owned files

| File | Action | Note |
|---|---|---|
| `APP/query/ReferenceLabelResolver.java` | new | public; reads targets and returns type and label |
| `APP/query/ReferenceLabelConfiguration.java` | new | `@Configuration` with one bean: the resolver over the released `QueryService` |
| `APP/query/ReferenceFacetLabels.java` | edit | lines 48 to 131: uses the resolver, keeps ids, stops merging and dropping |
| `APP/query/FacetMapper.java` | edit | only `toPrototype` (lines 34 to 44; the file has 44 lines) |
| `SPI/query/FacetBucket.java` | edit | two new components `id`, `label`; two-argument constructor kept |
| `APP/rest/FacetBucketResponse.java` | edit | two new components, omitted when null |
| `APP/rest/FacetResponseMapper.java` | edit | line 53 (in `toShortNameKeyed`) passes `id` and `label` through; the file has 77 lines |
| `APP/rest/ReferenceResponse.java` | new | wire record `{id, type, label}` |
| `APP/rest/ReferenceAnnotator.java` | new | package-private `@Component`: builds `references` for objects. A-RELATED uses it for related objects |
| `APP/rest/ReferenceResponseAdvice.java` | new | `@Order(100)`, delegates to `ReferenceAnnotator` (decision 29) |
| `APP/rest/BusinessObjectResponse.java` | edit (part 1 of 2, first) | adds `references` and `withReferences`. A-RELATED adds `related` after you |
| `APPT/query/ReferenceLabelResolverTest.java` | new | |
| `APPT/query/ReferenceFacetLabelsTest.java` | edit | cases change, see Tests |
| `APPT/query/FacetMapperTest.java` | edit | one case |
| `APPT/rest/ReferenceResponseAdviceTest.java` | new | |
| `APPT/ReferenceLabelsEndToEndTest.java` | new | wire test |
| `APPT/WireCompatibilityTest.java` | edit (part 1 of 3, first) | pins the `references` key. A-RELATED edits it next only if keys change; A-JSONLD last |
| `APPT/rest/ReferenceResponseAdviceOrderTest.java` | new | pins the advice order |
| `sequeless-ui/projects/objects/src/lib/browse/filter-panel.ts` | edit (part, first; one template block, lines 38 to 40) | keeps the old results page working until U-RES-1 deletes the file |
| `sequeless-ui/projects/objects/src/lib/browse/filter-panel.spec.ts` | edit (part, first) | one new expectation, see Tests |

`APP/rest/ObjectPropertyMapper.java` is not edited: the seven-argument `BusinessObjectResponse` constructor stays, so line 61 compiles unchanged. `APP/rest/ObjectsController.java` is not edited (index rule).
Why an advice: `ObjectPropertyMapper.toResponse` and `QueryResultResponse.from` are static and package-private, and the controller calls them at lines 190, 279, 311, 355 and 492 [C]. A bean cannot reach a static method. A `ResponseBodyAdvice` scoped to `ObjectsController` adds the references after the controller returns, without touching the controller.

Reads only: `APP/admin/MetaModelService.java` (`schema(scope)`), `APP/rest/ObjectsController.java` (`currentScope`, line 559), `APP/query/ReleasedQueryConfiguration.java` (how `@Lazy QueryService` is injected), `APPT/query/ReferenceFacetLabelsTest.java` (fixtures), `APPT/QueryEndToEndTest.java` (helpers `createPerson`, `createTask`, `fetchAsJson`).

## Contract

Object view (single, browse items, create, edit and transition responses) gains `references`, always present, possibly empty:

```json
"properties": { "assignedTo": "7b0c...", "reviewers": ["a1...", "b2..."] },
"references": {
  "assignedTo": { "id": "7b0c...", "type": "Person", "label": "Ada Lovelace" },
  "reviewers":  [ { "id": "a1...", "type": "Person", "label": "Cy" }, { "id": "b2...", "type": "Person", "label": null } ]
}
```

- Keys are relationship short names. A single-valued relationship gives one object, a repeatable one gives an array in stored order. A relationship with no value has no key.
- `id` is the target UUID, `type` the target's short type name, `label` the value of the target type's first `sq:displayLabel` attribute as text, or `null` when the type declares none or the value is absent.
- If the target cannot be read (deleted, other tenant), `id` stays, `type` is the short name of the relationship's declared range, `label` is `null`. The response never fails for this.
- `properties` and every write request are unchanged. Relationship values stay bare id strings.
- Status codes are unchanged.

Facet bucket:

```json
{ "value": "Ada Lovelace", "count": 3, "id": "7b0c...", "label": "Ada Lovelace" }
```

- Attribute facet: only `value` and `count`.
- Relationship facet: `value` keeps today's meaning (the label, or the id text when the target type has no label or the label is null). `id` is the target UUID. `label` is the label or absent when null. (index 5.3.1). The record omits null members so that attribute buckets stay as today; the TypeScript model has `label?`.
- After this unit a relationship facet bucket's `value` is the display label, or the id text when the target has no label. It is not unique: two targets with one label give two buckets with equal `value` and different `id`. Only `id` identifies a bucket.
- Buckets are not merged by label and none is dropped. Two targets with one label give two buckets. Order: count descending, then `value` ascending (code point order), as the released query already orders them [C: `BrowseSql.bucketsOf`, sequeless-query].

Resolver API (package `org.sequeless.app.query`, public, no `store.core` types):

```java
public ReferenceLabelResolver(QueryService queryService)
public Map<ObjectId, Resolved> resolve(Scope scope, Schema schema, Collection<ObjectId> targets) // one released read per distinct id
public record Resolved(ObjectId id, Optional<String> typeName, Optional<String> label)
public static Optional<String> displayLabelIri(Schema schema, String typeIri)                      // first displayLabel AttributeDefinition
public static Optional<String> text(Value value)                                                   // the lexical rule below
```

The text rule of `ReferenceFacetLabels.lexical` (lines 119 to 129) moves into `text` unchanged and is public. The advice and `ReferenceFacetLabels` both call it. A-RELATED reads labels through `displayLabelIri` and `text`.

## Steps

1. Add `id` and `label` (both `String`, nullable) to `SPI/query/FacetBucket`. Keep `FacetBucket(String value, long count)` as a second constructor delegating with nulls. Rewrite the javadoc sentence at `SPI/query/FacetBucket.java` lines 7 to 11 ("never a raw UUID"): for a reference facet `value` is the label, or the id text when the target has no label; `id` and `label` are the structured form. Rewrite the same claim ("never a raw id") in the javadoc of `FacetBucketResponse` (line 7). Check: `FacetBucketTest` cases below compile.
2. Create `ReferenceLabelResolver` (code moved from `ReferenceFacetLabels.displayLabelOf`, `labelOf`, `lexical`, lines 77 to 129) and `ReferenceLabelConfiguration` with `@Bean ReferenceLabelResolver referenceLabelResolver(@Lazy QueryService queryService)`. Check: `ReferenceLabelResolverTest`.
3. Rewrite `ReferenceFacetLabels.apply` (lines 66 to 75) to return `Map<FieldPath, List<org.sequeless.spi.query.FacetBucket>>`. Non-reference facets: convert each released bucket to `new FacetBucket(value, count)`. Reference facets: for each bucket, `id` = bucket value (the target id text), `label` from the resolver, `value` = label or id. Delete `labelled`'s merge, the drop of absent or null labels, and the re-sort by label; sort count descending then `value`. Keep the constructor `ReferenceFacetLabels(QueryService)`; build a `ReferenceLabelResolver` inside it so `ReleasedBrowsePortAdapter` needs no edit. Check: `ReferenceFacetLabelsTest`.
4. In `FacetMapper.toPrototype` (lines 34 to 44) accept `Map<FieldPath, List<org.sequeless.spi.query.FacetBucket>>` and only re-key with `FieldKey.encode(path)`. The call at `ReleasedBrowsePortAdapter.java:88-91` then compiles unchanged. Check: `FacetMapperTest`.
5. Add `id` and `label` to `FacetBucketResponse`, annotate the record `@JsonInclude(JsonInclude.Include.NON_NULL)` (`com.fasterxml.jackson.annotation`, as `TypeDetailResponse` imports `JsonProperty` [C]). Keep `FacetBucketResponse(String value, long count)`. In `FacetResponseMapper` line 53 build `new FacetBucketResponse(bucket.value(), bucket.count(), bucket.id(), bucket.label())`. Check: end-to-end test.
6. Create `ReferenceResponse(UUID id, String type, String label)` in `APP/rest/`.
7. In `BusinessObjectResponse` add the last component `Map<String, Object> references` (values are `ReferenceResponse` or `List<ReferenceResponse>`). Keep the seven-argument constructor (`references` = `Map.of()`). Add `BusinessObjectResponse withReferences(Map<String, Object> references)` that copies every other component. Say in its javadoc that a later component must be added to this method. Check: `WireCompatibilityTest`.
8. Create `ReferenceAnnotator` (package-private `@Component` in `APP/rest/`, constructor `MetaModelService`, `ReferenceLabelResolver`) with `BusinessObjectResponse annotate(BusinessObjectResponse)` and `List<BusinessObjectResponse> annotateAll(List<BusinessObjectResponse>)`; the second resolves all distinct target ids of the list in one `resolve` call. Then create `ReferenceResponseAdvice`: `@RestControllerAdvice(assignableTypes = ObjectsController.class)` and `@Order(100)` implementing `ResponseBodyAdvice<Object>`; A-JSONLD's advice uses `@Order(200)`, so this one (100) runs first and A-JSONLD sees `references` filled (decision 29). It delegates to the annotator. `supports` returns true. `beforeBodyWrite` handles a `BusinessObjectResponse` or a `QueryResultResponse` (replace `items`), and returns any other body unchanged. The annotator, per object: take the `Schema` from `MetaModelService.schema(scope)` once per call, find the type with `schema.typeByName(response.type())`, collect the relationship properties by short name (`RelationshipDefinition`), read their values from `response.properties()` (a UUID or a list of UUIDs), resolve all distinct ids in one `resolve` call, and call `withReferences`. Scope is `new Scope(TenantId.DEFAULT, Principal.ANONYMOUS)`, the same hard-coded principal as `ObjectsController.currentScope()` (line 559). Catch no exception: a failing read already surfaces as today's 500. Check: `ReferenceResponseAdviceTest`, end-to-end test.
9. Keep the old results page working. In `sequeless-ui/projects/objects/src/lib/browse/filter-panel.ts` the facet chip block (lines 38 to 40 on main) reads `@for (bucket of facetBuckets(name); track bucket.value)` and prints `{{ bucket.value }}`. Change only the `track` expression to `bucket.id ?? bucket.value` (unique even when two targets share a label) and the chip text to `{{ bucket.label ?? bucket.value }}`. Leave `[value]` and `[attr.data-value]` as `bucket.value`, so the emitted `eq` clause is unchanged. This is the only edit to U-RES-1's area, and U-RES-1 depends on this unit. Check: the new case in `filter-panel.spec.ts`.
10. Edit `WireCompatibilityTest` first (before any other test), then update the tests below. `ReferenceResponseAdviceOrderTest` asserts that the advice class carries `@Order(100)` and that the value is lower than 200, the number A-JSONLD states. Run `mvn spotless:apply` and the gate.

## Tests required

Existing tests that change:

- `sequeless-ui/projects/objects/src/lib/browse/filter-panel.spec.ts`: add one case, `two relationship buckets with one label render two chips`. Use the buckets `{value: 'Ada', count: 2, id: 'p1', label: 'Ada'}` and `{value: 'Ada', count: 1, id: 'p2', label: 'Ada'}` under a facet. Expect two `mat-chip-option` elements, each with text starting `Ada`. The existing cases (fixtures with only `value` and `count`) keep passing and are not edited.

- `ReferenceFacetLabelsTest`: `sumsBucketsThatShareALabel` (line 72) now expects two buckets with distinct `id`; `dropsABucketWhoseTargetIsAbsent` (line 94) and `dropsABucketWhoseLabelIsNull` (line 104) now expect the bucket kept with `value` = id text and null `label`; rename them `keepsABucketWhoseTargetIsAbsent` and `keepsABucketWhoseLabelIsNull`. `ordersByCountDescendingThenByLabel` (line 82) now orders by count then `value`. `fallsBackToTheIdTextWhenTheTargetDeclaresNoDisplayLabel` (line 114), `readsEachDistinctTargetOnceAcrossTheFacets` (line 126) and `aNonReferenceFacetPassesThroughUnchanged` (line 141) keep their meaning; adapt their expected types to `spi.query.FacetBucket`.
- `FacetMapperTest.releasedBucketsComeBackKeyedByPropertyIri` (line 42): the input buckets become `spi.query.FacetBucket`.
- `WireCompatibilityTest.readBusinessObjectHasExactlyTheObjectKeysAndAnEtag` (line 74): expected keys gain `"references"`. `browseEnvelopeHasExactlyTheQueryResultKeys` stays.
- `ReleasedBrowsePortAdapterTest.itemsAndFacetsComeBackAsPrototypeValues` (line 117): adapt only if the compiler requires it.
- `QueryEndToEndTest` facet cases (lines 182, 343) keep passing because `value` keeps its meaning. Do not edit that file.

New tests:

- `ReferenceLabelResolverTest`: `resolvesTypeAndLabel`, `unlabelledTypeGivesEmptyLabel`, `absentTargetGivesEmptyTypeAndLabel`, `readsEachDistinctIdOnce`, `lexicalTextOfNumbersDatesAndBooleans`.
- `FacetBucketTest` (new inside `ReferenceFacetLabelsTest` or its own file): `twoArgumentConstructorLeavesIdAndLabelNull`.
- `ReferenceResponseAdviceTest`: `addsReferenceForASingleValuedRelationship`, `addsArrayForARepeatableRelationship`, `relationshipWithoutValueHasNoKey`, `rewritesEveryItemOfABrowsePage`, `ignoresOtherBodies`, `annotateAllResolvesDistinctIdsOnce`, `relatedMemberIsKeptByWithReferences` (uses the constructor that A-RELATED later extends; skip until it exists), `unreadableTargetKeepsIdAndDeclaredRangeType`.
- `ReferenceLabelsEndToEndTest` (copy the class header and helpers of `QueryEndToEndTest`; use random names so shared data does not interfere): `readCarriesReferencesForAssignedTo`, `createResponseCarriesReferences`, `browseItemsCarryReferences`, `twoPeopleWithOneNameGiveTwoBuckets`, `unlabelledTargetStaysAsABucketWithTheIdAsValue` (create a Person without a name only if the ontology allows it; otherwise assert on the `Project` to `Person` owner relationship), `attributeFacetBucketHasOnlyValueAndCount`, `writesStillTakeBareIds`.

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (JDK 25, token in the environment), and `npm run ci:ui` from the repository root (the unit edits one UI file and its spec). The Playwright specs are not touched; the end-to-end suite of the UI never runs in CI.

## Acceptance checks

1. `git grep -n "references" -- sequeless-app/src/main/java/org/sequeless/app/rest/BusinessObjectResponse.java` prints a line. EXPECTED TO FAIL BEFORE CHANGE. Pass: exit 0.
2. `git grep -n "labelled(" -- sequeless-app/src/main/java/org/sequeless/app/query/ReferenceFacetLabels.java` prints nothing after the change (the merge is gone). Pass: exit 1. Fail: a match.
3. `git grep -n "ReferenceResponseAdvice" -- sequeless-app/src/main` prints at least the class and its javadoc. EXPECTED TO FAIL BEFORE CHANGE.
4. `git diff --stat origin/main -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectsController.java` prints nothing. Pass: empty output.
5. Observable (end-to-end test asserts it): `GET /api/objects/Task/{id}` of a task with `assignedTo` returns `references.assignedTo.label` equal to the person's name and `properties.assignedTo` equal to the id.
6. `git diff --stat origin/main -- sequeless-ui` lists only `filter-panel.ts` and `filter-panel.spec.ts` under `projects/objects/src/lib/browse/`. Pass: exactly those two files.
7. D3 and D4 pass.

## Not in this unit

- `related` objects and `expand`: A-RELATED. It adds the next component to `BusinessObjectResponse` and to `withReferences`.
- `@id` inside each reference and the JSON-LD context: A-JSONLD.
- Dropping the bare ids from `properties`: a later change after the UI units merge (decision 9).
- Filtering by label: the client filters with `id` (A-FILTER already accepts ids).
- The browser-side join in the prototype goes away in U-RES-1 and U-OBJ-1.

## Rollback

Revert the PR. Clients that ignore unknown members are not affected either way. No library is published.

## If blocked

- If `ResponseBodyAdvice` does not fire for `ResponseEntity` bodies in the Spring version in use, test with `ReferenceLabelsEndToEndTest` first. If it still fails, use the fallback of index assumption 26 (a wrapper in the controller advice) and call `ReferenceAnnotator` from it. Do not edit `ObjectsController`: A-FILTER, A-RELATED and A-TLABEL own it. Write the deviation in the PR body.
- If `QueryService.read` needs a different scope argument than `new Scope(...)` after A-BOM1, copy what `ReferenceFacetLabels.labelOf` passes today.
- If the label cost shows in `QueryEndToEndTest` timing, keep the per-call memo and do not add a cache (out of scope).
- If a record cannot hold both the two-argument and the full constructor under Jackson 3 deserialisation in tests, add `@JsonCreator` to the full constructor.
