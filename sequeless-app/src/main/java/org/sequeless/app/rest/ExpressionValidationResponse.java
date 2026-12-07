package org.sequeless.app.rest;

import java.util.List;
import org.sequeless.app.expression.ExpressionChecker.ExpressionCheck;
import org.sequeless.expression.api.ExpressionDiagnostic;

/**
 * The body of an expression check's {@code 200} reply.
 *
 * @param valid {@code true} when no diagnostic has severity {@code ERROR}; unknown properties do not change it
 * @param diagnostics the syntax diagnostics, possibly empty
 * @param unknownProperties the {@code self} property names the type does not have, distinct, in order of first use
 */
public record ExpressionValidationResponse(
        boolean valid, List<Diagnostic> diagnostics, List<String> unknownProperties) {

    /**
     * Renders one expression check.
     *
     * @param check the check to render; must not be {@code null}
     * @return the response body
     */
    static ExpressionValidationResponse from(ExpressionCheck check) {
        return new ExpressionValidationResponse(
                check.valid(),
                check.diagnostics().stream().map(Diagnostic::from).toList(),
                check.unknownProperties());
    }

    /**
     * One syntax diagnostic. A position is {@code null} when the library reports {@code 0}.
     *
     * @param severity {@code ERROR} or {@code WARNING}
     * @param message the diagnostic's message
     * @param line the 1-based line, or {@code null} when unknown
     * @param column the 1-based column, or {@code null} when unknown
     * @param length the length of the offending text, or {@code null} when unknown
     */
    public record Diagnostic(String severity, String message, Integer line, Integer column, Integer length) {

        static Diagnostic from(ExpressionDiagnostic diagnostic) {
            return new Diagnostic(
                    diagnostic.severity().name(),
                    diagnostic.message(),
                    DryRunResponse.nullIfZero(diagnostic.line()),
                    DryRunResponse.nullIfZero(diagnostic.column()),
                    DryRunResponse.nullIfZero(diagnostic.length()));
        }
    }
}
