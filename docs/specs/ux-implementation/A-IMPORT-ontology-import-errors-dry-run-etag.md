# A-IMPORT: ontology import with error positions, dry run and ETag

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Closes #278`, `Closes #279`, `Refs #10`. The PR says that only the dry run of #10 is built. Version listing, migrations and activating an old version stay open (decision 5).
- Wave: 4.
- Depends on: A-BOM2. The app must run on the `ontology` release that carries the issue position fields and the validate-only method (library unit L-ONT).
- Can run in parallel with: A-RELATED, A-STATE, A-HIST, A-DRYRUN, A-TLABEL.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## Goal

`POST /api/ontology` reports a syntax error with its line and column. `POST /api/ontology?mode=dryRun` builds and checks a document and adopts nothing. `GET /api/ontology` returns an `ETag` with the Ontology version, and `POST` accepts `If-Match` so a stale editor gets 409 instead of overwriting. Serves D3 and D6 (#278, #279).

## What this unit needs from the library (L-ONT)

The L-ONT unit file fixes the signatures. The implementer reads the released `ontology-core` artifact and confirms:

```java
public record OntologyIssue(Severity severity, Optional<String> subjectIri, String message,
        Optional<String> code, OptionalInt line, OptionalInt column) {
    public static final String CODE_SYNTAX_ERROR = "SYNTAX_ERROR";
    // the three-argument constructor stays
}
// interface OntologyAdministration
default ImportReport validate(Scope scope, OntologyDocument document)  // the default throws UnsupportedOperationException
```

1. The Jena parse path fills `code` `SYNTAX_ERROR`, `line` and `column` (1-based) for a syntax error. Other issues leave them empty. The app sends `null` for an empty value.
2. `validate` builds and checks a document without adopting it. A consistent document gives `ImportReport(true, report, typeCount)`. An inconsistent or malformed one gives `ImportReport(false, report, 0)` and does not throw. This differs from `importDocument`, which throws `OntologyException`.
3. The interface default throws, so every decorator must delegate. The app decorator `IndexPreparingOntologyAdministration` (owned by this unit) does.

If the released names differ, use them. Do not change the library. Today malformed Turtle already gives 422 with one ERROR issue whose message holds the position as text, but no test covers it `[R]`.

## Owned files

| Path | Action |
|---|---|
| `APP/rest/OntologyController.java` | edit |
| `APP/rest/OntologyImportResponse.java` | edit (adds `dryRun`) |
| `APP/rest/OntologyReportResponse.java` | edit (nested `Issue` gains `code`, `line`, `column`) |
| `APP/admin/OntologyAdministration.java`, `APP/admin/DefaultOntologyAdministration.java` | edit (add `validateTurtle`) |
| `APP/rest/OntologyApiExceptionAdvice.java` | new |
| `APP/admin/OntologyImports.java`, `APP/admin/StaleOntologyException.java` | new: the lock and the version compare need the current version, and `DefaultOntologyAdministration` has no schema reader. Changing its constructor would need an edit of `CoreConfiguration`, which A-FILTER owns. |
| `APP/rest/OntologyPreconditionRequiredException.java`, `APP/rest/InvalidOntologyRequestException.java` | new |
| `APP/config/OntologyImportConfiguration.java` | new: declares the `OntologyImports` bean |
| `APP/config/IndexPreparingOntologyAdministration.java` | edit: forwards the library `validate` without preparing indexes |
| `APPT/OntologyEndToEndTest.java` | edit |
| `APPT/OntologyRequireIfMatchEndToEndTest.java` | new |
| `APPT/admin/DefaultOntologyAdministrationTest.java`, `APPT/admin/OntologyImportsTest.java` (new), `APPT/config/IndexPreparingOntologyAdministrationTest.java` | edit or new as named |

Reads only: `APP/rest/ObjectsController.java` (`resolveExpectedVersion`, `stripQuotes`, lines 536-557 `[C]`), `APP/rest/ApiExceptionAdvice.java` (the `OntologyException` handler to 422 stays as it is), `APP/config/CoreConfiguration.java`.

## Contract

Version. The ETag is `Schema.ontologyVersion().value()` of the active Schema, written as the app writes object versions (`ResponseEntity.eTag(Long.toString(v))`, which Spring quotes `[C]`). Assumption 4.2 holds that it changes on every successful import.

`GET /api/ontology`: body and `text/turtle` as today; new header `ETag: "7"`. Status 200.

`POST /api/ontology` (`consumes text/turtle`), optional header `If-Match: "7"` (quotes optional, parsed as `ObjectsController` does; `*` means no check), optional query `mode=dryRun` (the only accepted value; case-insensitive).

| Case | Status | Body |
|---|---|---|
| Accepted import | 200, header `ETag` of the new version | `OntologyImportResponse` with `dryRun:false` |
| Accepted dry run | 200, no `ETag` header (nothing changed) | `OntologyImportResponse` with `dryRun:true`; `accepted` is true when the document would be accepted |
| Malformed Turtle, or inconsistent ontology | 422 | `OntologyReportResponse` |
| `If-Match` differs from the current version | 409 | problem `https://sequeless.dev/problems/stale-ontology`, title `Stale ontology`, member `currentVersion` (number) |
| No `If-Match` and `sequeless.ontology.require-if-match=true` | 428 | problem `precondition-required`, detail "An If-Match header with the current Ontology version is required." |
| `If-Match` not a number, or unknown `mode` | 400 | problem `bad-request` |
| Denied | 403 | `ErrorResponse`, as today |

- A dry run ignores `If-Match` and the require flag, takes no lock and writes nothing, so nothing can be lost.
- `OntologyReportResponse.Issue` is `{"severity","subjectIri","message","code","line","column"}`. `code` is a string or `null`; `line` and `column` are 1-based integers or `null`. The first three members and their meaning do not change.
- Example for `ex:a ex:b` with no end: `{"consistent":false,"issues":[{"severity":"ERROR","subjectIri":null,"message":"...","code":"SYNTAX_ERROR","line":2,"column":10}]}` (numbers `[I]`).
- Compare and import run under one in-process lock per tenant. Two app instances can still race; this is today's behaviour, made detectable (Section 2 of the index).

## Steps

1. Add `code`, `line`, `column` to `OntologyReportResponse.Issue` (keep a three-argument constructor for existing callers) and map them in `from`. Check: `ApiExceptionAdviceTest` still passes unchanged; `OntologyEndToEndTest.importOfMalformedTurtleIs422WithLineAndColumn`.
2. Add `dryRun` as the last component of `OntologyImportResponse`; keep `from(ImportReport)` (gives `false`) and add `from(ImportReport, boolean dryRun)`.
3. Add `ImportReport validateTurtle(Scope, String)` to the app `OntologyAdministration` and implement it in `DefaultOntologyAdministration`: authorize `Operation.ADMIN` like `importTurtle`, then call the library method. Check: the three new `DefaultOntologyAdministrationTest` cases.
4. In `IndexPreparingOntologyAdministration`, override the library validate method to delegate only. Check: `validateDocumentDelegatesAndDoesNotPrepareIndexes`.
5. Write `OntologyImports(OntologyAdministration admin, MetaModelService meta)`: `currentVersion(Scope)`, `ImportResult importTurtle(Scope, String, OptionalLong expected)` under a lock (`ImportResult` is a public record `(ImportReport report, long version)` in `APP/admin`; `version` is read from `MetaModelService.schema(scope).ontologyVersion().value()` after the import, inside the same lock, so the `ETag` the controller sends is a server-side read and the client never re-reads), `validateTurtle(Scope, String)`. It must not import `org.sequeless.store.core..` (`ArchitectureTest` `[C]`). Declare it in `OntologyImportConfiguration`. Check: `OntologyImportsTest`.
6. Edit `OntologyController`: inject `OntologyImports` and `@Value("${sequeless.ontology.require-if-match:false}") boolean`. Return `ResponseEntity` from both methods; an accepted import sends `ImportResult.version()` as the `ETag` header. A dry run whose `ImportReport.accepted()` is false is a 422: throw `new OntologyException(report.report())` and let the existing handler render it, so a dry run answers exactly as a real import would. An accepted dry run returns `OntologyImportResponse.from(report, true)`. Update `@Operation`, `@ApiResponse` (add 400, 409, 428) and the class javadoc.
7. Write `OntologyApiExceptionAdvice` (`assignableTypes = OntologyController.class`) for the three new exceptions. The 428 uses an own exception, not the existing `PreconditionRequiredException`, because that message names the body `version`; the problem type `precondition-required` is the same, so the body shape matches what `ApiExceptionAdvice` renders for objects. Do not edit `ApiExceptionAdvice` or `application.yaml`. The default of the flag lives in the `@Value` expression (A-JSONLD owns `application.yaml`).

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (D3). Docker is needed for the end-to-end classes.

- `APPT/OntologyEndToEndTest.java` (edit; existing three tests stay): add `importOfMalformedTurtleIs422WithLineAndColumn` (the first malformed-Turtle test; assert `code` is `SYNTAX_ERROR` and `line` and `column` are positive), `getOntologyCarriesAnEtag`, `importWithCurrentIfMatchIsAcceptedAndReturnsANewEtag`, `importWithStaleIfMatchIs409WithCurrentVersion`, `importWithoutIfMatchStillWorks`, `importWithMalformedIfMatchIs400`, `unknownModeIs400`, `dryRunOfAModifiedOntologyIsAcceptedAndChangesNothing` (row count of `sq_ontology_document` and the exported text are equal before and after), `dryRunOfAnInconsistentDocumentIs422`, `dryRunOfMalformedTurtleIs422WithLine`.
- `APPT/OntologyRequireIfMatchEndToEndTest.java` (new, `@SpringBootTest(webEnvironment = RANDOM_PORT, properties = {"sequeless.ontology.require-if-match=true", "spring.application.name=sequeless-app-ontology-if-match"})`): `importWithoutIfMatchIs428`, `dryRunWithoutIfMatchIsAllowed`.
- `APPT/admin/OntologyImportsTest`: `importRunsUnderTheLock` (two threads, the second sees the new version), `importResultCarriesTheVersionReadAfterTheImport`, `staleExpectedVersionThrowsWithCurrentVersion`, `noExpectedVersionSkipsTheCompare`.
- `APPT/admin/DefaultOntologyAdministrationTest` (edit): `validateTurtleDelegatesOnPermit`, `validateTurtleConsultsPortWithAdminOperation`, `validateTurtleThrowsOnDenyAndNeverCallsTheLibrary`, `validateTurtleRejectsNullArguments`.
- `APPT/config/IndexPreparingOntologyAdministrationTest` (edit): the case named in step 4.
- `APPT/rest/ApiExceptionAdviceTest`: no change.
- E2E (Playwright) `sequeless-ui/e2e/ontology-edit-import.spec.ts` is not touched here; U-ONT-SAVE reads the new members.

## Acceptance checks

1. `git grep -n "stale-ontology" -- sequeless-app/src/main/java` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "importOfMalformedTurtle" -- sequeless-app/src/test/java/org/sequeless/app/OntologyEndToEndTest.java` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -n "store.core" -- sequeless-app/src/main/java/org/sequeless/app/admin/OntologyImports.java` exits 1.
4. `git grep -n "require-if-match" -- sequeless-app/src/main/java` lists exactly the controller.
5. D3 gate exits 0.

## Not in this unit

- An atomic `expectedVersion` in the library (decision 21's reversal).
- Version list, migrations, activating an old version (#10, rest).
- Editor use of the error positions (U-ONT-SAVE) and the docs (A-DOCS).

## Rollback

Revert the PR. A released library version cannot be unpublished; its new members are additive, so the older app keeps working.

## If blocked

- The released library lacks the validate method: stop and report; do not build a second Jena model in the app.
- The released `OntologyIssue` types the code as an enum: send `name()`; `null` when absent.
- A-FILTER has not merged `CoreConfiguration` edits: not needed here; this unit adds its own configuration class.
- `Schema.ontologyVersion()` does not change after an import (assumption 4.2 fails): stop and report; the ETag would be wrong.
