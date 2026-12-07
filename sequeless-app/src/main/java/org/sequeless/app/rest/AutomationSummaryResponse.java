package org.sequeless.app.rest;

import java.time.Instant;
import java.util.List;

/**
 * The summary of one type's automation. Every count is derived when the request is made, so {@code waitingDerived} is
 * always {@code true}.
 *
 * @param running whether an automation adapter is configured, so that transitions are driven by the automation
 * @param states every state of the machine, in machine order
 * @param transitions every transition of the machine, in machine order
 * @param waitingDerived always {@code true}: the counts come from the store, never from a scheduler
 */
public record AutomationSummaryResponse(
        boolean running, List<StateCount> states, List<TransitionCount> transitions, boolean waitingDerived) {

    /**
     * @param state the state's short name
     * @param objects the exact number of objects in the state
     */
    public record StateCount(String state, long objects) {}

    /**
     * @param name the transition name
     * @param trigger the trigger kind of the current definition, such as {@code TIMER}
     * @param fired the fired runs since the start of the window
     * @param failed the failed runs since the start of the window
     * @param waiting the objects now in the transition's source state for a timer; {@code 0} for other triggers
     * @param nextDueAt the earliest instant a waiting object is due, or {@code null} when none waits or the trigger is
     *     not a timer
     */
    public record TransitionCount(
            String name, String trigger, long fired, long failed, long waiting, Instant nextDueAt) {}
}
