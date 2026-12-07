package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Objects;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.expression.TransitionDryRun;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.spi.AutomationSource;
import org.sequeless.store.core.api.TypeDescription;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes {@link TransitionDryRun} over HTTP: {@code POST /types/{type}/transitions/{name}/dry-run}. The reply says what
 * the transition would do for a made-up object. Nothing is stored, fired, rendered or applied.
 *
 * <p>The type is resolved by {@link MetaModelService#describeType}, so an unknown type gives the usual 404 body. The
 * automation source is {@code @Lazy}, as {@link TypesController} documents.
 */
@RestController
public class TransitionDryRunController {

    private final MetaModelService metaModelService;
    private final TransitionDryRun transitionDryRun;
    private final AutomationSource automationSource;

    /**
     * @param metaModelService the use case that resolves the type; must not be {@code null}
     * @param transitionDryRun the use case that evaluates the transition; must not be {@code null}
     * @param automationSource the lazily resolved automation read port that supplies the Side effects; must not be
     *     {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public TransitionDryRunController(
            MetaModelService metaModelService,
            TransitionDryRun transitionDryRun,
            @Lazy AutomationSource automationSource) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.transitionDryRun = Objects.requireNonNull(transitionDryRun, "transitionDryRun must not be null");
        this.automationSource = Objects.requireNonNull(automationSource, "automationSource must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param name the transition's name
     * @param request the made-up object and the optional guard override; {@code null} when the request has no body,
     *     which means the same as {@code {}}
     * @return 200 with what the transition would do for the made-up object
     */
    @Operation(summary = "Preview what a transition would do for a made-up object, without storing or firing anything")
    @ApiResponse(
            responseCode = "200",
            description = "The transition's availability, its guard result and its unrendered actions")
    @ApiResponse(
            responseCode = "400",
            description = "An unknown state or property, a value that does not fit its property, or a guard that is"
                    + " blank or longer than 2000 characters",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type, or the type has no state machine or no transition of that name",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @PostMapping("/types/{type}/transitions/{name}/dry-run")
    public DryRunResponse dryRun(
            @PathVariable("type") String type,
            @PathVariable("name") String name,
            @RequestBody(required = false) DryRunRequest request) {
        Scope scope = currentScope();
        TypeDescription description = metaModelService.describeType(scope, type);
        Automation automation = automationSource.automation(TenantId.DEFAULT);
        DryRunRequest body = request == null ? new DryRunRequest(null, null, null) : request;
        TransitionDryRun.Outcome outcome = transitionDryRun.run(
                description.type(),
                description.stateMachine(),
                automation,
                scope.principal().id(),
                name,
                new TransitionDryRun.Input(body.state(), body.properties(), body.guard()));
        return DryRunResponse.from(outcome);
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
