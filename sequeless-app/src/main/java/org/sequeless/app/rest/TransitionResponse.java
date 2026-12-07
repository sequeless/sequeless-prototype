package org.sequeless.app.rest;

import org.sequeless.store.core.statemachine.TransitionAvailability;

/**
 * JSON response body for one element of {@code GET /objects/{type}/{id}/transitions}: whether a
 * single named transition is currently available from the object's current state, mirroring
 * {@link TransitionAvailability} exactly.
 *
 * @param name the transition's name
 * @param label the transition's display label; never {@code null} and never blank
 * @param available whether this transition can be fired right now
 * @param reason why the transition is unavailable, or {@code null} when {@code available} is
 *     {@code true}
 */
public record TransitionResponse(String name, String label, boolean available, String reason) {

    /**
     * @param availability the store core's computed availability; must not be {@code null}
     * @param label the display label of the transition {@code availability} describes, as {@link
     *     TypeResponseMapper#transitionLabel} renders it; must not be {@code null}
     * @return the {@link TransitionResponse} rendering of {@code availability}
     */
    static TransitionResponse from(TransitionAvailability availability, String label) {
        return new TransitionResponse(
                availability.name(),
                label,
                availability.available(),
                availability.reason().orElse(null));
    }
}
