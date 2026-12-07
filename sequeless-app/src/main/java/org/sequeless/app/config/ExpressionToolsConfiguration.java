package org.sequeless.app.config;

import org.sequeless.app.expression.ExpressionChecker;
import org.sequeless.app.expression.TransitionDryRun;
import org.sequeless.expression.api.ExpressionPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

/**
 * Wires the transition dry run and the expression check around the expression port that is configured.
 *
 * <p>The port parameters are {@code @Lazy} for the reason {@link CoreConfiguration#whoAmI} gives. The port registry
 * validates the expression adapter in the second singleton pass. An eager parameter would resolve it in the first.
 */
@Configuration(proxyBeanMethods = false)
public class ExpressionToolsConfiguration {

    /**
     * @param expressionPort the lazily resolved expression port adapter
     * @return an {@link ExpressionChecker} that validates expressions and finds their unknown properties
     */
    @Bean
    public ExpressionChecker expressionChecker(@Lazy ExpressionPort expressionPort) {
        return new ExpressionChecker(expressionPort);
    }

    /**
     * @param expressionPort the lazily resolved expression port adapter
     * @return a {@link TransitionDryRun} that evaluates guards through the port and never fires anything
     */
    @Bean
    public TransitionDryRun transitionDryRun(@Lazy ExpressionPort expressionPort) {
        return new TransitionDryRun(expressionPort);
    }
}
