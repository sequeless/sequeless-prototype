package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.sequeless.app.expression.BadRequestException;
import org.sequeless.app.expression.TransitionNotFoundException;
import org.sequeless.expression.api.ExpressionException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

/**
 * Unit-tests {@link ExpressionErrorAdvice}'s three exception-to-HTTP mappings directly against a plain instance, as
 * {@code ApiExceptionAdviceTest} does. No servlet container and no mocking library are used.
 */
class ExpressionErrorAdviceTest {

    private final ExpressionErrorAdvice advice = new ExpressionErrorAdvice();

    @Test
    void expressionExceptionMapsTo422InvalidExpression() {
        ProblemDetail detail = advice.handleExpression(new ExpressionException("divide by zero"));

        assertThat(detail.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY.value());
        assertThat(detail.getType()).isEqualTo(URI.create("https://sequeless.dev/problems/invalid-expression"));
        assertThat(detail.getTitle()).isEqualTo("Invalid expression");
        assertThat(detail.getProperties().get("errors"))
                .isEqualTo(List.of(new ExpressionErrorAdvice.ExpressionError("divide by zero", null, null)));
    }

    @Test
    void notFoundMapsTo404TransitionNotFound() {
        ProblemDetail detail = advice.handleTransitionNotFound(
                new TransitionNotFoundException("No transition named 'launch' on type 'Project'"));

        assertThat(detail.getStatus()).isEqualTo(HttpStatus.NOT_FOUND.value());
        assertThat(detail.getType()).isEqualTo(URI.create("https://sequeless.dev/problems/transition-not-found"));
        assertThat(detail.getTitle()).isEqualTo("Transition not found");
        assertThat(detail.getDetail()).contains("launch");
    }

    @Test
    void badRequestMapsTo400() {
        ProblemDetail detail = advice.handleBadRequest(new BadRequestException("Unknown state 'Archived'"));

        assertThat(detail.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST.value());
        assertThat(detail.getType()).isEqualTo(URI.create("https://sequeless.dev/problems/bad-request"));
        assertThat(detail.getDetail()).isEqualTo("Unknown state 'Archived'");
    }
}
