package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Objects;
import java.util.UUID;
import org.sequeless.app.query.related.ObjectNeighbourhood;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves the neighbourhood of one object: its outgoing relationships and the relationships that point at it, each with
 * a total and a few items. The endpoint is read-only and sends no {@code ETag}.
 *
 * <p>Scopes its call to {@link TenantId#DEFAULT} and {@link Principal#ANONYMOUS}, as {@link ObjectsController} does.
 */
@RestController
public class ObjectNeighbourhoodController {

    private final ObjectNeighbourhood neighbourhood;

    /**
     * @param neighbourhood the use case the endpoint delegates to; must not be {@code null}
     * @throws NullPointerException if {@code neighbourhood} is {@code null}
     */
    public ObjectNeighbourhoodController(ObjectNeighbourhood neighbourhood) {
        this.neighbourhood = Objects.requireNonNull(neighbourhood, "neighbourhood must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param id the object's id
     * @param limit the most items per group; values below 1 act as 1, and values above 50 are capped at 50
     * @param depth the neighbourhood depth; only 1 is accepted
     * @return 200 with the object, its outgoing groups and its incoming groups
     */
    @Operation(summary = "The objects an object relates to, in both directions, with counts and a few items each")
    @ApiResponse(responseCode = "200", description = "The neighbourhood of the object")
    @ApiResponse(
            responseCode = "400",
            description = "A depth other than 1",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or no such object",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/objects/{type}/{id}/neighbourhood")
    public NeighbourhoodResponse neighbourhood(
            @PathVariable("type") String type,
            @PathVariable("id") UUID id,
            @RequestParam(name = "limit", defaultValue = "12") int limit,
            @RequestParam(name = "depth", defaultValue = "1") int depth) {
        Scope scope = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
        return NeighbourhoodResponse.from(neighbourhood.of(scope, type, new ObjectId(id), limit, depth));
    }
}
