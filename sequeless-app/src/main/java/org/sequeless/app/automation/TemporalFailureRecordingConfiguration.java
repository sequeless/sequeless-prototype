package org.sequeless.app.automation;

import org.sequeless.automation.api.ActionExecutor;
import org.sequeless.automation.api.TriggerEvaluator;
import org.sequeless.store.spi.AutomationFailureRecorder;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Records the failures of the Temporal adapter's activities that the host still records itself.
 *
 * <p>The released transition-action workflow records its three failure cases through the released
 * {@code AutomationFailureRecorder} port, which {@link #releasedAutomationFailureRecorder} implements (spec 17, section 9).
 * A {@link BeanPostProcessor} wraps the released {@link ActionExecutor} and {@link TriggerEvaluator} beans for the cases
 * the port does not cover: an {@code applyAction} failure (swallowed, so the port never sees it), and {@code onChange} and
 * timer failures, which belong to workflows the port does not cover. The wrappers only act when a Temporal activity has
 * used its last attempt. The records they write are the ones the prototype wrote, keyed the same way.
 *
 * <p>Active only for {@code sequeless.automation.adapter=temporal}. The in-process adapter never recorded failures.
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "sequeless.automation.adapter", havingValue = "temporal")
public class TemporalFailureRecordingConfiguration {

    /**
     * @param recorder the persistence adapter's recorder, looked up when a failure needs it
     * @param maximumAttempts the Temporal retry limit, from {@code sequeless.automation.temporal.retry.maximum-attempts}
     * @return the post-processor that wraps the released beans
     */
    @Bean
    static BeanPostProcessor temporalFailureRecording(
            ObjectProvider<AutomationFailureRecorder> recorder,
            @Value("${sequeless.automation.temporal.retry.maximum-attempts:5}") int maximumAttempts) {
        return new FailureRecordingPostProcessor(new TemporalFailureRecorder(recorder, maximumAttempts));
    }

    /**
     * The released port's one bean. The released Temporal autoconfiguration passes it into the activities, so the three
     * cases of the released transition-action workflow reach the host's store recorder.
     *
     * @param recorder the persistence adapter's recorder, looked up when a failure needs it
     * @return the adapter, which implements the released port by name
     */
    @Bean
    ReleasedAutomationFailureRecorderAdapter releasedAutomationFailureRecorder(
            ObjectProvider<AutomationFailureRecorder> recorder) {
        return new ReleasedAutomationFailureRecorderAdapter(recorder);
    }

    /** Wraps each released {@link ActionExecutor} and {@link TriggerEvaluator} bean once, after its creation. */
    static final class FailureRecordingPostProcessor implements BeanPostProcessor {

        private final TemporalFailureRecorder failures;

        FailureRecordingPostProcessor(TemporalFailureRecorder failures) {
            this.failures = failures;
        }

        @Override
        public Object postProcessAfterInitialization(Object bean, String beanName) throws BeansException {
            if (bean instanceof ActionExecutor executor) {
                return new FailureRecordingActionExecutor(executor, failures);
            }
            if (bean instanceof TriggerEvaluator evaluator) {
                return new FailureRecordingTriggerEvaluator(evaluator, failures);
            }
            return bean;
        }
    }
}
