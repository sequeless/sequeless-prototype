package org.sequeless.app.support;

import java.io.IOException;
import org.sequeless.automation.api.ActionExecutor;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * Wraps the released {@code actionExecutor} bean in an in-process webhook stand-in, so that a test which fires a
 * transition with a webhook action calls a server in its own process and never an outside address.
 *
 * <p>The released autoconfiguration registers that bean only while no other {@code ActionExecutor} bean exists, so a
 * second bean of the same type would suppress it. A bean post-processor wraps the bean instead, with a
 * {@link WebhookStandInActionExecutor}, which delegates every call to the released executor and redirects only the
 * resolved webhook. A test imports this class with {@code @Import}, because the class is not nested in the test.
 */
@TestConfiguration
public class WebhookStandInConfiguration {

    /**
     * @return the post-processor that wraps every {@link ActionExecutor} bean in a {@link WebhookStandInActionExecutor}
     */
    @Bean
    static BeanPostProcessor webhookStandInPostProcessor() {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                if (bean instanceof ActionExecutor delegate && !(bean instanceof WebhookStandInActionExecutor)) {
                    try {
                        return new WebhookStandInActionExecutor(delegate);
                    } catch (IOException e) {
                        throw new IllegalStateException("the webhook stand-in did not start", e);
                    }
                }
                return bean;
            }
        };
    }
}
