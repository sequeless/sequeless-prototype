package org.sequeless.app.automation.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.automation.history.AutomationSummaryService.StateTally;
import org.sequeless.app.automation.history.AutomationSummaryService.Summary;
import org.sequeless.app.automation.history.AutomationSummaryService.TransitionTally;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.TimerTrigger;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.spi.object.Audit;
import org.sequeless.spi.object.TypeRef;
import org.sequeless.spi.query.FacetBucket;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.spi.AutomationHistory;
import org.sequeless.store.spi.RunCounts;

class AutomationSummaryServiceTest {

    private static final Scope SCOPE = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    private static final String TYPE = "http://example.org/ex#Project";
    private static final String MACHINE = "http://example.org/ex#ProjectLifecycle";
    private static final String DRAFT = "http://example.org/states/Draft";
    private static final String ACTIVE = "http://example.org/states/Active";
    private static final String CLOSED = "http://example.org/states/Closed";
    private static final Duration AFTER = Duration.ofHours(72);
    private static final Instant NOW = Instant.parse("2026-12-07T00:00:00Z");
    private static final Instant DRAFT_CREATED = Instant.parse("2026-11-01T00:00:00Z");

    private static final StateMachineDefinition MACHINE_DEFINITION = new StateMachineDefinition(
            MACHINE,
            List.of(new State(DRAFT, "Draft", 1), new State(ACTIVE, "Active", 2), new State(CLOSED, "Closed", 3)),
            new State(DRAFT, "Draft", 1),
            List.of(
                    new Transition(
                            "activate",
                            DRAFT,
                            ACTIVE,
                            new UserActionTrigger(),
                            Optional.empty(),
                            Optional.empty(),
                            Optional.empty()),
                    new Transition(
                            "expireHold",
                            DRAFT,
                            CLOSED,
                            new TimerTrigger(AFTER),
                            Optional.empty(),
                            Optional.empty(),
                            Optional.empty())));

    private final AutomationHistory history = mock(AutomationHistory.class);
    private final MetaModelService metaModelService = mock(MetaModelService.class);
    private final FakeObjects objects = new FakeObjects();
    private AutomationSummaryService service;

    @BeforeEach
    void setUp() {
        when(metaModelService.behaviour(SCOPE))
                .thenReturn(new Behaviour(new OntologyVersion(1), Map.of(TYPE, MACHINE_DEFINITION), Map.of()));
        service = new AutomationSummaryService(history, metaModelService, objects, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void countsObjectsPerStateInMachineOrder() {
        objects.stateCounts.put("Active", 3L);
        objects.stateCounts.put("Draft", 1L);

        Summary summary = service.summary(SCOPE, TYPE, 30);

        assertThat(summary.states())
                .containsExactly(new StateTally("Draft", 1), new StateTally("Active", 3), new StateTally("Closed", 0));
        assertThat(objects.facetRequests).containsExactly(List.of("state"));
    }

    @Test
    void waitingCountsOnlyTimerTransitions() {
        objects.inState.put(
                "Draft",
                List.of(
                        object(1, DRAFT_CREATED),
                        object(2, DRAFT_CREATED),
                        object(3, DRAFT_CREATED),
                        object(4, DRAFT_CREATED)));
        when(history.counts(eq(SCOPE), eq(TYPE), eq(Optional.of(MACHINE)), any()))
                .thenReturn(List.of(new RunCounts("expireHold", 4, 1)));

        Summary summary = service.summary(SCOPE, TYPE, 30);

        TransitionTally activate = transition(summary, "activate");
        assertThat(activate.trigger()).isEqualTo("USER_ACTION");
        assertThat(activate.waiting()).isZero();
        assertThat(activate.nextDueAt()).isEmpty();
        TransitionTally expireHold = transition(summary, "expireHold");
        assertThat(expireHold.trigger()).isEqualTo("TIMER");
        assertThat(expireHold.fired()).isEqualTo(4);
        assertThat(expireHold.failed()).isEqualTo(1);
        assertThat(expireHold.waiting()).isEqualTo(4);
        verify(history).counts(SCOPE, TYPE, Optional.of(MACHINE), NOW.minus(Duration.ofDays(30)));
    }

    @Test
    void nextDueIsEarliestEntryPlusAfter() {
        ObjectId first = object(1, DRAFT_CREATED).id();
        ObjectId second = object(2, DRAFT_CREATED).id();
        objects.inState.put("Draft", List.of(object(1, DRAFT_CREATED), object(2, DRAFT_CREATED)));
        when(history.lastEntered(eq(SCOPE), anyCollection(), eq(DRAFT)))
                .thenReturn(Map.of(
                        first, Instant.parse("2026-12-01T10:00:00Z"),
                        second, Instant.parse("2026-11-30T09:00:00Z")));

        TransitionTally expireHold = transition(service.summary(SCOPE, TYPE, 30), "expireHold");

        assertThat(expireHold.nextDueAt()).contains(Instant.parse("2026-12-03T09:00:00Z"));
    }

    @Test
    void usesCreationTimeWhenNoEntryIsRecorded() {
        ObjectView unentered = object(1, Instant.parse("2026-11-20T00:00:00Z"));
        ObjectView entered = object(2, DRAFT_CREATED);
        objects.inState.put("Draft", List.of(unentered, entered));
        when(history.lastEntered(eq(SCOPE), anyCollection(), eq(DRAFT)))
                .thenReturn(Map.of(entered.id(), Instant.parse("2026-12-01T10:00:00Z")));

        TransitionTally expireHold = transition(service.summary(SCOPE, TYPE, 30), "expireHold");

        assertThat(expireHold.nextDueAt())
                .contains(Instant.parse("2026-11-20T00:00:00Z").plus(AFTER));
    }

    @Test
    void scansAtMost500ObjectsForNextDue() {
        List<ObjectView> many = new ArrayList<>();
        for (int n = 1; n <= 600; n++) {
            many.add(object(n, DRAFT_CREATED));
        }
        objects.inState.put("Draft", many);

        service.summary(SCOPE, TYPE, 30);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Collection<ObjectId>> ids = ArgumentCaptor.forClass(Collection.class);
        verify(history).lastEntered(eq(SCOPE), ids.capture(), eq(DRAFT));
        assertThat(ids.getValue()).hasSize(500);
    }

    @Test
    void typeWithoutStateMachineGivesEmptySummary() {
        when(metaModelService.behaviour(SCOPE)).thenReturn(new Behaviour(new OntologyVersion(1), Map.of(), Map.of()));

        Summary summary = service.summary(SCOPE, TYPE, 30);

        assertThat(summary.states()).isEmpty();
        assertThat(summary.transitions()).isEmpty();
        verifyNoInteractions(history);
        assertThat(objects.facetRequests).isEmpty();
    }

    private static TransitionTally transition(Summary summary, String name) {
        return summary.transitions().stream()
                .filter(tally -> tally.name().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static ObjectView object(long number, Instant createdAt) {
        return new ObjectView(
                new ObjectId(new UUID(0L, number)),
                new TypeRef(TYPE),
                TenantId.DEFAULT,
                1L,
                Optional.of("Draft"),
                Map.of(),
                new Audit(createdAt, "anonymous", createdAt, "anonymous"),
                false);
    }

    /** A browse double: a facet request returns the state counts, and a state request returns the objects in that state. */
    private static final class FakeObjects implements AutomationSummaryService.ObjectBrowse {

        final Map<String, Long> stateCounts = new HashMap<>();
        final Map<String, List<ObjectView>> inState = new HashMap<>();
        final List<List<String>> facetRequests = new ArrayList<>();

        @Override
        public QueryResult browse(
                Scope scope, String typeIri, Optional<String> stateName, int size, List<String> facets) {
            if (!facets.isEmpty()) {
                facetRequests.add(facets);
                List<FacetBucket> buckets = stateCounts.entrySet().stream()
                        .map(entry -> new FacetBucket(entry.getKey(), entry.getValue(), null, null))
                        .toList();
                return new QueryResult(List.of(), 0, Map.of("state", buckets));
            }
            List<ObjectView> items =
                    stateName.map(name -> inState.getOrDefault(name, List.of())).orElse(List.of());
            return new QueryResult(items, items.size(), Map.of());
        }
    }
}
