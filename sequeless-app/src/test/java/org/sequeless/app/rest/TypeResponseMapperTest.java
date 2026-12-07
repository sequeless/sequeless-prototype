package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;
import org.sequeless.filter.api.FieldFilter;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.api.LogAction;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.AggregateFunction;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.store.core.api.TypeDescription;

/**
 * Unit-tests the rollup summary that {@link TypeResponseMapper#toDetail} renders for a rollup with an
 * {@code is in} filter. The bridge gives such a criterion a list value, so its summary shows the value
 * as a bracketed list, not as a scalar.
 */
class TypeResponseMapperTest {

    private static final String NS = "https://sequeless.org/vocab/sq";
    private static final String TASK_IRI = NS + "#Task";
    private static final String PROJECT_IRI = NS + "#Project";
    private static final String STATUS_IRI = NS + "#status";
    private static final String BELONGS_TO_PROJECT_IRI = NS + "#belongsToProject";
    private static final String OPEN_TASK_COUNT_IRI = NS + "#openTaskCount";

    private static final AttributeDefinition STATUS = new AttributeDefinition(
            STATUS_IRI,
            "status",
            new Cardinality(0, OptionalInt.of(1)),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING);

    private static final AttributeDefinition OPEN_TASK_COUNT = new AttributeDefinition(
            OPEN_TASK_COUNT_IRI,
            "openTaskCount",
            new Cardinality(0, OptionalInt.of(1)),
            false,
            false,
            false,
            true,
            false,
            DisplayHints.none(),
            Datatype.INTEGER);

    private static final TypeDefinition TASK =
            new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(STATUS), DisplayHints.none(), false);

    private static final TypeDefinition PROJECT =
            new TypeDefinition(PROJECT_IRI, "Project", List.of(), List.of(OPEN_TASK_COUNT), DisplayHints.none(), false);

    private static final Schema SCHEMA =
            new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(TASK, PROJECT));

    private static final String MACHINE_IRI = NS + "#ProjectLifecycle";
    private static final String DRAFT_IRI = NS + "#Draft";
    private static final String ACTIVE_IRI = NS + "#Active";
    private static final String ON_HOLD_IRI = NS + "#OnHold";
    private static final String OWNER_GUARD = "self.owner != null";
    private static final String OWNER_GUARD_MESSAGE = "Project must have an owner before it can be activated";

    private static final StateMachineDefinition LIFECYCLE = new StateMachineDefinition(
            MACHINE_IRI,
            List.of(
                    new State(DRAFT_IRI, "Draft", 1),
                    new State(ACTIVE_IRI, "Active", 2),
                    new State(ON_HOLD_IRI, "On Hold", 3)),
            new State(DRAFT_IRI, "Draft", 1),
            List.of(
                    new Transition(
                            "activate",
                            DRAFT_IRI,
                            ACTIVE_IRI,
                            new UserActionTrigger(),
                            Optional.of(OWNER_GUARD),
                            Optional.of(OWNER_GUARD_MESSAGE)),
                    new Transition(
                            "hold",
                            ACTIVE_IRI,
                            ON_HOLD_IRI,
                            new UserActionTrigger(),
                            Optional.empty(),
                            Optional.empty())));

    @Test
    void rollupSummaryRendersAnInCriterionValueAsAList() {
        FieldFilter statusIn = new FieldFilter(
                STATUS_IRI, "is in", JsonNodeFactory.instance.arrayNode().add("x"));
        RollupRule openTaskCount = new RollupRule(
                TASK_IRI,
                BELONGS_TO_PROJECT_IRI,
                AggregateFunction.COUNT,
                Optional.empty(),
                Optional.of(statusIn),
                true);
        Map<String, DerivationRule> derivations = Map.of(OPEN_TASK_COUNT_IRI, openTaskCount);
        TypeDescription description = new TypeDescription(PROJECT, Optional.empty(), derivations, SCHEMA);

        TypeDetailResponse detail = TypeResponseMapper.toDetail(description, SCHEMA);

        AttributePropertyResponse property =
                (AttributePropertyResponse) detail.properties().get(0);
        assertThat(property.derivation().summary()).isEqualTo("count(Task via belongsToProject where status in ['x'])");
    }

    @Test
    void transitionSummaryCarriesGuardGuardMessageAndActions() {
        List<Action> activateActions = List.of(new LogAction("Closed ${self.title}"));
        Automation automation = new Automation(
                new OntologyVersion(1), Map.of(new TransitionRef(MACHINE_IRI, DRAFT_IRI, "activate"), activateActions));

        TransitionSummaryResponse activate =
                transitionNamed(TypeResponseMapper.toDetail(lifecycleDescription(), SCHEMA, automation), "activate");

        assertThat(activate.hasGuard()).isTrue();
        assertThat(activate.guard()).isEqualTo(OWNER_GUARD);
        assertThat(activate.guardMessage()).isEqualTo(OWNER_GUARD_MESSAGE);
        assertThat(activate.actions()).containsExactly(new ActionResponse.Log("LOG", "Closed ${self.title}"));
    }

    @Test
    void transitionWithoutActionsHasAnEmptyActionsArray() {
        Automation none = new Automation(new OntologyVersion(1), Map.of());

        TransitionSummaryResponse hold =
                transitionNamed(TypeResponseMapper.toDetail(lifecycleDescription(), SCHEMA, none), "hold");

        assertThat(hold.hasGuard()).isFalse();
        assertThat(hold.guard()).isNull();
        assertThat(hold.guardMessage()).isNull();
        assertThat(hold.actions()).isEmpty();
    }

    @Test
    void twoArgumentToDetailGivesEmptyActionsForEveryTransition() {
        TypeDetailResponse detail = TypeResponseMapper.toDetail(lifecycleDescription(), SCHEMA);

        assertThat(detail.stateMachine().transitions())
                .allSatisfy(transition -> assertThat(transition.actions()).isEmpty());
        assertThat(transitionNamed(detail, "activate").guard()).isEqualTo(OWNER_GUARD);
    }

    @Test
    void transitionLabelUsesSqLabelWhenPresent() {
        Transition labelled = transition("activate", Optional.of("Start the project"));

        assertThat(TypeResponseMapper.transitionLabel(labelled)).isEqualTo("Start the project");
    }

    @Test
    void transitionLabelFallsBackToHumanisedName() {
        Transition sevenArgumentUnlabelled = transition("activate", Optional.empty());
        Transition sixArgument = new Transition(
                "autoClose", DRAFT_IRI, ACTIVE_IRI, new UserActionTrigger(), Optional.empty(), Optional.empty());

        assertThat(TypeResponseMapper.transitionLabel(sevenArgumentUnlabelled)).isEqualTo("Activate");
        assertThat(TypeResponseMapper.transitionLabel(sixArgument)).isEqualTo("Auto Close");
    }

    @Test
    void blankSqLabelFallsBackToHumanisedName() {
        // The released Transition constructor refuses a blank label, so this one is a stub.
        Transition blank = mock(Transition.class);
        when(blank.name()).thenReturn("autoClose");
        when(blank.label()).thenReturn(Optional.of("   "));

        assertThat(TypeResponseMapper.transitionLabel(blank)).isEqualTo("Auto Close");
    }

    @Test
    void humaniseHandlesCamelCaseUnderscoresAndAcronyms() {
        assertThat(TypeResponseMapper.transitionLabel(transition("activate", Optional.empty())))
                .isEqualTo("Activate");
        assertThat(TypeResponseMapper.transitionLabel(transition("autoClose", Optional.empty())))
                .isEqualTo("Auto Close");
        assertThat(TypeResponseMapper.transitionLabel(transition("expire_hold", Optional.empty())))
                .isEqualTo("Expire Hold");
        assertThat(TypeResponseMapper.transitionLabel(transition("SLAReview", Optional.empty())))
                .isEqualTo("SLA Review");
        assertThat(TypeResponseMapper.transitionLabel(transition("mark2Done", Optional.empty())))
                .isEqualTo("Mark2 Done");
    }

    private static Transition transition(String name, Optional<String> label) {
        return new Transition(
                name, DRAFT_IRI, ACTIVE_IRI, new UserActionTrigger(), Optional.empty(), Optional.empty(), label);
    }

    private static TypeDescription lifecycleDescription() {
        return new TypeDescription(PROJECT, Optional.of(LIFECYCLE), Map.of(), SCHEMA);
    }

    private static TransitionSummaryResponse transitionNamed(TypeDetailResponse detail, String name) {
        return detail.stateMachine().transitions().stream()
                .filter(transition -> transition.name().equals(name))
                .findFirst()
                .orElseThrow();
    }
}
