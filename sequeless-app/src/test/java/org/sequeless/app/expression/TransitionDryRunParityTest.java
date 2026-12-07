package org.sequeless.app.expression;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.sequeless.app.expression.TransitionDryRun.Input;
import org.sequeless.app.expression.TransitionDryRun.Outcome;
import org.sequeless.expression.api.ExpressionPort;
import org.sequeless.expression.jexl.JexlExpressionPort;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.store.api.ObjectState;
import org.sequeless.store.core.statemachine.StateMachineInterpreter;
import org.sequeless.store.core.statemachine.TransitionAvailability;

/**
 * Proves that {@link TransitionDryRun} agrees with the released {@link StateMachineInterpreter} for every transition that
 * leaves the given state. The released interpreter lives in {@code org.sequeless.store.core}, which this test may
 * import, because test sources are not scanned by {@code ArchitectureTest}.
 *
 * <p>The wrong-state case is not compared here. The released interpreter returns nothing for a transition that does not
 * leave the given state. That answer belongs to the application. {@link TransitionDryRunTest} covers it.
 */
class TransitionDryRunParityTest {

    private static final String NS = "https://sequeless.dev/ns/ref#";
    private static final String TYPE_IRI = NS + "Project";
    private static final String MACHINE_IRI = NS + "ProjectLifecycle";
    private static final String DRAFT = NS + "Draft";
    private static final String ACTIVE = NS + "Active";
    private static final String AMOUNT_IRI = NS + "amount";
    private static final DisplayHints HINTS = DisplayHints.none();
    private static final TypeDefinition PROJECT = new TypeDefinition(
            TYPE_IRI,
            "Project",
            List.of(),
            List.of(new AttributeDefinition(
                    AMOUNT_IRI,
                    "Amount",
                    Cardinality.range(0, 1),
                    false,
                    false,
                    false,
                    false,
                    false,
                    HINTS,
                    Datatype.INTEGER)),
            HINTS,
            false);
    private static final ExpressionPort PORT = new JexlExpressionPort();
    private static final Scope SCOPE = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);

    @Test
    void leavingTransitionsAgreeWithTheReleasedInterpreterForEveryGuardOutcome() {
        assertAgreement(Map.of("amount", 5), Map.of(new PropertyRef(AMOUNT_IRI), Value.integer(5)));
    }

    private static void assertAgreement(Map<String, Object> rawProperties, Map<PropertyRef, Value> properties) {
        StateMachineDefinition machine = machine();
        Behaviour behaviour = new Behaviour(new OntologyVersion(1), Map.of(TYPE_IRI, machine), Map.of());
        ObjectState state = new ObjectState(TYPE_IRI, Optional.of(DRAFT), properties);

        Map<String, TransitionAvailability> released = new StateMachineInterpreter(PORT)
                .availableTransitions(SCOPE, behaviour, state).stream()
                        .collect(Collectors.toMap(TransitionAvailability::name, Function.identity()));

        assertThat(released.keySet()).containsExactlyInAnyOrder("free", "allowed", "blocked");
        for (Map.Entry<String, TransitionAvailability> entry : released.entrySet()) {
            Outcome ours = new TransitionDryRun(PORT)
                    .run(
                            PROJECT,
                            Optional.of(machine),
                            new Automation(new OntologyVersion(1), Map.of()),
                            SCOPE.principal().id(),
                            entry.getKey(),
                            new Input(null, rawProperties, null));
            assertThat(ours.available())
                    .as("available of %s", entry.getKey())
                    .isEqualTo(entry.getValue().available());
            assertThat(ours.reason())
                    .as("reason of %s", entry.getKey())
                    .isEqualTo(entry.getValue().reason().orElse(null));
        }
    }

    private static StateMachineDefinition machine() {
        return new StateMachineDefinition(
                MACHINE_IRI,
                List.of(new State(DRAFT, "Draft", 0), new State(ACTIVE, "Active", 1)),
                new State(DRAFT, "Draft", 0),
                List.of(
                        transition("free", DRAFT, ACTIVE, Optional.empty(), Optional.empty()),
                        transition("allowed", DRAFT, ACTIVE, Optional.of("self.amount > 3"), Optional.empty()),
                        transition(
                                "blocked",
                                DRAFT,
                                ACTIVE,
                                Optional.of("self.amount > 10"),
                                Optional.of("Amount must exceed 10")),
                        transition("reopen", ACTIVE, DRAFT, Optional.empty(), Optional.empty())));
    }

    private static Transition transition(
            String name, String from, String to, Optional<String> guard, Optional<String> guardMessage) {
        return new Transition(name, from, to, new UserActionTrigger(), guard, guardMessage, Optional.empty());
    }
}
