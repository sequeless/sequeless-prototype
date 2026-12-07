package org.sequeless.app.query.suggest;

import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

/**
 * Wires the value suggestion service and the filter value source that answers the filter completion.
 *
 * <p>The {@link ObjectQueryService} parameter is {@code @Lazy}, as the port parameters of {@code CoreConfiguration} are.
 * The query service takes the value source through an {@code ObjectProvider}. It resolves the source only at completion
 * time, so the lazy proxy breaks any cycle that remains between the two beans. Do not remove it.
 */
@Configuration(proxyBeanMethods = false)
public class ValueSuggestionConfiguration {

    /**
     * @param objectQueryService the lazily resolved query use case every suggestion reads through
     * @param metaModelService the use case that describes the type whose property is suggested
     * @return the value suggestion service
     */
    @Bean
    public ValueSuggestions valueSuggestions(
            @Lazy ObjectQueryService objectQueryService, MetaModelService metaModelService) {
        return new ValueSuggestions(objectQueryService, metaModelService);
    }

    /**
     * @param valueSuggestions the value suggestion service the candidates come from
     * @return the filter value source, which the filter completion finds as its {@code FilterValueSource} bean
     */
    @Bean
    public SuggestionFilterValueSource suggestionFilterValueSource(ValueSuggestions valueSuggestions) {
        return new SuggestionFilterValueSource(valueSuggestions);
    }
}
