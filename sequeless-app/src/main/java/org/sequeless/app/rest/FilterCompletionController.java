package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Objects;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.filter.FilterCompletion;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves {@code GET /objects/{type}/filter-completion}: the suggestions for the next token of a filter-language expression.
 * The literal segment wins over {@link ObjectsController}'s {@code /objects/{type}/{id}}.
 */
@RestController
public class FilterCompletionController {

    private final ObjectQueryService objectQueryService;

    /**
     * @param objectQueryService the use case this controller delegates to; must not be {@code null}
     * @throws NullPointerException if {@code objectQueryService} is {@code null}
     */
    public FilterCompletionController(ObjectQueryService objectQueryService) {
        this.objectQueryService = Objects.requireNonNull(objectQueryService, "objectQueryService must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param expression the expression text, possibly partial; defaults to empty
     * @param cursor the cursor's offset in {@code expression}; defaults to the text's length and is clamped to it
     * @param limit the most suggestions to return; defaults to 20 and is clamped to 1 to 50
     * @return the completion, rendered as {@link FilterCompletionResponse}
     */
    @Operation(summary = "Suggest the next token of a filter-language expression")
    @ApiResponse(responseCode = "200", description = "The suggestions and the text's state")
    @ApiResponse(
            responseCode = "400",
            description = "The expression is longer than 2000 characters",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}/filter-completion")
    public FilterCompletionResponse complete(
            @PathVariable("type") String type,
            @Parameter(description = "The expression text, possibly partial")
                    @RequestParam(name = "expression", defaultValue = "")
                    String expression,
            @Parameter(description = "The cursor's offset in expression; defaults to its length")
                    @RequestParam(name = "cursor", required = false)
                    Integer cursor,
            @Parameter(description = "The most suggestions to return; 1 to 50, default 20")
                    @RequestParam(name = "limit", defaultValue = "20")
                    int limit) {
        int at = cursor == null ? expression.length() : cursor;
        FilterCompletion completion = objectQueryService.completeFilter(
                new Scope(TenantId.DEFAULT, Principal.ANONYMOUS), type, expression, at, Math.clamp(limit, 1, 50));
        return FilterCompletionResponse.from(completion);
    }
}
