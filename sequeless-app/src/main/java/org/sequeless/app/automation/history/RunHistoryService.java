package org.sequeless.app.automation.history;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ReferenceLabelResolver;
import org.sequeless.app.query.StateNames;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.object.PageResult;
import org.sequeless.store.spi.AutomationHistory;
import org.sequeless.store.spi.RunOutcome;
import org.sequeless.store.spi.RunQuery;
import org.sequeless.store.spi.RunRecord;

/**
 * Lists the runs of one type's state machine, newest first. Each run carries the transition of the current definition
 * with its name, and the label of its object.
 *
 * <p>A run whose transition name the current definition no longer has keeps its name, and its transition is empty. A
 * failure row may lack the object, the transition, the states and the principal; those members stay empty.
 */
public final class RunHistoryService {

    private final AutomationHistory history;
    private final MetaModelService metaModelService;
    private final ReferenceLabelResolver labels;

    /**
     * @param history the released history port the runs are read from; must not be {@code null}
     * @param metaModelService the source of the current behaviour and schema; must not be {@code null}
     * @param labels the resolver of the objects' display labels; must not be {@code null}
     */
    public RunHistoryService(
            AutomationHistory history, MetaModelService metaModelService, ReferenceLabelResolver labels) {
        this.history = Objects.requireNonNull(history, "history must not be null");
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.labels = Objects.requireNonNull(labels, "labels must not be null");
    }

    /**
     * One run, with the current definition's transition and the object's label.
     *
     * @param record the run as the history port returned it
     * @param transition the transition of the current definition with the run's transition name, or empty
     * @param objectLabel the object's display label, or empty when the run has no object or its type has no label
     * @param fromState the short name of the state the object left, or empty
     * @param toState the short name of the state the object entered, or empty
     */
    public record Run(
            RunRecord record,
            Optional<Transition> transition,
            Optional<String> objectLabel,
            Optional<String> fromState,
            Optional<String> toState) {}

    /**
     * The filters and the page of a runs request. The caller has already checked the page and the size.
     *
     * @param transitionName the transition name a run must have, or empty for any
     * @param outcome the outcome a run must have, or empty for any
     * @param objectId the object a run must belong to, or empty for any
     * @param page the 0-based page number
     * @param size the page size
     */
    public record Filter(
            Optional<String> transitionName,
            Optional<RunOutcome> outcome,
            Optional<ObjectId> objectId,
            int page,
            int size) {}

    /**
     * @param scope the tenant and principal the reads are made on behalf of; must not be {@code null}
     * @param typeIri the IRI of the type whose runs are listed; must not be {@code null}
     * @param filter the filters and the page; must not be {@code null}
     * @return the matching page; empty when the type has no state machine
     */
    public PageResult<Run> runs(Scope scope, String typeIri, Filter filter) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(typeIri, "typeIri must not be null");
        Objects.requireNonNull(filter, "filter must not be null");
        Optional<StateMachineDefinition> machine = StateNames.machineOf(metaModelService.behaviour(scope), typeIri);
        if (machine.isEmpty()) {
            return new PageResult<>(List.of(), filter.page(), filter.size(), 0);
        }
        RunQuery query = new RunQuery(
                typeIri,
                Optional.of(machine.get().iri()),
                filter.objectId(),
                filter.transitionName(),
                filter.outcome(),
                new Page(filter.page(), filter.size()));
        PageResult<RunRecord> result = history.runs(scope, query);
        // A failure without a transition name never matches a transition filter, whatever the port returns.
        List<RunRecord> records = result.items().stream()
                .filter(record -> filter.transitionName().isEmpty()
                        || filter.transitionName().equals(record.transitionName()))
                .toList();
        Map<ObjectId, ReferenceLabelResolver.Resolved> resolved = resolveLabels(scope, records);
        List<Run> runs = records.stream()
                .map(record -> new Run(
                        record,
                        record.transitionName().flatMap(name -> transitionNamed(machine.get(), name)),
                        record.objectId().flatMap(id -> labelOf(resolved, id)),
                        record.fromStateIri().map(StateNames::nameOf),
                        record.toStateIri().map(StateNames::nameOf)))
                .toList();
        return new PageResult<>(runs, result.number(), result.size(), result.totalItems());
    }

    private Map<ObjectId, ReferenceLabelResolver.Resolved> resolveLabels(Scope scope, List<RunRecord> records) {
        Set<ObjectId> ids = new LinkedHashSet<>();
        records.forEach(record -> record.objectId().ifPresent(ids::add));
        if (ids.isEmpty()) {
            return Map.of();
        }
        return labels.resolve(scope, metaModelService.schema(scope), ids);
    }

    private static Optional<String> labelOf(Map<ObjectId, ReferenceLabelResolver.Resolved> resolved, ObjectId id) {
        return Optional.ofNullable(resolved.get(id)).flatMap(ReferenceLabelResolver.Resolved::label);
    }

    private static Optional<Transition> transitionNamed(StateMachineDefinition machine, String name) {
        return machine.transitions().stream()
                .filter(transition -> transition.name().equals(name))
                .findFirst();
    }
}
