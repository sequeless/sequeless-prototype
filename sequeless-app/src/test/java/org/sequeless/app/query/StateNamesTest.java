package org.sequeless.app.query;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.spi.query.FacetBucket;

class StateNamesTest {

    private static final String NS = "https://sequeless.dev/ns/state#";
    private static final String PROJECT = NS + "Project";
    private static final String DRAFT = NS + "Draft";
    private static final String ACTIVE = NS + "Active";
    private static final String ON_HOLD = NS + "OnHold";
    private static final String CLOSED = NS + "Closed";

    private static final State DRAFT_STATE = new State(DRAFT, "Draft", 1);
    private static final State ACTIVE_STATE = new State(ACTIVE, "Active", 2);
    private static final State ON_HOLD_STATE = new State(ON_HOLD, "On Hold", 3);
    private static final State CLOSED_STATE = new State(CLOSED, "Closed", 4);

    private static final StateMachineDefinition MACHINE = new StateMachineDefinition(
            PROJECT, List.of(ON_HOLD_STATE, DRAFT_STATE, CLOSED_STATE, ACTIVE_STATE), DRAFT_STATE, List.of());

    @Test
    void shortNameMatchesFirst() {
        // The short name "Draft" belongs to ex:Draft, whose label is "Closed"; the label "Draft" belongs to another
        // state. The short name must win.
        State labelledDraft = new State(NS + "Open", "Draft", 1);
        State named = new State(DRAFT, "Closed", 2);
        StateMachineDefinition machine =
                new StateMachineDefinition(PROJECT, List.of(labelledDraft, named), labelledDraft, List.of());

        assertThat(StateNames.iriOf(machine, "Draft")).contains(DRAFT);
    }

    @Test
    void labelMatchesIgnoringCase() {
        assertThat(StateNames.iriOf(MACHINE, "on hold")).contains(ON_HOLD);
        assertThat(StateNames.iriOf(MACHINE, "ON HOLD")).contains(ON_HOLD);
    }

    @Test
    void fullIriMatches() {
        assertThat(StateNames.iriOf(MACHINE, ON_HOLD)).contains(ON_HOLD);
    }

    @Test
    void unknownTokenIsEmpty() {
        assertThat(StateNames.iriOf(MACHINE, "Archived")).isEmpty();
        assertThat(StateNames.iriOf(MACHINE, "")).isEmpty();
    }

    @Test
    void namesAreInDisplayOrder() {
        assertThat(StateNames.names(MACHINE)).containsExactly("Draft", "Active", "OnHold", "Closed");
    }

    @Test
    void bucketsGetNameLabelAndKeepCount() {
        List<FacetBucket> buckets = StateNames.toBuckets(MACHINE, List.of(new FacetBucket(ON_HOLD, 4)));

        assertThat(buckets).containsExactly(new FacetBucket("OnHold", 4, null, "On Hold"));
    }

    @Test
    void unknownIriBucketKeepsNameWithoutLabel() {
        List<FacetBucket> buckets = StateNames.toBuckets(MACHINE, List.of(new FacetBucket(NS + "Zed", 2)));

        assertThat(buckets).containsExactly(new FacetBucket("Zed", 2, null, null));
    }

    @Test
    void nameOfUsesTheSameRuleAsObjectPropertyMapper() {
        assertThat(StateNames.nameOf(ON_HOLD)).isEqualTo("OnHold");
        assertThat(StateNames.nameOf("https://example.org/states/Done")).isEqualTo("Done");
        assertThat(StateNames.nameOf("Plain")).isEqualTo("Plain");
    }

    @Test
    void stateFieldIsRecognisedByItsName() {
        assertThat(StateNames.isStateField("state")).isTrue();
        assertThat(StateNames.isStateField("State")).isFalse();
        assertThat(StateNames.isStateField("status")).isFalse();
    }

    @Test
    void machineIsFoundOnlyForTheTypeItBelongsTo() {
        Behaviour behaviour = new Behaviour(new OntologyVersion(1), Map.of(PROJECT, MACHINE), Map.of());

        assertThat(StateNames.machineOf(behaviour, PROJECT)).contains(MACHINE);
        assertThat(StateNames.machineOf(behaviour, NS + "Task")).isEmpty();
    }
}
