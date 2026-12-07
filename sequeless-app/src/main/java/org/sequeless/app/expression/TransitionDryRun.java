package org.sequeless.app.expression;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.expression.api.ExpressionContext;
import org.sequeless.expression.api.ExpressionDiagnostic;
import org.sequeless.expression.api.ExpressionDiagnostic.Severity;
import org.sequeless.expression.api.ExpressionException;
import org.sequeless.expression.api.ExpressionPort;
import org.sequeless.kernel.values.BoolValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.PropertyRef;

/**
 * Says what a transition would do for a made-up object. A dry run stores nothing, fires nothing, renders no Template and
 * applies no Side effect. It returns the transition's Side effects unrendered, for the caller to show.
 *
 * <p>The run resolves the transition by name, and the state by short name. A transition name can occur more than once
 * with different from states. The run then prefers the one that leaves the given state, and otherwise takes the first.
 * It checks every property against the type, and then evaluates the guard. The guard is evaluated only after {@link
 * ExpressionPort#validate} reports no ERROR. A runtime failure is reported in the outcome, not thrown.
 *
 * <p>The availability rules match the released state machine interpreter, except for the wrong-state case, which the
 * interpreter does not report. A guard that returns anything but {@code true} is unavailable.
 */
public final class TransitionDryRun {

    private final ExpressionPort expressionPort;

    /**
     * @param expressionPort the port guards are validated and evaluated through; must not be {@code null}
     * @throws NullPointerException if {@code expressionPort} is {@code null}
     */
    public TransitionDryRun(ExpressionPort expressionPort) {
        this.expressionPort = Objects.requireNonNull(expressionPort, "expressionPort must not be null");
    }

    /**
     * @param type the type of the made-up object; must not be {@code null}
     * @param machine the type's state machine, or empty when the type has none; must not be {@code null}
     * @param automation the Side effects of every transition; must not be {@code null}
     * @param principalId the id of the principal the guard runs for; must not be {@code null}
     * @param transitionName the transition's name; must not be {@code null}
     * @param input the state, property values and guard override of the request; must not be {@code null}
     * @return the outcome of the dry run
     * @throws TransitionNotFoundException if the type has no state machine, or it declares no transition of that name
     * @throws BadRequestException if the state is unknown, a property is unknown or does not fit its datatype, or the
     *     guard override is blank or longer than {@link ExpressionChecker#MAX_LENGTH}
     */
    public Outcome run(
            TypeDefinition type,
            Optional<StateMachineDefinition> machine,
            Automation automation,
            String principalId,
            String transitionName,
            Input input) {
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(machine, "machine must not be null");
        Objects.requireNonNull(automation, "automation must not be null");
        Objects.requireNonNull(transitionName, "transitionName must not be null");
        Objects.requireNonNull(input, "input must not be null");
        String typeName = GuardContexts.shortName(type.iri());
        StateMachineDefinition stateMachine = machine.orElseThrow(
                () -> new TransitionNotFoundException("Type '" + typeName + "' has no state machine"));
        List<Transition> named = stateMachine.transitions().stream()
                .filter(transition -> transition.name().equals(transitionName))
                .toList();
        if (named.isEmpty()) {
            throw new TransitionNotFoundException(
                    "Type '" + typeName + "' has no transition named '" + transitionName + "'");
        }

        String stateIri = input.state() == null ? named.get(0).fromStateIri() : stateIri(stateMachine, input.state());
        Transition transition = named.stream()
                .filter(candidate -> candidate.fromStateIri().equals(stateIri))
                .findFirst()
                .orElse(named.get(0));
        String guardOverride = guardOverride(input.guard());
        String guard =
                guardOverride != null ? guardOverride : transition.guard().orElse(null);

        Map<PropertyRef, Value> properties = properties(type, input.properties());
        ExpressionContext context = GuardContexts.of(type, Optional.of(stateIri), properties, principalId);
        Evaluation evaluation = guard == null ? Evaluation.NONE : evaluate(guard, context);

        boolean stateMatches = transition.fromStateIri().equals(stateIri);
        boolean guardPassed = Boolean.TRUE.equals(evaluation.result());
        String reason;
        if (!stateMatches) {
            reason = "Transition '" + transition.name() + "' leaves state '"
                    + GuardContexts.shortName(transition.fromStateIri()) + "', not '"
                    + GuardContexts.shortName(stateIri) + "'";
        } else if (evaluation.error() != null) {
            reason = "Guard could not be evaluated: " + evaluation.error().message();
        } else if (guard != null && !guardPassed) {
            reason = guardOverride == null
                    ? transition.guardMessage().orElseGet(() -> defaultReason(transition))
                    : defaultReason(transition);
        } else {
            reason = null;
        }
        boolean available = stateMatches && (guard == null || guardPassed);

        List<Action> actions =
                automation.actions(new TransitionRef(stateMachine.iri(), transition.fromStateIri(), transition.name()));
        return new Outcome(transition, guard, evaluation.result(), evaluation.error(), available, reason, actions);
    }

    private static String stateIri(StateMachineDefinition machine, String shortName) {
        return machine.states().stream()
                .map(State::iri)
                .filter(iri -> GuardContexts.shortName(iri).equals(shortName))
                .findFirst()
                .orElseThrow(() -> new BadRequestException("Unknown state '" + shortName + "'"));
    }

    private static String guardOverride(String guard) {
        if (guard == null) {
            return null;
        }
        if (guard.isBlank()) {
            throw new BadRequestException("Guard must not be blank; leave it out to use the stored guard");
        }
        if (guard.length() > ExpressionChecker.MAX_LENGTH) {
            throw new BadRequestException("Guard must be at most " + ExpressionChecker.MAX_LENGTH + " characters");
        }
        return guard;
    }

    private static Map<PropertyRef, Value> properties(TypeDefinition type, Map<String, Object> raw) {
        Map<PropertyRef, Value> values = new LinkedHashMap<>();
        if (raw == null) {
            return values;
        }
        Map<String, PropertyDefinition> byName = new HashMap<>();
        for (PropertyDefinition property : type.properties()) {
            byName.put(GuardContexts.shortName(property.iri()), property);
        }
        for (Map.Entry<String, Object> entry : raw.entrySet()) {
            PropertyDefinition property = byName.get(entry.getKey());
            if (property == null) {
                throw new BadRequestException("Unknown property '" + entry.getKey() + "'");
            }
            if (entry.getValue() != null) {
                values.put(new PropertyRef(property.iri()), JsonValues.toValue(property, entry.getValue()));
            }
        }
        return values;
    }

    private Evaluation evaluate(String guard, ExpressionContext context) {
        Optional<ExpressionDiagnostic> syntaxError = expressionPort.validate(guard).stream()
                .filter(diagnostic -> diagnostic.severity() == Severity.ERROR)
                .findFirst();
        if (syntaxError.isPresent()) {
            ExpressionDiagnostic diagnostic = syntaxError.get();
            return Evaluation.failed(new GuardError(diagnostic.message(), diagnostic.line(), diagnostic.column()));
        }
        try {
            Value value = expressionPort.evaluate(guard, context);
            return Evaluation.passed(value instanceof BoolValue bool && bool.value());
        } catch (ExpressionException e) {
            return Evaluation.failed(new GuardError(Objects.toString(e.getMessage(), "The expression failed"), 0, 0));
        }
    }

    private static String defaultReason(Transition transition) {
        return "Guard for transition '" + transition.name() + "' was not satisfied";
    }

    /**
     * The request fields a dry run reads. Every field may be {@code null}.
     *
     * @param state the state short name to evaluate from, or {@code null} for the transition's own from state
     * @param properties property values by short name, or {@code null} for none; a {@code null} value is absent
     * @param guard a guard that replaces the stored guard for this run, or {@code null} to keep the stored guard
     */
    public record Input(String state, Map<String, Object> properties, String guard) {}

    /**
     * The outcome of one dry run.
     *
     * @param transition the stored transition the run resolved
     * @param guardExpression the guard the run evaluated, or {@code null} when there is none
     * @param guardResult {@code true} when the guard passed, {@code false} when it did not or returned a value that is
     *     not {@code true}, or {@code null} when there is no guard or it failed to evaluate
     * @param guardError the reason the guard failed to evaluate, or {@code null}
     * @param available whether the transition is available for the made-up object
     * @param reason why the transition is unavailable, or {@code null} when it is available
     * @param actions the Side effects of the transition, unrendered; never run
     */
    public record Outcome(
            Transition transition,
            String guardExpression,
            Boolean guardResult,
            GuardError guardError,
            boolean available,
            String reason,
            List<Action> actions) {}

    /**
     * A guard that failed to evaluate.
     *
     * @param message the failure's message
     * @param line the 1-based line of a syntax error, or {@code 0} when unknown
     * @param column the 1-based column of a syntax error, or {@code 0} when unknown
     */
    public record GuardError(String message, int line, int column) {}

    /**
     * The result of evaluating one guard.
     *
     * @param result the guard's result, or {@code null} when it failed to evaluate
     * @param error the failure, or {@code null}
     */
    private record Evaluation(Boolean result, GuardError error) {

        static final Evaluation NONE = new Evaluation(null, null);

        static Evaluation passed(boolean result) {
            return new Evaluation(result, null);
        }

        static Evaluation failed(GuardError error) {
            return new Evaluation(null, error);
        }
    }
}
