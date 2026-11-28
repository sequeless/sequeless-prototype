package org.sequeless.app.automation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.sequeless.automation.api.ActionExecutor;
import org.sequeless.automation.api.ResolvedWebhookRequest;
import org.sequeless.automation.api.StoreEventRow;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.automation.api.WebhookAction;
import org.sequeless.store.spi.AutomationFailure;
import org.sequeless.store.spi.AutomationFailureRecorder;
import org.springframework.beans.factory.ObjectProvider;

/**
 * Unit tests for {@link FailureRecordingActionExecutor}. Outside a Temporal activity every failure is its final attempt.
 *
 * <p>A final failure of {@code resolveWebhookAction} is recorded by the released transition-action workflow, through the
 * released port, so the wrapper must rethrow it and record nothing (spec 17, section 9, case 3). A final failure of
 * {@code applyAction} is still recorded by the wrapper, and swallowed, as before.
 */
class FailureRecordingActionExecutorTest {

    private static final Scope SCOPE = new Scope(new TenantId("tenant-1"), new Principal("user-1", Set.of()));
    private static final TransitionRef TRANSITION = new TransitionRef(
            "https://sequeless.dev/ns/test#Lifecycle", "https://sequeless.dev/ns/test#Draft", "activate");

    @Test
    void aFinalResolveWebhookFailureIsRethrownAndNotRecordedByTheWrapper() {
        RecordingFailureRecorder recorder = new RecordingFailureRecorder();
        IllegalStateException failure = new IllegalStateException("resolve broke");
        FailureRecordingActionExecutor wrapper = new FailureRecordingActionExecutor(
                new FailingActionExecutor(failure), new TemporalFailureRecorder(providerOf(recorder), 3));

        assertThatThrownBy(() -> wrapper.resolveWebhookAction(SCOPE, transitionFired(), webhook(), 0))
                .isSameAs(failure);
        assertThat(recorder.records).isEmpty();
    }

    @Test
    void aFinalApplyActionFailureIsRecordedOnceUnderTheWorkflowIdAndSwallowed() {
        RecordingFailureRecorder recorder = new RecordingFailureRecorder();
        FailureRecordingActionExecutor wrapper = new FailureRecordingActionExecutor(
                new FailingActionExecutor(new IllegalStateException("apply broke")),
                new TemporalFailureRecorder(providerOf(recorder), 3));
        StoreEventRow row = transitionFired();

        // Swallowed: the call returns normally, so the released port never sees this failure.
        wrapper.applyAction(SCOPE, row, webhook(), 0);

        assertThat(recorder.records).hasSize(1);
        AutomationFailure record = recorder.records.get(0);
        assertThat(record.workflowId()).isEqualTo(row.id() + ":0");
        assertThat(record.workflowType()).isEqualTo("TransitionActionWorkflow");
        assertThat(record.transition()).isEqualTo(TRANSITION);
        assertThat(record.cause()).isEqualTo("java.lang.IllegalStateException: apply broke");
    }

    private static WebhookAction webhook() {
        return new WebhookAction("http://localhost:9/unused", "POST", Optional.empty());
    }

    private static StoreEventRow transitionFired() {
        Map<String, Object> payload = new HashMap<>();
        payload.put("machineIri", TRANSITION.stateMachineIri());
        payload.put("fromState", TRANSITION.fromStateIri());
        payload.put("transitionName", TRANSITION.transitionName());
        return new StoreEventRow(UUID.randomUUID(), StoreEventRow.KIND_TRANSITION_FIRED, payload, Instant.now());
    }

    /** The released executor stand-in: every call fails with the given failure. */
    private static final class FailingActionExecutor implements ActionExecutor {

        private final RuntimeException failure;

        FailingActionExecutor(RuntimeException failure) {
            this.failure = failure;
        }

        @Override
        public void applyAction(Scope scope, StoreEventRow transitionFired, Action action, int actionIndex) {
            throw failure;
        }

        @Override
        public ResolvedWebhookRequest resolveWebhookAction(
                Scope scope, StoreEventRow transitionFired, WebhookAction action, int actionIndex) {
            throw failure;
        }
    }

    /** Keeps every failure the wrapper hands the host recorder. */
    private static final class RecordingFailureRecorder implements AutomationFailureRecorder {

        final List<AutomationFailure> records = new ArrayList<>();

        @Override
        public void record(AutomationFailure failure) {
            records.add(failure);
        }
    }

    private static ObjectProvider<AutomationFailureRecorder> providerOf(AutomationFailureRecorder recorder) {
        return new ObjectProvider<>() {
            @Override
            public AutomationFailureRecorder getIfAvailable() {
                return recorder;
            }
        };
    }
}
