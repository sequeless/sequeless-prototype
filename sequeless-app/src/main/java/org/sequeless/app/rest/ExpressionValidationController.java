package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Objects;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.expression.ExpressionChecker;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.store.core.api.TypeDescription;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes {@link ExpressionChecker} over HTTP: {@code POST /types/{type}/expressions/validate}. It reports syntax
 * diagnostics and the property names the type does not have. It never evaluates the expression.
 */
@RestController
public class ExpressionValidationController {

    private final MetaModelService metaModelService;
    private final ExpressionChecker expressionChecker;

    /**
     * @param metaModelService the use case that resolves the type; must not be {@code null}
     * @param expressionChecker the use case that checks the expression; must not be {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public ExpressionValidationController(MetaModelService metaModelService, ExpressionChecker expressionChecker) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.expressionChecker = Objects.requireNonNull(expressionChecker, "expressionChecker must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param request the expression to check; {@code null} when the request has no body, which is refused as blank
     * @return 200 with the diagnostics and the unknown properties
     */
    @Operation(summary = "Check an expression for syntax errors and for property names its type does not have")
    @ApiResponse(
            responseCode = "200",
            description = "The diagnostics and the unknown property names; valid is false only for an ERROR")
    @ApiResponse(
            responseCode = "400",
            description = "A blank expression, or one longer than 2000 characters",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping("/types/{type}/expressions/validate")
    public ExpressionValidationResponse validate(
            @PathVariable("type") String type, @RequestBody(required = false) ExpressionValidationRequest request) {
        TypeDescription description = metaModelService.describeType(currentScope(), type);
        String expression = request == null ? null : request.expression();
        return ExpressionValidationResponse.from(expressionChecker.check(description.type(), expression));
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
