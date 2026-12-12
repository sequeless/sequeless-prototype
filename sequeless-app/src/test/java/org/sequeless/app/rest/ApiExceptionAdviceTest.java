package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.app.query.filter.FilterProblem;
import org.sequeless.app.query.filter.InvalidFilterException;
import org.sequeless.ontology.api.OntologyException;
import org.sequeless.ontology.api.OntologyIssue;
import org.sequeless.ontology.api.OntologyReport;
import org.sequeless.ontology.api.Severity;
import org.sequeless.store.api.AccessDecision;
import org.sequeless.store.core.AuthorizationException;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.api.TransitionNotAvailableException;
import org.sequeless.store.core.api.TypeNotFoundException;
import org.sequeless.store.core.api.UnknownSignalException;
import org.sequeless.store.spi.Violation;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

/**
 * Unit-tests {@link ApiExceptionAdvice}'s three exception-to-HTTP mappings directly against a
 * plain, hand-constructed {@link ApiExceptionAdvice} instance — no {@code @SpringBootTest}, no
 * {@code MockMvc}, and therefore no Jena on this test's path at all: the class under test has no
 * dependencies of its own to wire up, so calling its {@code @ExceptionHandler} methods exactly as
 * Spring's exception-resolution machinery would is enough to prove the mapping, without paying for
 * a servlet container or an ontology load. No mocking library is used anywhere in this codebase;
 * every exception here is a real instance built from real collaborator types.
 */
class ApiExceptionAdviceTest {

    private final ApiExceptionAdvice advice = new ApiExceptionAdvice();

    @Test
    void ontologyExceptionMapsTo422WithReport() {
        OntologyReport report = new OntologyReport(
                false,
                List.of(new OntologyIssue(
                        Severity.ERROR,
                        Optional.of("https://sequeless.org/ns/ref#Cyborg"),
                        "ex:Cyborg is both a Machine and a Person, which are disjoint")));

        ResponseEntity<OntologyReportResponse> response = advice.handleOntologyException(new OntologyException(report));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().consistent()).isFalse();
        assertThat(response.getBody().issues()).hasSize(1);
        assertThat(response.getBody().issues().get(0).subjectIri()).isEqualTo("https://sequeless.org/ns/ref#Cyborg");
    }

    @Test
    void typeNotFoundExceptionMapsTo404WithMessage() {
        ResponseEntity<ErrorResponse> response = advice.handleTypeNotFound(new TypeNotFoundException("NoSuchType"));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(response.getBody()).isEqualTo(new ErrorResponse("No type found for 'NoSuchType'"));
    }

    @Test
    void authorizationExceptionMapsTo403WithReason() {
        ResponseEntity<ErrorResponse> response =
                advice.handleAuthorizationException(new AuthorizationException(AccessDecision.deny("no ADMIN role")));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getBody()).isEqualTo(new ErrorResponse("no ADMIN role"));
    }

    @Test
    void releasedInvalidQueryExceptionMapsTo400WithTheCoreProblemTypeAndViolations() {
        ProblemDetail released = advice.handleReleasedInvalidQuery(
                new org.sequeless.query.api.InvalidQueryException(List.of("sort on 'title' is not sortable")));
        ProblemDetail core = advice.handleInvalidQuery(new InvalidQueryException(
                List.of(new Violation("https://sequeless.org/ns/ref#title", "sort on 'title' is not sortable"))));

        assertThat(released.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());
        assertThat(released.getStatus()).isEqualTo(core.getStatus());
        assertThat(released.getType()).isEqualTo(URI.create("https://sequeless.org/problems/invalid-query"));
        assertThat(released.getType()).isEqualTo(core.getType());
        assertThat(released.getProperties())
                .containsEntry(
                        "violations", List.of(new ViolationResponse(null, null, "sort on 'title' is not sortable")));
    }

    @Test
    void transitionNotAvailableExceptionMapsTo409WithReasonAndTransitionName() {
        ProblemDetail detail = advice.handleTransitionNotAvailable(new TransitionNotAvailableException(
                "activate", "Project must have an owner before it can be activated"));

        assertThat(detail.getStatus()).isEqualTo(HttpStatus.CONFLICT.value());
        assertThat(detail.getDetail()).isEqualTo("Project must have an owner before it can be activated");
        assertThat(detail.getType()).isEqualTo(URI.create("https://sequeless.org/problems/transition-not-available"));
        assertThat(detail.getTitle()).isEqualTo("Transition not available");
        assertThat(detail.getProperties()).containsEntry("transitionName", "activate");
    }

    @Test
    void unknownSignalExceptionMapsTo400WithTypeIriAndSignalName() {
        ProblemDetail detail =
                advice.handleUnknownSignal(new UnknownSignalException("https://sequeless.org/ns/ref#Project", "bogus"));

        assertThat(detail.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());
        assertThat(detail.getDetail())
                .isEqualTo("No transition on type 'https://sequeless.org/ns/ref#Project' declares signal" + " 'bogus'");
        assertThat(detail.getType()).isEqualTo(URI.create("https://sequeless.org/problems/unknown-signal"));
        assertThat(detail.getTitle()).isEqualTo("Unknown signal");
        assertThat(detail.getProperties())
                .containsEntry("typeIri", "https://sequeless.org/ns/ref#Project")
                .containsEntry("signalName", "bogus");
    }

    @Test
    void invalidFilterMapsTo400WithErrorsArray() {
        ProblemDetail detail = advice.handleInvalidFilter(
                new InvalidFilterException(List.of(new FilterProblem("Unknown field path: 'foo'", 0, 1, 1, 3))));

        assertThat(detail.getStatus()).isEqualTo(400);
        assertThat(detail.getType()).isEqualTo(URI.create("https://sequeless.org/problems/invalid-filter"));
        assertThat(detail.getProperties().get("errors"))
                .isEqualTo(List.of(new FilterErrorResponse("Unknown field path: 'foo'", 0, 1, 1, 3)));
    }

    @Test
    void positionlessProblemKeepsNullNumbers() {
        ProblemDetail detail = advice.handleInvalidFilter(new InvalidFilterException(
                List.of(FilterProblem.positionless("Operator 'is like' is not permitted for field 'status'"))));

        assertThat(detail.getProperties().get("errors"))
                .isEqualTo(List.of(new FilterErrorResponse(
                        "Operator 'is like' is not permitted for field 'status'", null, null, null, null)));
    }
}
