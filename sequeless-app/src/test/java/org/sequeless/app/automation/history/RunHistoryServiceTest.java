package org.sequeless.app.automation.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.automation.history.RunHistoryService.Filter;
import org.sequeless.app.automation.history.RunHistoryService.Run;
import org.sequeless.app.query.ReferenceLabelResolver;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.TriggerKind;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.object.PageResult;
import org.sequeless.store.spi.AutomationHistory;
import org.sequeless.store.spi.RunOutcome;
import org.sequeless.store.spi.RunQuery;
import org.sequeless.store.spi.RunRecord;

class RunHistoryServiceTest {

    private static final Scope SCOPE = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    private static final String TYPE = "http://example.org/ex#Project";
    private static final String MACHINE = "http://example.org/ex#ProjectLifecycle";
    private static final String DRAFT = "http://example.org/states/Draft";
    private static final String ACTIVE = "http://example.org/states/Active";
    private static final ObjectId OBJECT = new ObjectId(UUID.fromString("7f0c0000-0000-4000-8000-000000000001"));
    private static final Instant AT = Instant.parse("2026-12-01T10:15:30Z");

    private static final StateMachineDefinition MACHINE_DEFINITION = new StateMachineDefinition(
            MACHINE,
            List.of(new State(DRAFT, "Draft", 1), new State(ACTIVE, "Active", 2)),
            new State(DRAFT, "Draft", 1),
            List.of(new Transition(
                    "activate",
                    DRAFT,
                    ACTIVE,
                    new UserActionTrigger(),
                    Optional.empty(),
                    Optional.empty(),
                    Optional.empty())));
    private static final Behaviour BEHAVIOUR =
            new Behaviour(new OntologyVersion(1), Map.of(TYPE, MACHINE_DEFINITION), Map.of());

    private final AutomationHistory history = mock(AutomationHistory.class);
    private final MetaModelService metaModelService = mock(MetaModelService.class);
    private final ReferenceLabelResolver labels = mock(ReferenceLabelResolver.class);
    private RunHistoryService service;

    @BeforeEach
    void setUp() {
        when(metaModelService.behaviour(SCOPE)).thenReturn(BEHAVIOUR);
        when(labels.resolve(eq(SCOPE), any(), anyCollection()))
                .thenReturn(Map.of(
                        OBJECT,
                        new ReferenceLabelResolver.Resolved(OBJECT, Optional.of("Project"), Optional.of("Alpha"))));
        service = new RunHistoryService(history, metaModelService, labels);
    }

    @Test
    void mapsFiredRecordWithTriggerFromDefinition() {
        when(history.runs(eq(SCOPE), any()))
                .thenReturn(page(fired("42", Optional.of("activate"), Optional.of(OBJECT))));

        Run run = service.runs(SCOPE, TYPE, filter(Optional.empty(), Optional.empty(), Optional.empty()))
                .items()
                .get(0);

        assertThat(run.transition().orElseThrow().trigger().kind()).isEqualTo(TriggerKind.USER_ACTION);
        assertThat(run.objectLabel()).contains("Alpha");
    }

    @Test
    void mapsFailedRecordWithCauseAndNullObject() {
        RunRecord failure = new RunRecord(
                "9",
                AT,
                RunOutcome.FAILED,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.of("boom"));
        when(history.runs(eq(SCOPE), any())).thenReturn(page(failure));

        Run run = service.runs(SCOPE, TYPE, filter(Optional.empty(), Optional.empty(), Optional.empty()))
                .items()
                .get(0);

        assertThat(run.record().cause()).contains("boom");
        assertThat(run.transition()).isEmpty();
        assertThat(run.objectLabel()).isEmpty();
        assertThat(run.fromState()).isEmpty();
    }

    @Test
    void unknownTransitionHasNullTrigger() {
        when(history.runs(eq(SCOPE), any())).thenReturn(page(fired("42", Optional.of("gone"), Optional.of(OBJECT))));

        Run run = service.runs(SCOPE, TYPE, filter(Optional.empty(), Optional.empty(), Optional.empty()))
                .items()
                .get(0);

        assertThat(run.transition()).isEmpty();
        assertThat(run.record().transitionName()).contains("gone");
    }

    @Test
    void passesFiltersToTheQuery() {
        when(history.runs(eq(SCOPE), any())).thenReturn(page());

        service.runs(
                SCOPE,
                TYPE,
                new Filter(Optional.of("activate"), Optional.of(RunOutcome.FIRED), Optional.of(OBJECT), 2, 50));

        verify(history)
                .runs(
                        eq(SCOPE),
                        eq(new RunQuery(
                                TYPE,
                                Optional.of(MACHINE),
                                Optional.of(OBJECT),
                                Optional.of("activate"),
                                Optional.of(RunOutcome.FIRED),
                                new Page(2, 50))));
    }

    @Test
    void shortensStateIris() {
        when(history.runs(eq(SCOPE), any())).thenReturn(page(fired("42", Optional.of("activate"), Optional.empty())));

        Run run = service.runs(SCOPE, TYPE, filter(Optional.empty(), Optional.empty(), Optional.empty()))
                .items()
                .get(0);

        assertThat(run.fromState()).contains("Draft");
        assertThat(run.toState()).contains("Active");
    }

    @Test
    void transitionFilterExcludesFailuresWithoutATransitionName() {
        RunRecord failureWithoutTransition = new RunRecord(
                "9",
                AT,
                RunOutcome.FAILED,
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty(),
                Optional.of("timer broke"));
        when(history.runs(eq(SCOPE), any()))
                .thenReturn(new PageResult<>(
                        List.of(fired("42", Optional.of("activate"), Optional.of(OBJECT)), failureWithoutTransition),
                        0,
                        20,
                        2));

        PageResult<Run> result =
                service.runs(SCOPE, TYPE, filter(Optional.of("activate"), Optional.empty(), Optional.empty()));

        assertThat(result.items()).extracting(run -> run.record().id()).containsExactly("42");
    }

    private static Filter filter(
            Optional<String> transitionName, Optional<RunOutcome> outcome, Optional<ObjectId> objectId) {
        return new Filter(transitionName, outcome, objectId, 0, 20);
    }

    private static PageResult<RunRecord> page(RunRecord... records) {
        return new PageResult<>(List.of(records), 0, 20, records.length);
    }

    private static RunRecord fired(String id, Optional<String> transition, Optional<ObjectId> object) {
        return new RunRecord(
                id,
                AT,
                RunOutcome.FIRED,
                transition,
                object,
                Optional.of(TYPE),
                Optional.of(MACHINE),
                Optional.of(DRAFT),
                Optional.of(ACTIVE),
                Optional.of("anonymous"),
                Optional.empty());
    }
}
