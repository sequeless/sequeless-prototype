package org.sequeless.app.automation;

import java.util.Objects;
import org.sequeless.store.spi.AutomationFailure;
import org.sequeless.store.spi.AutomationFailureRecorder;
import org.springframework.beans.factory.ObjectProvider;

/**
 * The host's adapter to the released {@code org.sequeless.automation.api.AutomationFailureRecorder} port (sequeless-automation
 * 0.1.1, ADR 0003). The released transition-action workflow calls the port for each final failure of its activity, after the
 * activity has used its retries, or on a non-retryable failure. That covers the three cases of spec 17, section 9
 * (activity-level refusals, webhook delivery failures and a final {@code resolveWebhookAction} failure), and also the other
 * final failures the port's javadoc lists, such as a {@code StartToClose} timeout.
 *
 * <p>It delegates to the host store recorder and keeps no state of its own. The store's insert is
 * {@code ON CONFLICT (workflow_id) DO NOTHING}, so a repeat call for the same workflow id leaves the first row. The cause is
 * capped at {@link TemporalFailureRecorder#MAX_CAUSE_LENGTH} code points, as the host's own records are.
 */
final class ReleasedAutomationFailureRecorderAdapter implements org.sequeless.automation.api.AutomationFailureRecorder {

    private final ObjectProvider<AutomationFailureRecorder> recorder;

    /**
     * @param recorder the persistence adapter's recorder, resolved at the time of a failure; must not be {@code null}
     */
    ReleasedAutomationFailureRecorderAdapter(ObjectProvider<AutomationFailureRecorder> recorder) {
        this.recorder = Objects.requireNonNull(recorder, "recorder must not be null");
    }

    @Override
    public void record(org.sequeless.automation.api.AutomationFailure failure) {
        AutomationFailureRecorder target = recorder.getIfAvailable();
        if (target == null) {
            throw new IllegalStateException("no AutomationFailureRecorder bean, so the failure of "
                    + failure.workflowId() + " cannot be recorded");
        }
        target.record(new AutomationFailure(
                failure.scope(),
                failure.workflowId(),
                failure.workflowType(),
                failure.transition(),
                TemporalFailureRecorder.truncate(failure.cause())));
    }
}
