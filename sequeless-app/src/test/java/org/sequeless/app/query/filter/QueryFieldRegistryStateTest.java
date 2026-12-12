package org.sequeless.app.query.filter;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;

class QueryFieldRegistryStateTest {

    private static final String NS = "https://sequeless.org/ns/lifecycle#";
    private static final String PROJECT_IRI = NS + "Project";
    private static final String TICKET_IRI = NS + "Ticket";
    private static final String TITLE_IRI = NS + "title";
    private static final String TICKET_STATE_IRI = NS + "state";
    private static final String LEDGER_IRI = NS + "Ledger";

    private static final AttributeDefinition LEDGER_STATE = new AttributeDefinition(
            NS + "state",
            "state",
            Cardinality.atMost(1),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING,
            false,
            true);

    private static final AttributeDefinition TITLE = new AttributeDefinition(
            TITLE_IRI,
            "title",
            Cardinality.range(1, 1),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING,
            true,
            true);
    /** A real property named {@code state}, on a type that also has a state machine. */
    private static final AttributeDefinition TICKET_STATE = new AttributeDefinition(
            TICKET_STATE_IRI,
            "state",
            Cardinality.atMost(1),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING,
            true,
            true);

    private static final TypeDefinition PROJECT = new TypeDefinition(
            PROJECT_IRI,
            "Project",
            List.of(),
            List.of(TITLE, FilterTestFixtures.ASSIGNED_TO),
            DisplayHints.none(),
            false);
    private static final TypeDefinition TICKET =
            new TypeDefinition(TICKET_IRI, "Ticket", List.of(), List.of(TICKET_STATE), DisplayHints.none(), false);
    private static final TypeDefinition PERSON = FilterTestFixtures.PERSON;
    /** A type with a machine whose real {@code state} property is not filterable. */
    private static final TypeDefinition LEDGER =
            new TypeDefinition(LEDGER_IRI, "Ledger", List.of(), List.of(LEDGER_STATE), DisplayHints.none(), false);

    private static final Schema SCHEMA = new Schema(
            new OntologyVersion(1),
            NS.substring(0, NS.length() - 1),
            Optional.empty(),
            Map.of(),
            List.of(PROJECT, TICKET, LEDGER, PERSON));

    private static final State DRAFT = new State(NS + "Draft", "Draft", 1);
    private static final State ACTIVE = new State(NS + "Active", "Active", 2);
    private static final StateMachineDefinition MACHINE =
            new StateMachineDefinition(NS + "Lifecycle", List.of(DRAFT, ACTIVE), DRAFT, List.of());

    /** Every type has a machine here, so each test isolates the rule it checks from the others. */
    private static final Behaviour BEHAVIOUR = new Behaviour(
            new OntologyVersion(1),
            Map.of(PROJECT_IRI, MACHINE, TICKET_IRI, MACHINE, LEDGER_IRI, MACHINE, PERSON.iri(), MACHINE),
            Map.of());

    @Test
    void registryHasStateForATypeWithAMachine() {
        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, PROJECT_IRI);

        assertThat(registry.find("state")).isPresent();
        assertThat(registry.find("state").get()).isInstanceOf(QueryFieldRegistry.State.class);
    }

    @Test
    void registryHasNoStateWithoutAMachine() {
        Behaviour withoutPersonMachine = new Behaviour(new OntologyVersion(1), Map.of(PROJECT_IRI, MACHINE), Map.of());

        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, withoutPersonMachine, PERSON.iri());

        assertThat(registry.find("state")).isEmpty();
    }

    @Test
    void stateFixedValuesAreTheNames() {
        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, PROJECT_IRI);

        assertThat(registry.find("state").get().fixedValues()).containsExactly("Draft", "Active");
    }

    @Test
    void stateHasTheFiveOperators() {
        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, PROJECT_IRI);

        assertThat(registry.permittedOperators("state"))
                .containsExactly("is", "is not", "is in", "exists", "does not exist");
    }

    @Test
    void stateIsNotOfferedThroughAPath() {
        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, PROJECT_IRI);

        assertThat(registry.find("assignedTo.state")).isEmpty();
    }

    @Test
    void aNonFilterablePropertyNamedStateStillWinsOverTheStateField() {
        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, LEDGER_IRI);

        assertThat(registry.find("state")).isEmpty();
    }

    @Test
    void propertyNamedStateWinsOverTheStateField() {
        QueryFieldRegistry registry = QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, TICKET_IRI);

        assertThat(registry.find("state").get()).isInstanceOf(QueryFieldRegistry.Direct.class);
        assertThat(registry.find("state").get().property().iri()).isEqualTo(TICKET_STATE_IRI);
    }
}
