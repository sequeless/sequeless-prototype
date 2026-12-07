package org.sequeless.app.rest;

import java.time.Instant;

/**
 * One run in the runs listing. Nullable members are JSON {@code null} when the run has no such value. A failure of a
 * change event or a timer has no transition. A failure that cannot be tied to an object has no object.
 *
 * @param id {@code fired:} or {@code failed:} followed by the history port's id of the run; clients treat it as opaque
 * @param occurredAt the instant the run happened
 * @param outcome {@code FIRED} or {@code FAILED}
 * @param transition the transition name the run recorded, or {@code null}
 * @param transitionLabel the label of the transition in the current definition, or {@code null} when the definition
 *     no longer has it
 * @param trigger the trigger kind of the transition in the current definition, or {@code null} when it has none
 * @param objectId the id of the object, or {@code null}
 * @param objectLabel the display label of the object, or {@code null}
 * @param fromState the short name of the state the object left, or {@code null}
 * @param toState the short name of the state the object entered, or {@code null}
 * @param principal the id of the principal who caused the run, or {@code null}
 * @param cause the reason of a failure, set only for {@code FAILED}; otherwise {@code null}
 */
public record RunResponse(
        String id,
        Instant occurredAt,
        String outcome,
        String transition,
        String transitionLabel,
        String trigger,
        String objectId,
        String objectLabel,
        String fromState,
        String toState,
        String principal,
        String cause) {}
