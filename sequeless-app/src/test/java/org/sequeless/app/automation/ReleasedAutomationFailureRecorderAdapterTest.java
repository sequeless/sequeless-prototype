package org.sequeless.app.automation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.store.spi.AutomationFailure;
import org.sequeless.store.spi.AutomationFailureRecorder;
import org.springframework.beans.factory.ObjectProvider;

/**
 * Unit tests for {@link ReleasedAutomationFailureRecorderAdapter}: the field mapping and the cause cap, against a stand-in
 * store recorder. The dedupe on workflow id is the store's own {@code ON CONFLICT} clause, tested through the real insert in
 * {@code TemporalAutomationEndToEndTest}.
 */
class ReleasedAutomationFailureRecorderAdapterTest {

    private static final Scope SCOPE = new Scope(new TenantId("tenant-1"), new Principal("user-1", Set.of()));
    private static final TransitionRef TRANSITION = new TransitionRef(
            "https://sequeless.org/ns/test#Lifecycle", "https://sequeless.org/ns/test#Draft", "activate");

    @Test
    void theStoreRecorderGetsTheSameFieldsAsTheReleasedRecord() {
        RecordingStoreRecorder store = new RecordingStoreRecorder();
        ReleasedAutomationFailureRecorderAdapter adapter =
                new ReleasedAutomationFailureRecorderAdapter(providerOf(store));

        adapter.record(new org.sequeless.automation.api.AutomationFailure(
                SCOPE, "event-1:0", "TransitionActionWorkflow", TRANSITION, "TransitionFiredStampMismatch: x"));

        assertThat(store.records).hasSize(1);
        AutomationFailure record = store.records.get(0);
        assertThat(record.scope()).isEqualTo(SCOPE);
        assertThat(record.workflowId()).isEqualTo("event-1:0");
        assertThat(record.workflowType()).isEqualTo("TransitionActionWorkflow");
        assertThat(record.transition()).isEqualTo(TRANSITION);
        assertThat(record.cause()).isEqualTo("TransitionFiredStampMismatch: x");
    }

    @Test
    void aCauseLongerThanTheHostCapIsCutAtTheCapInCodePoints() {
        RecordingStoreRecorder store = new RecordingStoreRecorder();
        ReleasedAutomationFailureRecorderAdapter adapter =
                new ReleasedAutomationFailureRecorderAdapter(providerOf(store));
        // Each smiley is two chars and one code point, so the cap must count code points, not chars.
        String longCause = "🙂".repeat(TemporalFailureRecorder.MAX_CAUSE_LENGTH + 1);

        adapter.record(new org.sequeless.automation.api.AutomationFailure(
                SCOPE, "event-1:0", "TransitionActionWorkflow", null, longCause));

        String stored = store.records.get(0).cause();
        assertThat(stored.codePointCount(0, stored.length())).isEqualTo(TemporalFailureRecorder.MAX_CAUSE_LENGTH);
        assertThat(stored).isEqualTo("🙂".repeat(TemporalFailureRecorder.MAX_CAUSE_LENGTH));
    }

    @Test
    void aMissingStoreRecorderFailsTheRecordLoudlyRatherThanDroppingIt() {
        ReleasedAutomationFailureRecorderAdapter adapter = new ReleasedAutomationFailureRecorderAdapter(absent());

        assertThatThrownBy(() -> adapter.record(new org.sequeless.automation.api.AutomationFailure(
                        SCOPE, "event-1:0", "TransitionActionWorkflow", null, "cause")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("event-1:0");
    }

    /** Keeps every record the adapter hands the store recorder. */
    private static final class RecordingStoreRecorder implements AutomationFailureRecorder {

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

    private static ObjectProvider<AutomationFailureRecorder> absent() {
        return new ObjectProvider<>() {
            @Override
            public AutomationFailureRecorder getIfAvailable() {
                return null;
            }
        };
    }
}
