package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.List;
import java.util.Objects;
import org.sequeless.app.query.suggest.ValueSuggestions;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves value suggestions for a property and the bounds of an ordered property. Both endpoints are read-only and send
 * no {@code ETag}.
 *
 * <p>Every method scopes its call to {@link TenantId#DEFAULT} and {@link Principal#ANONYMOUS}, as {@link ObjectsController}
 * does.
 */
@RestController
public class ObjectSuggestionsController {

    private final ValueSuggestions valueSuggestions;

    /**
     * @param valueSuggestions the use case both endpoints delegate to; must not be {@code null}
     * @throws NullPointerException if {@code valueSuggestions} is {@code null}
     */
    public ObjectSuggestionsController(ValueSuggestions valueSuggestions) {
        this.valueSuggestions = Objects.requireNonNull(valueSuggestions, "valueSuggestions must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param property the property's short name or full IRI
     * @param q the text typed so far, matched as a case-insensitive prefix; {@code null} or blank for no prefix
     * @param limit the most suggestions to return; values above 50 are capped at 50
     * @return 200 with the suggested values
     */
    @Operation(summary = "Suggest values of a property for a filter prefix")
    @ApiResponse(responseCode = "200", description = "The suggested values")
    @ApiResponse(
            responseCode = "400",
            description = "An unknown, relationship, multi-valued or not materialised property",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}/properties/{property}/suggestions")
    public SuggestionsResponse suggestions(
            @PathVariable("type") String type,
            @PathVariable("property") String property,
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "limit", defaultValue = "10") int limit) {
        return toResponse(valueSuggestions.suggest(currentScope(), type, property, q, limit));
    }

    /**
     * @param type the type's short name or full IRI
     * @param property the property's short name or full IRI
     * @return 200 with the smallest and largest value; both are {@code null} when no object has a value
     */
    @Operation(summary = "Smallest and largest value of an ordered property, for a range control")
    @ApiResponse(responseCode = "200", description = "The smallest and largest value")
    @ApiResponse(
            responseCode = "400",
            description = "A property that is not a filterable and sortable integer, decimal, date or date-time",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}/properties/{property}/range")
    public RangeResponse range(@PathVariable("type") String type, @PathVariable("property") String property) {
        ValueSuggestions.RangeResult result = valueSuggestions.range(currentScope(), type, property);
        return new RangeResponse(result.property(), result.min(), result.max(), result.approximate());
    }

    private static SuggestionsResponse toResponse(ValueSuggestions.SuggestionResult result) {
        List<SuggestionsResponse.Item> items = result.items().stream()
                .map(item -> new SuggestionsResponse.Item(item.value(), item.label(), item.count()))
                .toList();
        return new SuggestionsResponse(result.property(), result.approximate(), items);
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
