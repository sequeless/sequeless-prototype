package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.automation.history.AutomationSummaryService;
import org.sequeless.app.automation.history.RunHistoryService;
import org.sequeless.automation.api.AutomationPort;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.spi.object.PageResult;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.spi.RunOutcome;
import org.sequeless.store.spi.RunRecord;
import org.sequeless.store.spi.Violation;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Inbound REST adapter for the automation run history. It serves the runs of one type and the summary of its
 * state machine.
 *
 * <p>The type is resolved through {@link MetaModelService#describeType}, so an unknown type gives 404. The controller
 * checks the request parameters and throws {@link InvalidQueryException} for a bad one, which the advice renders as 400.
 */
@RestController
public class AutomationRunsController {

    private static final int DEFAULT_SIZE = 20;
    private static final int MAX_SIZE = 100;
    private static final int MIN_DAYS = 1;
    private static final int MAX_DAYS = 365;

    private final MetaModelService metaModelService;
    private final RunHistoryService runHistoryService;
    private final AutomationSummaryService automationSummaryService;
    private final ObjectProvider<AutomationPort> automationPort;

    /**
     * @param metaModelService the use case that resolves the type and reads the current behaviour; must not be {@code
     *     null}
     * @param runHistoryService the use case that lists the runs; must not be {@code null}
     * @param automationSummaryService the use case that counts the state machine; must not be {@code null}
     * @param automationPort the automation adapter, if one is configured; must not be {@code null}
     */
    public AutomationRunsController(
            MetaModelService metaModelService,
            RunHistoryService runHistoryService,
            AutomationSummaryService automationSummaryService,
            ObjectProvider<AutomationPort> automationPort) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.runHistoryService = Objects.requireNonNull(runHistoryService, "runHistoryService must not be null");
        this.automationSummaryService =
                Objects.requireNonNull(automationSummaryService, "automationSummaryService must not be null");
        this.automationPort = Objects.requireNonNull(automationPort, "automationPort must not be null");
    }

    /**
     * @param type the type's short name or full IRI
     * @param page the 0-based page number; a value below 0 becomes 0
     * @param size the page size; a value below 1 becomes 20 and a value above 100 becomes 100
     * @param outcome {@code FIRED} or {@code FAILED}, or {@code null} for both
     * @param transition the transition name, or {@code null} for every transition
     * @param objectId the id of the object, or {@code null} for every object
     * @return the matching page of runs, newest first
     */
    @Operation(summary = "List the automation runs of a type, newest first, with optional filters")
    @ApiResponse(responseCode = "200", description = "The requested page of runs")
    @ApiResponse(
            responseCode = "400",
            description = "An outcome other than FIRED or FAILED, or an objectId that is not a UUID",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/automation/{type}/runs")
    public RunPageResponse runs(
            @PathVariable("type") String type,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            @RequestParam(name = "outcome", required = false) String outcome,
            @RequestParam(name = "transition", required = false) String transition,
            @RequestParam(name = "objectId", required = false) String objectId) {
        Scope scope = currentScope();
        String typeIri = metaModelService.describeType(scope, type).type().iri();
        List<Violation> violations = new ArrayList<>();
        Optional<RunOutcome> outcomeFilter = parseOutcome(outcome, violations);
        Optional<ObjectId> objectFilter = parseObjectId(objectId, violations);
        if (!violations.isEmpty()) {
            throw new InvalidQueryException(violations);
        }
        int effectiveSize = size < 1 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        RunHistoryService.Filter filter = new RunHistoryService.Filter(
                Optional.ofNullable(transition).filter(name -> !name.isBlank()),
                outcomeFilter,
                objectFilter,
                Math.max(page, 0),
                effectiveSize);
        PageResult<RunHistoryService.Run> result = runHistoryService.runs(scope, typeIri, filter);
        List<RunResponse> items = result.items().stream()
                .map(AutomationRunsController::toRunResponse)
                .toList();
        return new RunPageResponse(
                items, result.number(), result.size(), result.totalItems(), result.totalPages(), Map.of());
    }

    /**
     * @param type the type's short name or full IRI
     * @param days the length of the window in days, from 1 to 365; defaults to 30
     * @return the summary of the type's state machine
     */
    @Operation(summary = "Summarise the automation of a type: objects per state, and each transition's runs and timers")
    @ApiResponse(responseCode = "200", description = "The summary of the type's state machine")
    @ApiResponse(
            responseCode = "400",
            description = "A days value outside 1 to 365",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(
            responseCode = "404",
            description = "No such type",
            content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
    @GetMapping("/automation/{type}/summary")
    public AutomationSummaryResponse summary(
            @PathVariable("type") String type, @RequestParam(name = "days", defaultValue = "30") int days) {
        Scope scope = currentScope();
        String typeIri = metaModelService.describeType(scope, type).type().iri();
        if (days < MIN_DAYS || days > MAX_DAYS) {
            throw new InvalidQueryException(List.of(new Violation("days", "must be between 1 and 365")));
        }
        AutomationSummaryService.Summary summary = automationSummaryService.summary(scope, typeIri, days);
        List<AutomationSummaryResponse.StateCount> states = summary.states().stream()
                .map(state -> new AutomationSummaryResponse.StateCount(state.state(), state.objects()))
                .toList();
        List<AutomationSummaryResponse.TransitionCount> transitions = summary.transitions().stream()
                .map(transition -> new AutomationSummaryResponse.TransitionCount(
                        transition.name(),
                        transition.trigger(),
                        transition.fired(),
                        transition.failed(),
                        transition.waiting(),
                        transition.nextDueAt().orElse(null)))
                .toList();
        boolean running = automationPort.getIfAvailable() != null;
        return new AutomationSummaryResponse(running, states, transitions, true);
    }

    private static RunResponse toRunResponse(RunHistoryService.Run run) {
        RunRecord record = run.record();
        boolean failed = record.outcome() == RunOutcome.FAILED;
        Optional<Transition> transition = run.transition();
        return new RunResponse(
                (failed ? "failed:" : "fired:") + record.id(),
                record.occurredAt(),
                record.outcome().name(),
                record.transitionName().orElse(null),
                transition.map(TypeResponseMapper::transitionLabel).orElse(null),
                transition.map(found -> found.trigger().kind().name()).orElse(null),
                record.objectId().map(id -> id.value().toString()).orElse(null),
                run.objectLabel().orElse(null),
                run.fromState().orElse(null),
                run.toState().orElse(null),
                record.principalId().orElse(null),
                failed ? record.cause().orElse(null) : null);
    }

    private static Optional<RunOutcome> parseOutcome(String text, List<Violation> violations) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        Optional<RunOutcome> outcome = Arrays.stream(RunOutcome.values())
                .filter(candidate -> candidate.name().equals(text))
                .findFirst();
        if (outcome.isEmpty()) {
            violations.add(new Violation("outcome", "must be FIRED or FAILED"));
        }
        return outcome;
    }

    private static Optional<ObjectId> parseObjectId(String text, List<Violation> violations) {
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(new ObjectId(UUID.fromString(text)));
        } catch (IllegalArgumentException malformed) {
            violations.add(new Violation("objectId", "must be a UUID"));
            return Optional.empty();
        }
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
