package org.sequeless.app.query.suggest;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.sequeless.app.config.CoreConfiguration;
import org.sequeless.app.query.DefaultObjectQueryService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.filter.FilterValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * Starts {@link ValueSuggestionConfiguration} next to {@link CoreConfiguration} in an {@link ApplicationContextRunner},
 * as {@code CoreConfigurationContextRunnerTest} does, to prove the suggestion beans wire without a bean cycle.
 */
class ValueSuggestionConfigurationContextRunnerTest {

    /**
     * The bridge is the one {@link FilterValueSource} bean, so {@code CoreConfiguration}'s {@code ObjectProvider} finds it.
     */
    @Test
    void filterValueSourceBeanIsTheSuggestionBridge() {
        new ApplicationContextRunner()
                .withUserConfiguration(CoreConfiguration.class, ValueSuggestionConfiguration.class)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(FilterValueSource.class);
                    assertThat(context.getBean(FilterValueSource.class))
                            .isInstanceOf(SuggestionFilterValueSource.class);
                });
    }

    /**
     * The {@code ObjectQueryService} parameter is {@code @Lazy}, so the context starts with the real query service
     * bean and no port beans at all.
     */
    @Test
    void contextStartsWithTheRealObjectQueryServiceBean() {
        new ApplicationContextRunner()
                .withUserConfiguration(CoreConfiguration.class, ValueSuggestionConfiguration.class)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(ObjectQueryService.class);
                    assertThat(context.getBean(ObjectQueryService.class)).isInstanceOf(DefaultObjectQueryService.class);
                    assertThat(context).hasSingleBean(ValueSuggestions.class);
                });
    }
}
