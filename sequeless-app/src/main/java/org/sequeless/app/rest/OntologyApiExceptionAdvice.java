package org.sequeless.app.rest;

import java.net.URI;
import org.sequeless.app.admin.StaleOntologyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Renders the failures of {@link OntologyController}'s conditional import as problem details: a stale version as 409
 * with the current version, a missing {@code If-Match} as 428, and a malformed request as 400. It applies to that
 * controller only, so no other endpoint changes its error shape.
 *
 * <p>An inconsistent or malformed document is not handled here: {@link ApiExceptionAdvice} already renders the library's
 * {@code OntologyException} as a 422 report.
 */
@RestControllerAdvice(assignableTypes = OntologyController.class)
public class OntologyApiExceptionAdvice {

    /**
     * @param exception the stale-version failure the import throws; must not be {@code null}
     * @return 409 with a problem carrying the current version
     */
    @ExceptionHandler(StaleOntologyException.class)
    public ProblemDetail handleStaleOntology(StaleOntologyException exception) {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, exception.getMessage());
        detail.setType(URI.create("https://sequeless.dev/problems/stale-ontology"));
        detail.setTitle("Stale ontology");
        detail.setProperty("currentVersion", exception.currentVersion());
        return detail;
    }

    /**
     * @param exception the missing-precondition failure the controller throws; must not be {@code null}
     * @return 428 with a problem
     */
    @ExceptionHandler(OntologyPreconditionRequiredException.class)
    public ProblemDetail handlePreconditionRequired(OntologyPreconditionRequiredException exception) {
        ProblemDetail detail =
                ProblemDetail.forStatusAndDetail(HttpStatus.PRECONDITION_REQUIRED, exception.getMessage());
        detail.setType(URI.create("https://sequeless.dev/problems/precondition-required"));
        detail.setTitle("Precondition required");
        return detail;
    }

    /**
     * @param exception the malformed-request failure the controller throws; must not be {@code null}
     * @return 400 with a problem
     */
    @ExceptionHandler(InvalidOntologyRequestException.class)
    public ProblemDetail handleInvalidRequest(InvalidOntologyRequestException exception) {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
        detail.setType(URI.create("https://sequeless.dev/problems/bad-request"));
        detail.setTitle("Invalid ontology request");
        return detail;
    }
}
