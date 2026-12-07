package org.sequeless.app.rest;

import java.net.URI;
import java.util.List;
import org.sequeless.app.expression.BadRequestException;
import org.sequeless.app.expression.TransitionNotFoundException;
import org.sequeless.expression.api.ExpressionException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Renders the expression and dry-run failures of the endpoints that evaluate guards as problems. It covers the
 * {@link ObjectsController} transition and signal endpoints, which run guards, and the two endpoints of this unit.
 *
 * <p>A guard that fails at run time gives 422 {@code invalid-expression} with an {@code errors} array. The positions in
 * that array are {@code null}, because {@link ExpressionException} carries no position. {@link ApiExceptionAdvice}
 * still handles the type-not-found and authorization failures of these endpoints.
 */
@RestControllerAdvice(
        assignableTypes = {
            ObjectsController.class,
            TransitionDryRunController.class,
            ExpressionValidationController.class
        })
public class ExpressionErrorAdvice {

    /**
     * @param exception the failure a guard threw while it ran; must not be {@code null}
     * @return 422 with a {@link ProblemDetail} whose {@code errors} array carries the message and {@code null}
     *     positions
     */
    @ExceptionHandler(ExpressionException.class)
    public ProblemDetail handleExpression(ExpressionException exception) {
        ProblemDetail detail =
                ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, exception.getMessage());
        detail.setType(URI.create("https://sequeless.dev/problems/invalid-expression"));
        detail.setTitle("Invalid expression");
        detail.setProperty("errors", List.of(new ExpressionError(exception.getMessage(), null, null)));
        return detail;
    }

    /**
     * @param exception the missing transition, or the type without a state machine; must not be {@code null}
     * @return 404 with a {@link ProblemDetail} of type {@code transition-not-found}
     */
    @ExceptionHandler(TransitionNotFoundException.class)
    public ProblemDetail handleTransitionNotFound(TransitionNotFoundException exception) {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, exception.getMessage());
        detail.setType(URI.create("https://sequeless.dev/problems/transition-not-found"));
        detail.setTitle("Transition not found");
        return detail;
    }

    /**
     * @param exception the request the server cannot accept; must not be {@code null}
     * @return 400 with a {@link ProblemDetail} of type {@code bad-request}
     */
    @ExceptionHandler(BadRequestException.class)
    public ProblemDetail handleBadRequest(BadRequestException exception) {
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
        detail.setType(URI.create("https://sequeless.dev/problems/bad-request"));
        detail.setTitle("Bad request");
        return detail;
    }

    /**
     * One entry of the {@code errors} array of an {@code invalid-expression} problem.
     *
     * @param message the failure's message
     * @param line the 1-based line, or {@code null} when unknown
     * @param column the 1-based column, or {@code null} when unknown
     */
    public record ExpressionError(String message, Integer line, Integer column) {}
}
