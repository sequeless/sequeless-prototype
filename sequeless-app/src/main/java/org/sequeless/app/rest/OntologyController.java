package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Objects;
import java.util.OptionalLong;
import org.sequeless.app.admin.ImportResult;
import org.sequeless.app.admin.OntologyAdministration;
import org.sequeless.app.admin.OntologyImports;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.api.ImportReport;
import org.sequeless.ontology.api.OntologyDocument;
import org.sequeless.ontology.api.OntologyException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes the ontology over HTTP: {@code POST /ontology} (Turtle import, with an optional dry run), and {@code GET
 * /ontology} (Turtle export with an {@code ETag}), per plan.md §8.
 *
 * <p>Both endpoints trade in raw Turtle text, not JSON, on the request/response body itself: {@code consumes}/{@code
 * produces} of {@code text/turtle}. The import outcome is rendered as JSON ({@link OntologyImportResponse}).
 *
 * <p>The {@code ETag} is the Ontology version. An import with an {@code If-Match} naming another version is refused
 * with 409, so a stale editor cannot overwrite a newer ontology. {@code sequeless.ontology.require-if-match} makes the
 * header mandatory for an import (428 without it); a dry run never needs it.
 *
 * <p>An inconsistent or malformed document is not handled here: the existing {@link ApiExceptionAdvice} renders the
 * library's {@code OntologyException} as a 422 report, and {@link OntologyApiExceptionAdvice} renders the conditions this
 * controller adds.
 *
 * <p>Scopes every call to {@link TenantId#DEFAULT} and {@link Principal#ANONYMOUS}, the same thin-shim idiom {@link
 * TypesController} and {@link ObjectsController} follow: no inbound identity provider is wired up yet.
 */
@RestController
public class OntologyController {

    private static final String DRY_RUN = "dryrun";

    private final OntologyAdministration ontologyAdministration;
    private final OntologyImports ontologyImports;
    private final boolean requireIfMatch;

    /**
     * @param ontologyAdministration the use case the export runs through; must not be {@code null}
     * @param ontologyImports the compare-and-import and dry-run use cases; must not be {@code null}
     * @param requireIfMatch whether an import without an {@code If-Match} header is refused with 428
     * @throws NullPointerException if either use case is {@code null}
     */
    public OntologyController(
            OntologyAdministration ontologyAdministration,
            OntologyImports ontologyImports,
            @Value("${sequeless.ontology.require-if-match:false}") boolean requireIfMatch) {
        this.ontologyAdministration =
                Objects.requireNonNull(ontologyAdministration, "ontologyAdministration must not be null");
        this.ontologyImports = Objects.requireNonNull(ontologyImports, "ontologyImports must not be null");
        this.requireIfMatch = requireIfMatch;
    }

    /**
     * @param turtle the replacement ontology, as raw Turtle text
     * @param mode {@code dryRun} to check the document without adopting it, or absent to import it
     * @param ifMatch the version the caller last read, quoted as an {@code ETag}, {@code *} for no check, or absent
     * @return 200 with the outcome; an import also carries the new {@code ETag}
     */
    @Operation(summary = "Replace the ontology with a new Turtle document, or check it with mode=dryRun")
    @ApiResponse(
            responseCode = "200",
            description = "The import was accepted, or the dry run would be accepted (no ETag then)")
    @ApiResponse(
            responseCode = "400",
            description = "An If-Match value that is not a version, or an unknown mode",
            content = @Content(schema = @Schema(implementation = org.springframework.http.ProblemDetail.class)))
    @ApiResponse(
            responseCode = "409",
            description = "The If-Match version is not the current one",
            content = @Content(schema = @Schema(implementation = org.springframework.http.ProblemDetail.class)))
    @ApiResponse(
            responseCode = "422",
            description = "The document is malformed or the resulting ontology is inconsistent",
            content = @Content(schema = @Schema(implementation = OntologyReportResponse.class)))
    @ApiResponse(
            responseCode = "428",
            description = "No If-Match header, and the server requires one",
            content = @Content(schema = @Schema(implementation = org.springframework.http.ProblemDetail.class)))
    @PostMapping(path = "/ontology", consumes = "text/turtle")
    public ResponseEntity<OntologyImportResponse> importOntology(
            @RequestBody String turtle,
            @Parameter(description = "dryRun to check the document without adopting it")
                    @RequestParam(name = "mode", required = false)
                    String mode,
            @Parameter(description = "The version the caller last read, as an ETag")
                    @RequestHeader(name = "If-Match", required = false)
                    String ifMatch) {
        Scope scope = currentScope();
        if (mode != null) {
            if (!DRY_RUN.equalsIgnoreCase(mode)) {
                throw new InvalidOntologyRequestException(
                        "Unknown mode '" + mode + "': the only accepted mode is dryRun");
            }
            ImportReport report = ontologyImports.validateTurtle(scope, turtle);
            if (!report.accepted()) {
                throw new OntologyException(report.report());
            }
            return ResponseEntity.ok(OntologyImportResponse.from(report, true));
        }
        ImportResult result = ontologyImports.importTurtle(scope, turtle, expectedVersion(ifMatch));
        return ResponseEntity.ok()
                .eTag(Long.toString(result.version()))
                .body(OntologyImportResponse.from(result.report(), false));
    }

    /**
     * @return the currently loaded ontology, serialised as Turtle, with the Ontology version as its {@code ETag}
     */
    @Operation(summary = "Export the current ontology as Turtle")
    @ApiResponse(
            responseCode = "200",
            description = "The current ontology",
            content = @Content(mediaType = "text/turtle", schema = @Schema(implementation = String.class)))
    @GetMapping(path = "/ontology", produces = "text/turtle")
    public ResponseEntity<String> exportOntology() {
        Scope scope = currentScope();
        long version = ontologyImports.currentVersion(scope);
        OntologyDocument document = ontologyAdministration.export(scope);
        return ResponseEntity.ok().eTag(Long.toString(version)).body(document.content());
    }

    /**
     * Resolves the version an import expects from the {@code If-Match} header.
     *
     * @param ifMatch the header value, or {@code null} if absent
     * @return the expected version, or empty when the import makes no check
     */
    private OptionalLong expectedVersion(String ifMatch) {
        if (ifMatch == null) {
            if (requireIfMatch) {
                throw new OntologyPreconditionRequiredException();
            }
            return OptionalLong.empty();
        }
        String value = stripQuotes(ifMatch);
        if ("*".equals(value)) {
            return OptionalLong.empty();
        }
        try {
            return OptionalLong.of(Long.parseLong(value));
        } catch (NumberFormatException exception) {
            throw new InvalidOntologyRequestException("If-Match must be a version number, such as \"7\"");
        }
    }

    private static String stripQuotes(String value) {
        String trimmed = value.trim();
        if (trimmed.length() >= 2 && trimmed.startsWith("\"") && trimmed.endsWith("\"")) {
            return trimmed.substring(1, trimmed.length() - 1);
        }
        return trimmed;
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
