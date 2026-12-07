package org.sequeless.app.automation.history;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.StateNames;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.TimerTrigger;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.spi.query.FacetBucket;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.spi.AutomationHistory;
import org.sequeless.store.spi.RunCounts;

/**
 * Counts one type's state machine. It gives the objects in each state. It gives each transition its fired and failed
 * runs in a window of days. For a timer, it also gives the waiting objects and the next instant one is due.
 *
 * <p>The numbers are derived when the request is made. Nothing reads a scheduler. A timer's waiting count is the exact
 * total of objects in its source state. Its next due instant scans at most {@link #SCAN_LIMIT} of those objects.
 */
public final class AutomationSummaryService {

    /** The most objects per state that the next-due scan reads, the same limit the history port applies to its ids. */
    static final int SCAN_LIMIT = 500;

    /** The browse of one type's objects. The host builds it over the query use case, so this package stays free of the store core. */
    @FunctionalInterface
    public interface ObjectBrowse {

        /**
         * @param scope the tenant and principal the browse is made on behalf of
         * @param typeIri the IRI of the browsed type
         * @param stateName the short name of the state the objects must be in, or empty for every state
         * @param size the page size; the total is exact whatever the size
         * @param facets the facets to count, by field name; {@code "state"} counts the objects per state
         * @return the matching page, with its facet buckets and its total
         */
        QueryResult browse(Scope scope, String typeIri, Optional<String> stateName, int size, List<String> facets);
    }

    /**
     * The summary of one type.
     *
     * @param states every state of the machine, in machine order
     * @param transitions every transition of the machine, in machine order
     */
    public record Summary(List<StateTally> states, List<TransitionTally> transitions) {}

    /**
     * The objects in one state.
     *
     * @param state the state's short name
     * @param objects the exact number of objects in the state
     */
    public record StateTally(String state, long objects) {}

    /**
     * The runs of one transition in the window, and its waiting objects when it is a timer.
     *
     * @param name the transition name
     * @param trigger the trigger kind of the current definition, such as {@code TIMER}
     * @param fired the fired runs in the window
     * @param failed the failed runs in the window
     * @param waiting the objects now in the transition's source state for a timer; zero otherwise
     * @param nextDueAt the earliest instant a waiting object is due, or empty when none is waiting or the trigger is not a
     *     timer
     */
    public record TransitionTally(
            String name, String trigger, long fired, long failed, long waiting, Optional<Instant> nextDueAt) {}

    private final AutomationHistory history;
    private final MetaModelService metaModelService;
    private final ObjectBrowse objects;
    private final Clock clock;

    /**
     * @param history the released history port the run counts are read from; must not be {@code null}
     * @param metaModelService the source of the current behaviour; must not be {@code null}
     * @param objects the browse of the type's objects; must not be {@code null}
     * @param clock the clock that sets the start of the window; must not be {@code null}
     */
    public AutomationSummaryService(
            AutomationHistory history, MetaModelService metaModelService, ObjectBrowse objects, Clock clock) {
        this.history = Objects.requireNonNull(history, "history must not be null");
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.objects = Objects.requireNonNull(objects, "objects must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    /**
     * @param scope the tenant and principal the reads are made on behalf of; must not be {@code null}
     * @param typeIri the IRI of the type to summarise; must not be {@code null}
     * @param days the length of the window in days, from 1 to 365
     * @return the summary; empty lists when the type has no state machine
     */
    public Summary summary(Scope scope, String typeIri, int days) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(typeIri, "typeIri must not be null");
        Optional<StateMachineDefinition> machine = StateNames.machineOf(metaModelService.behaviour(scope), typeIri);
        if (machine.isEmpty()) {
            return new Summary(List.of(), List.of());
        }
        StateMachineDefinition definition = machine.get();
        Map<String, Long> objectsByState = objectsByState(scope, typeIri);
        List<StateTally> states = definition.states().stream()
                .map(state -> {
                    String name = StateNames.nameOf(state.iri());
                    return new StateTally(name, objectsByState.getOrDefault(name, 0L));
                })
                .toList();
        Instant since = clock.instant().minus(Duration.ofDays(days));
        Map<String, RunCounts> countsByName = new HashMap<>();
        for (RunCounts counts : history.counts(scope, typeIri, Optional.of(definition.iri()), since)) {
            countsByName.put(counts.transitionName(), counts);
        }
        List<TransitionTally> transitions = definition.transitions().stream()
                .map(transition -> transitionTally(scope, typeIri, transition, countsByName.get(transition.name())))
                .toList();
        return new Summary(states, transitions);
    }

    private Map<String, Long> objectsByState(Scope scope, String typeIri) {
        QueryResult result = objects.browse(scope, typeIri, Optional.empty(), 1, List.of(StateNames.FIELD_NAME));
        Map<String, Long> counts = new HashMap<>();
        for (FacetBucket bucket : result.facets().getOrDefault(StateNames.FIELD_NAME, List.of())) {
            counts.put(bucket.value(), bucket.count());
        }
        return counts;
    }

    private TransitionTally transitionTally(Scope scope, String typeIri, Transition transition, RunCounts counts) {
        long fired = counts == null ? 0 : counts.fired();
        long failed = counts == null ? 0 : counts.failed();
        String trigger = transition.trigger().kind().name();
        if (!(transition.trigger() instanceof TimerTrigger timer)) {
            return new TransitionTally(transition.name(), trigger, fired, failed, 0, Optional.empty());
        }
        QueryResult inSource = objects.browse(
                scope, typeIri, Optional.of(StateNames.nameOf(transition.fromStateIri())), SCAN_LIMIT, List.of());
        List<ObjectView> scanned = inSource.items().stream().limit(SCAN_LIMIT).toList();
        Optional<Instant> nextDue = nextDue(scope, transition.fromStateIri(), timer.after(), scanned);
        return new TransitionTally(transition.name(), trigger, fired, failed, inSource.total(), nextDue);
    }

    /**
     * The earliest of each object's entry into the state, or its creation when no entry is recorded, plus the timer's
     * delay.
     */
    private Optional<Instant> nextDue(Scope scope, String stateIri, Duration after, List<ObjectView> scanned) {
        if (scanned.isEmpty()) {
            return Optional.empty();
        }
        List<ObjectId> ids = scanned.stream().map(ObjectView::id).toList();
        Map<ObjectId, Instant> entered = history.lastEntered(scope, ids, stateIri);
        return scanned.stream()
                .map(view -> entered.getOrDefault(view.id(), view.audit().createdAt())
                        .plus(after))
                .min(Comparator.naturalOrder());
    }
}
