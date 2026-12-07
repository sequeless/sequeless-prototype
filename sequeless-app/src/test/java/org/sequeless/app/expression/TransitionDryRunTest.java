package org.sequeless.app.expression;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.app.expression.TransitionDryRun.Input;
import org.sequeless.app.expression.TransitionDryRun.Outcome;
import org.sequeless.expression.api.ExpressionPort;
import org.sequeless.expression.jexl.JexlExpressionPort;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.api.LogAction;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.automation.api.WebhookAction;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Unit-tests {@link TransitionDryRun} against the real JEXL adapter. No Spring context is started, and no mocking
 * library is used.
 */
class TransitionDryRunTest {

    private static final String NS = "https://sequeless.dev/ns/ref#";
    private static final String MACHINE_IRI = NS + "ProjectLifecycle";
    private static final String DRAFT = NS + "Draft";
    private static final String ACTIVE = NS + "Active";
    private static final DisplayHints HINTS = DisplayHints.none();
    private static final AttributeDefinition AMOUNT = new AttributeDefinition(
            NS + "amount",
            "Amount",
            Cardinality.range(0, 1),
            false,
            false,
            false,
            false,
            false,
            HINTS,
            Datatype.INTEGER);
    private static final RelationshipDefinition OWNER = new RelationshipDefinition(
            NS + "owner",
            "Owner",
            Cardinality.range(0, 1),
            false,
            false,
            false,
            false,
            false,
            HINTS,
            NS + "Person",
            Optional.empty(),
            false);
    private static final TypeDefinition PROJECT =
            new TypeDefinition(NS + "Project", "Project", List.of(), List.of(AMOUNT, OWNER), HINTS, false);
    private static final Automation AUTOMATION = new Automation(
            new OntologyVersion(1),
            Map.of(
                    new TransitionRef(MACHINE_IRI, DRAFT, "activate"),
                    List.of(
                            new LogAction("Project started"),
                            new WebhookAction("https://example.org/hooks/started", "POST", Optional.empty()))));
    private static final ExpressionPort PORT = new JexlExpressionPort();

    @Test
    void noGuardIsAvailableFromTheFromState() {
        Outcome outcome = dryRun(machine(activate(Optional.empty(), Optional.empty())), new Input(null, null, null));

        assertThat(outcome.available()).isTrue();
        assertThat(outcome.reason()).isNull();
        assertThat(outcome.guardExpression()).isNull();
        assertThat(outcome.guardResult()).isNull();
        assertThat(outcome.guardError()).isNull();
    }

    @Test
    void trueGuardIsAvailable() {
        Outcome outcome = dryRun(
                machine(activate(Optional.of("self.amount > 3"), Optional.empty())),
                new Input(null, Map.of("amount", 5), null));

        assertThat(outcome.available()).isTrue();
        assertThat(outcome.guardResult()).isTrue();
        assertThat(outcome.reason()).isNull();
    }

    @Test
    void falseGuardUsesGuardMessage() {
        Outcome outcome = dryRun(
                machine(activate(Optional.of("self.amount > 3"), Optional.of("Amount must exceed 3"))),
                new Input(null, Map.of("amount", 1), null));

        assertThat(outcome.available()).isFalse();
        assertThat(outcome.guardResult()).isFalse();
        assertThat(outcome.reason()).isEqualTo("Amount must exceed 3");
    }

    @Test
    void stateMismatchIsUnavailableWithTheAppsOwnReason() {
        Outcome outcome =
                dryRun(machine(activate(Optional.empty(), Optional.empty())), new Input("Active", null, null));

        assertThat(outcome.available()).isFalse();
        assertThat(outcome.reason()).isEqualTo("Transition 'activate' leaves state 'Draft', not 'Active'");
    }

    @Test
    void overrideReplacesStoredGuard() {
        StateMachineDefinition stored = machine(activate(Optional.of("self.amount > 10"), Optional.of("Too small")));

        Outcome outcome = dryRun(stored, new Input(null, Map.of("amount", 5), "self.amount > 3"));

        assertThat(outcome.available()).isTrue();
        assertThat(outcome.guardExpression()).isEqualTo("self.amount > 3");
        assertThat(outcome.guardResult()).isTrue();
    }

    @Test
    void syntaxErrorIsReportedInGuardErrorWithPosition() {
        Outcome outcome =
                dryRun(machine(activate(Optional.empty(), Optional.empty())), new Input(null, null, "self.amount >"));

        assertThat(outcome.available()).isFalse();
        assertThat(outcome.guardResult()).isNull();
        assertThat(outcome.guardError()).isNotNull();
        assertThat(outcome.guardError().message()).isNotBlank();
        assertThat(outcome.guardError().line()).isEqualTo(1);
        assertThat(outcome.guardError().column()).isPositive();
        assertThat(outcome.reason()).startsWith("Guard could not be evaluated: ");
    }

    @Test
    void runtimeFailureIsReportedWithoutPosition() {
        Outcome outcome = dryRun(machine(activate(Optional.empty(), Optional.empty())), new Input(null, null, "1 / 0"));

        assertThat(outcome.available()).isFalse();
        assertThat(outcome.guardResult()).isNull();
        assertThat(outcome.guardError()).isNotNull();
        assertThat(outcome.guardError().message()).isNotBlank();
        assertThat(outcome.guardError().line()).isZero();
        assertThat(outcome.guardError().column()).isZero();
        assertThat(outcome.reason())
                .isEqualTo(
                        "Guard could not be evaluated: " + outcome.guardError().message());
    }

    @Test
    void nonBooleanResultIsFalse() {
        Outcome outcome = dryRun(
                machine(activate(Optional.of("self.amount + 1"), Optional.empty())),
                new Input(null, Map.of("amount", 5), null));

        assertThat(outcome.available()).isFalse();
        assertThat(outcome.guardResult()).isFalse();
        assertThat(outcome.guardError()).isNull();
        assertThat(outcome.reason()).isEqualTo("Guard for transition 'activate' was not satisfied");
    }

    @Test
    void actionsAreReturnedAndNeverRun() {
        Outcome outcome = dryRun(machine(activate(Optional.empty(), Optional.empty())), new Input(null, null, null));

        assertThat(outcome.actions()).isEqualTo(AUTOMATION.actions(new TransitionRef(MACHINE_IRI, DRAFT, "activate")));
        assertThat(outcome.actions()).hasSize(2);
        assertThat(outcome.actions().get(0)).isInstanceOf(LogAction.class);
        assertThat(outcome.actions().get(1)).isInstanceOf(WebhookAction.class);
    }

    @Test
    void rejectsUnknownState() {
        StateMachineDefinition machine = machine(activate(Optional.empty(), Optional.empty()));

        assertThatThrownBy(() -> dryRun(machine, new Input("Archived", null, null)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Archived");
    }

    @Test
    void rejectsUnknownProperty() {
        StateMachineDefinition machine = machine(activate(Optional.empty(), Optional.empty()));

        assertThatThrownBy(() -> dryRun(machine, new Input(null, Map.of("colour", "red"), null)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("colour");
    }

    @Test
    void rejectsValueThatDoesNotFitTheDatatype() {
        StateMachineDefinition machine = machine(activate(Optional.empty(), Optional.empty()));

        assertThatThrownBy(() -> dryRun(machine, new Input(null, Map.of("amount", "five"), null)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("amount");
    }

    @Test
    void rejectsOverrideLongerThan2000() {
        StateMachineDefinition machine = machine(activate(Optional.empty(), Optional.empty()));
        String tooLong = "a".repeat(2001);

        assertThatThrownBy(() -> dryRun(machine, new Input(null, null, tooLong)))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("2000");
    }

    private static Transition activate(Optional<String> guard, Optional<String> guardMessage) {
        return new Transition(
                "activate", DRAFT, ACTIVE, new UserActionTrigger(), guard, guardMessage, Optional.empty());
    }

    private static StateMachineDefinition machine(Transition... transitions) {
        return new StateMachineDefinition(
                MACHINE_IRI,
                List.of(new State(DRAFT, "Draft", 0), new State(ACTIVE, "Active", 1)),
                new State(DRAFT, "Draft", 0),
                List.of(transitions));
    }

    private static Outcome dryRun(StateMachineDefinition machine, Input input) {
        return new TransitionDryRun(PORT)
                .run(PROJECT, Optional.of(machine), AUTOMATION, Principal.ANONYMOUS.id(), "activate", input);
    }
}
