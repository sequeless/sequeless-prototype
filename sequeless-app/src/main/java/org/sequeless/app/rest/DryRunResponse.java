package org.sequeless.app.rest;

import java.util.List;
import org.sequeless.app.expression.TransitionDryRun;
import org.sequeless.ontology.behaviour.api.Transition;

/**
 * The body of a dry run's {@code 200} reply: what the transition would do for the made-up object.
 *
 * <p>{@code label}, {@code trigger}, {@code fromState} and {@code toState} come from the stored transition. The trigger
 * kind is not checked, so any kind can be tried. {@code actions} are the Side effects, unrendered, as {@link
 * ActionResponse} renders them.
 *
 * @param transition the transition's name
 * @param label the transition's display label, as {@link TypeResponseMapper#transitionLabel} gives it
 * @param trigger the trigger kind name, for example {@code USER_ACTION}
 * @param fromState the state short name the transition leaves
 * @param toState the state short name the transition enters
 * @param available whether the transition is available for the made-up object
 * @param reason why the transition is unavailable, or {@code null} when it is available
 * @param guard the guard the run evaluated, or {@code null} when the transition has none and none was given
 * @param actions the Side effects of the transition, unrendered; never run
 */
public record DryRunResponse(
        String transition,
        String label,
        String trigger,
        String fromState,
        String toState,
        boolean available,
        String reason,
        Guard guard,
        List<ActionResponse> actions) {

    /**
     * Renders one dry-run outcome.
     *
     * @param outcome the outcome to render; must not be {@code null}
     * @return the response body
     */
    static DryRunResponse from(TransitionDryRun.Outcome outcome) {
        Transition transition = outcome.transition();
        Guard guard = outcome.guardExpression() == null
                ? null
                : new Guard(
                        outcome.guardExpression(),
                        outcome.guardResult(),
                        outcome.guardError() == null ? null : GuardError.from(outcome.guardError()));
        return new DryRunResponse(
                transition.name(),
                TypeResponseMapper.transitionLabel(transition),
                transition.trigger().kind().name(),
                shortName(transition.fromStateIri()),
                shortName(transition.toStateIri()),
                outcome.available(),
                outcome.reason(),
                guard,
                outcome.actions().stream().map(ActionResponse::from).toList());
    }

    /**
     * The guard of a dry run.
     *
     * @param expression the guard text the run evaluated
     * @param result {@code true} or {@code false}, or {@code null} when {@code error} is set
     * @param error the failure, or {@code null}
     */
    public record Guard(String expression, Boolean result, GuardError error) {}

    /**
     * A guard failure. A position is {@code null} when the library does not report one.
     *
     * @param message the failure's message
     * @param line the 1-based line of a syntax error, or {@code null} when unknown
     * @param column the 1-based column of a syntax error, or {@code null} when unknown
     */
    public record GuardError(String message, Integer line, Integer column) {

        static GuardError from(TransitionDryRun.GuardError error) {
            return new GuardError(error.message(), nullIfZero(error.line()), nullIfZero(error.column()));
        }
    }

    /**
     * @param position a library position, where {@code 0} means unknown
     * @return the position, or {@code null} when it is {@code 0}
     */
    static Integer nullIfZero(int position) {
        return position == 0 ? null : position;
    }

    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
