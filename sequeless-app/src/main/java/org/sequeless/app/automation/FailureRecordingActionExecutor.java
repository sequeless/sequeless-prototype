package org.sequeless.app.automation;

import java.util.Objects;
import org.sequeless.automation.api.ActionExecutor;
import org.sequeless.automation.api.ResolvedWebhookRequest;
import org.sequeless.automation.api.StoreEventRow;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.WebhookAction;

/**
 * Wraps the released {@code org.sequeless.automation.api.ActionExecutor} (sequeless/sequeless-automation at 5159284).
 * The prototype's core.automation.DefaultActionExecutor, which the released ActionExecutor replaces, was deleted
 * in spec 17 P4.
 *
 * <p>Records a transition action's final failure, as the prototype's {@code TransitionActionWorkflow} did (spec 17,
 * section 9).
 *
 * <p>{@link #applyAction} is the case the prototype covered. Its final failure is recorded and then swallowed, so the
 * activity, and the workflow, end normally. A non-final failure is rethrown, so Temporal retries the activity.
 *
 * <p>{@link #resolveWebhookAction} is not recorded here. A final failure of it fails the released workflow, and the
 * released port records that (spec 17, section 9, case 3).
 */
final class FailureRecordingActionExecutor implements ActionExecutor {

    private final ActionExecutor delegate;
    private final TemporalFailureRecorder failures;

    /**
     * @param delegate the released executor the actions go to; must not be {@code null}
     * @param failures the recorder and the attempt check; must not be {@code null}
     */
    FailureRecordingActionExecutor(ActionExecutor delegate, TemporalFailureRecorder failures) {
        this.delegate = Objects.requireNonNull(delegate, "delegate must not be null");
        this.failures = Objects.requireNonNull(failures, "failures must not be null");
    }

    @Override
    public void applyAction(Scope scope, StoreEventRow transitionFired, Action action, int actionIndex) {
        try {
            delegate.applyAction(scope, transitionFired, action, actionIndex);
        } catch (RuntimeException failure) {
            if (!failures.isFinalAttempt()) {
                throw failure;
            }
            failures.record(
                    scope,
                    transitionFired.id() + ":" + actionIndex,
                    TemporalFailureRecorder.TRANSITION_ACTION_WORKFLOW,
                    TemporalFailureRecorder.transitionOf(transitionFired),
                    failure);
        }
    }

    /**
     * Delegates without recording. A final failure here fails the released workflow, which records it through the
     * released port (see {@code ReleasedAutomationFailureRecorderAdapter}), so recording it here too would write it twice.
     */
    @Override
    public ResolvedWebhookRequest resolveWebhookAction(
            Scope scope, StoreEventRow transitionFired, WebhookAction action, int actionIndex) {
        return delegate.resolveWebhookAction(scope, transitionFired, action, actionIndex);
    }
}
