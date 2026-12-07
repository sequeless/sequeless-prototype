package org.sequeless.app.rest;

import java.util.List;

/**
 * JSON rendering of one {@code sq:Transition} within a {@link StateMachineResponse}: the
 * type-level descriptor of a transition, not its instance-specific availability (see {@link
 * TransitionResponse} for that — {@code hasGuard} deliberately is not an evaluated {@code
 * available}, since availability is per-object, not per-type).
 *
 * <p>{@code trigger}/{@code after}/{@code signalName}/{@code watch} render {@code
 * org.sequeless.ontology.behaviour.api.Transition#trigger()}, and {@code
 * org.sequeless.app.rest.TypeResponseMapper} maps every transition of every trigger kind into a
 * {@link StateMachineResponse}, so the descriptor is the complete state machine.
 *
 * @param name the transition's name
 * @param from the short name of the state this transition departs from
 * @param to the short name of the state this transition arrives at
 * @param hasGuard whether this transition declares a guard ({@code sq:guard}); does not reflect
 *     whether the guard currently passes for any particular object
 * @param trigger the discriminator naming which of the four trigger kinds this transition uses
 *     ({@code org.sequeless.ontology.behaviour.api.TriggerKind#name()}: {@code "USER_ACTION"}, {@code
 *     "ON_CHANGE"}, {@code "TIMER"}, or {@code "EXTERNAL_SIGNAL"})
 * @param after the ISO-8601 duration a {@code TIMER}-triggered transition waits ({@code sq:after}),
 *     or {@code null} for every other trigger kind
 * @param signalName the signal name an {@code EXTERNAL_SIGNAL}-triggered transition matches
 *     ({@code sq:signalName}), or {@code null} for every other trigger kind
 * @param watch the short names of the forward relationship properties an {@code ON_CHANGE}-triggered
 *     transition watches ({@code sq:watch}); empty (not {@code null}) for every other trigger kind,
 *     and also empty for a "watch self only" {@code ON_CHANGE} trigger with no {@code sq:watch}
 *     values
 * @param guard the raw Expression text of the guard ({@code sq:guard}), or {@code null} when the
 *     transition declares none; {@code hasGuard} is equivalent to {@code guard != null}
 * @param guardMessage the text shown when the guard fails ({@code sq:guardMessage}), or {@code
 *     null} when none is declared; never the generic fallback
 * @param actions the Side effects ({@code sq:action}) in the order the Ontology declares them; an
 *     empty list, never {@code null}, when the transition has none
 * @param label the display label: the transition's {@code sq:label}, else its {@code rdfs:label},
 *     else its humanised name; never {@code null} and never blank
 */
public record TransitionSummaryResponse(
        String name,
        String from,
        String to,
        boolean hasGuard,
        String trigger,
        String after,
        String signalName,
        List<String> watch,
        String guard,
        String guardMessage,
        List<ActionResponse> actions,
        String label) {}
