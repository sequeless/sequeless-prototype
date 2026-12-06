# A-RELATED: expand related objects and the neighbourhood of an object

- Repository: sequeless-prototype (module `sequeless-app`)
- Issues: `Refs #287`
- Wave: 4
- Depends on: A-FILTER (owns `ObjectsController` before this unit; widens the ArchUnit rule for `app.query.related..`), A-LABELS (owns `BusinessObjectResponse` before this unit; supplies `ReferenceLabelResolver.displayLabelIri` and `text`)
- Can run in parallel with: A-SUGGEST, A-STATE, A-IMPORT. A-TLABEL, A-HIST, A-DRYRUN and A-JSONLD start after it

Path shorthands as in the index. Line numbers refer to main before A-FILTER and A-LABELS merged: find methods by name, not by line. Nothing was built, run or served while specifying.

## Goal

A client reads related objects in one request with `expand`, and asks for an object's outgoing and incoming relationships with counts and a few items each. The result page and the object page need these to show related columns, cards and the neighbourhood without a join in the browser. Issue #287 stays open: sort on a path is not built, and the library has no traversal (decision 6). Serves D3.

## Owned files

| File | Action | Note |
|---|---|---|
| `APP/rest/ObjectsController.java` | edit (part 2 of 3, after A-FILTER) | constructor (lines 114 to 126), the new private members `parseExpand` and `relatedResponses`, `browse` (lines 153 to 191, after A-FILTER's hunk), `read` (lines 266 to 280). Not `transitions` (A-TLABEL), not the write methods |
| `APP/rest/BusinessObjectResponse.java` | edit (part 2 of 2, after A-LABELS) | new last component `related`; `withRelated`; update `withReferences` |
| `APP/rest/ObjectNeighbourhoodController.java` | new | `GET .../neighbourhood` |
| `APP/rest/NeighbourhoodResponse.java` | new | wire records |
| `APP/query/related/RelatedObjects.java` | new | expand service |
| `APP/query/related/ObjectNeighbourhood.java` | new | neighbourhood service and its result records |
| `APP/query/related/RelatedConfiguration.java` | new | `@Configuration`, two beans |
| tests | new | see below |

Reads only: `APP/rest/ReferenceAnnotator.java` and `APP/query/ReferenceLabelResolver.java` (A-LABELS), `APP/query/PropertyOperators.java` (A-OPS), `APP/rest/ObjectPropertyMapper.java` (`toResponse(ObjectView, TypeDefinition)`), `APP/admin/MetaModelService.java`, `APP/rest/ApiExceptionAdvice.java` (renders `InvalidQueryException`), `reference.ttl`, `APPT/query/DefaultObjectQueryServiceTest.java` (fake style).

## Contract

Expand, on `GET /api/objects/{type}?expand=a,b` and `GET /api/objects/{type}/{id}?expand=a`:

- Each object in the answer gains `related`: `{"belongsToProject":[<object view>]}`. Always an array, also for a single-valued relationship. Without `expand` the member is omitted (`@JsonInclude(NON_NULL)` on the component).
- Inside `related`, an object view has no `related` member and a filled `references` map, built by A-LABELS' `ReferenceAnnotator.annotateAll` over all related objects of the response in one call (U-RES-2 reads `references[name].label` of the related object). The extra reads are bounded by the 200-object cap times the relationship properties of the related types.
- Names are relationship short names of the requested type (`requestType.properties()`). Order of items follows the stored order of the ids.
- Targets that cannot be read (deleted) are skipped silently. A denied read propagates as 403, as for Read.
- Limits (decision 25): at most 3 names; at most 200 distinct target objects over all names and rows. Violations: 400 `invalid-query`, one violation each: `Unknown relationship 'x'` (not a relationship property of the type), `expand accepts at most 3 relationships`, `expand reaches more than 200 related objects`.
- `references` of the top-level objects are filled by A-LABELS' `ReferenceResponseAdvice` (`@Order(100)`) after this unit's response is built; `withReferences` keeps `related` (step 1).

Neighbourhood: `GET /api/objects/{type}/{id}/neighbourhood?limit=12&depth=1`.

```json
{ "object": { "id": "…", "type": "Task", "label": "Write spec", "state": null },
  "outgoing": [ { "relationship": "assignedTo", "relationshipIri": "…#assignedTo", "label": "Assigned To",
      "targetType": "Person", "maxCardinality": 1, "total": 1,
      "items": [ { "id": "…", "type": "Person", "label": "Ada", "state": null } ] } ],
  "incoming": [ { "relationship": "hasTask", "relationshipIri": "…#hasTask", "sourceType": "Project", "label": "Has Task",
      "total": 2, "complete": true, "items": [ { "id": "…", "type": "Project", "label": null, "state": "Active" } ] } ] }
```

- `limit` defaults to 12, minimum 1, maximum 50 (larger is capped). `depth` other than 1: 400 `invalid-query` (violation on `depth`). Unknown type or object: 404 as for Read.
- `label` is the value of the type's first display-label attribute as text, or null. `state` is the short state name or null. `maxCardinality` is the integer maximum or null.
- `outgoing` has one entry per relationship property of the object's type, also with `total` 0 and `items` empty. `total` is the number of stored ids; `items` are the first `limit` readable ones.
- `incoming` covers every relationship of every type whose range is the object's type or one of its supertypes (transitively through `superTypes`). Both `outgoing` and `incoming` entries carry `relationship`, `relationshipIri`, `label`, and `targetType` or `sourceType` (ruling 13). Group the declaring types by relationship IRI. A relationship whose property list appears on several types (a subtype repeats what its supertype declares) is one entry. Its `sourceType` is each declaring type that has no declaring supertype (for a single declaration chain, the topmost type), so a Browse on it covers the subtypes. An entry is omitted when `total` is 0 and `complete` is true; index 5.3.6 says so.
- Single-valued source relationship (`cardinality().maxIsExactlyOne()`): one Browse on the source type with the filter `<relationship IRI> eq <id>`, page 0, size `limit`. `total` is the Browse total and `complete` is true. If the Browse refuses the relationship (`InvalidQueryException`, for example the ontology marks it not filterable), skip the entry.
- Multi-valued source relationship: one Browse on the source type, page 0, size 200, no filter. Count the rows whose value contains the id. `total` counts only matches; `complete` is true only when the Browse total is at most 200. This is why `complete` exists (assumption 6).
- Sort on a path is not offered.

## Steps

1. `BusinessObjectResponse`: add the last component `Map<String, List<BusinessObjectResponse>> related` with `@JsonInclude(JsonInclude.Include.NON_NULL)`. Keep the seven- and eight-argument constructors (eight: with `references`). Add `withRelated(Map<String, List<BusinessObjectResponse>>)` and extend `withReferences` to copy `related`. Check: `WireCompatibilityTest` stays green (no `related` key without `expand`).
2. `RelatedObjects.expand(Scope, TypeDefinition requestType, List<ObjectView> rows, List<String> names)` returns `Map<ObjectId, Map<String, List<ObjectView>>>`. It validates names and limits first, collects target ids from `properties` (`ReferenceValue` or `ListValue` of them), reads each distinct id once with `ObjectQueryService.read(scope, relationship.targetTypeIri(), id)`, and skips `ObjectNotFoundException`. Check: `RelatedObjectsTest`.
3. `ObjectsController`: inject `RelatedObjects` (constructor, javadoc `@param`). In `browse` add `@RequestParam(name = "expand", required = false) String expand` after A-FILTER's `filter` parameter and, after the response is built, replace the items by `item.withRelated(mapped)` when `expand` is non blank. In `read` add the same parameter and the same step for the single object. Map each related `ObjectView` with `ObjectPropertyMapper.toResponse(view, schemaTypeOf(view))`, where the type comes from `metaModelService.schema(scope).type(view.type().iri())` fetched once per request, then pass all related responses of the request through `ReferenceAnnotator.annotateAll` (inject it next to `RelatedObjects`; it is package-private in `APP/rest/`, which is where the controller lives). Add a private static `parseExpand(String)` (comma list, trimmed, de-duplicated). Check: end-to-end test.
4. `ObjectNeighbourhood` and `ObjectNeighbourhoodController` per the contract; the controller uses the same hard-coded scope as `ObjectsController.currentScope()` (copy the two lines). `RelatedConfiguration` declares the two beans. Check: `ObjectNeighbourhoodTest`, end-to-end test.
5. `mvn spotless:apply`, then the gate.

## Tests required

Existing tests that change: none expected. `WireCompatibilityTest` (part 2, only if keys change) keeps its key lists because `related` is omitted without `expand`; the PR body says so. If a test deserialises `BusinessObjectResponse` with a strict mapper, extend it.

New tests:

- `APPT/query/related/RelatedObjectsTest` (fake `ObjectQueryService` returning `ObjectView`s): `expandsASingleValuedRelationship`, `expandsARepeatableRelationshipInStoredOrder`, `skipsDeletedTargets`, `readsEachDistinctTargetOnce`, `unknownNameIsInvalidQuery`, `attributeNameIsInvalidQuery`, `moreThanThreeNamesIsInvalidQuery`, `moreThanTwoHundredTargetsIsInvalidQuery`, `rowsWithoutValueGetAnEmptyArray`.
- `APPT/query/related/ObjectNeighbourhoodTest` (fake `ObjectQueryService`, fake `MetaModelService`, a schema built like `TypeResponseMapperTest`): `outgoingListsEveryRelationshipEvenWhenEmpty`, `outgoingTotalCountsStoredIdsButItemsAreReadable`, `incomingSingleValuedUsesBrowseTotal`, `incomingMultiValuedScansTwoHundredAndCountsMatches`, `incompleteScanIsFlagged`, `incomingIncludesRelationshipsToSupertypes`, `relationshipDeclaredOnSupertypeAppearsOnce`, `emptyIncomingIsOmittedWhenComplete`, `refusedRelationshipIsSkipped`, `limitIsCapped`, `depthTwoIsInvalid`.
- `APPT/ObjectRelatedEndToEndTest` (header and helpers copied from `QueryEndToEndTest`; random names; `reference.ttl` has `Task.assignedTo` to `Person`, `Task.belongsToProject` to `Project`, `Project.owner` to `Person`, multi-valued `Project.hasTask` to `Task`): `readWithExpandCarriesRelated`, `browseWithExpandCarriesRelatedPerRow`, `withoutExpandThereIsNoRelatedKey`, `relatedItemsHaveReferencesAndNoRelated`, `expandUnknownIs400`, `expandFourNamesIs400`, `neighbourhoodOfPersonCountsAssignedTasks`, `neighbourhoodOfTaskListsAssignedToOutgoing`, `neighbourhoodOfTaskScansHasTaskIncoming` (create a project whose `hasTask` holds the task id), `neighbourhoodDepthTwoIs400`, `neighbourhoodLimitIsCapped`, `neighbourhoodUnknownObjectIs404`.

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (JDK 25, token in the environment, Docker running). No Playwright spec is touched; UI end-to-end specs are edited by reading and never run in CI.

## Acceptance checks

1. `git grep -n "neighbourhood" -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectNeighbourhoodController.java` prints a line. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "expand" -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectsController.java` prints lines. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "JsonInclude" -- sequeless-app/src/main/java/org/sequeless/app/rest/BusinessObjectResponse.java` prints a line.
4. `git diff -U0 origin/main -- sequeless-app/src/main/java/org/sequeless/app/rest/ObjectsController.java | grep -c '^[-+].*transitions'`. Pass: prints 0 (no changed line mentions `transitions`; A-TLABEL owns that method next). Fail: a number above 0.
5. Observable: `GET /api/objects/Task/{id}?expand=assignedTo` answers with `related.assignedTo[0].type` equal to `Person`; the same URL without `expand` has no `related` key.
6. D3 passes.

## Not in this unit

- Sort or filter on a relationship path, group by over all rows, a library traversal: #287 stays open; the owner closes it or splits it (index Section 8, item 3). The PR says "Refs #287" and states that sort on a path is not done.
- `@id` terms in JSON-LD: A-JSONLD.
- The UI: U-RES-2 (result page related displays) and U-OBJ-2 (object page related section).
- `Link` or `ETag` changes: none.
- Filtering by the path: A-FILTER.

## Rollback

Revert the PR. The member `related` and the endpoint disappear; no client depends on them before U-RES-2 and U-OBJ-2 merge. No library is published.

## If blocked

- If A-FILTER changed the `browse` signature of `ObjectsController`, add your parameter and step to the new shape and keep its hunks.
- If `ReferenceLabelResolver.displayLabelIri` or `text` is not public when you start, use the same rule locally (first `displayLabel` attribute; text of text, integer, decimal, boolean, date and date-time values) and say so in the PR body; do not edit A-LABELS' file.
- If Jackson ignores `@JsonInclude` on the record component, move it to the class and set `related` only when present by using a second record type for related items. Keep the contract.
- If the 200-object scan is too slow in the end-to-end test, keep the limit and reduce the fixture, not the contract.
