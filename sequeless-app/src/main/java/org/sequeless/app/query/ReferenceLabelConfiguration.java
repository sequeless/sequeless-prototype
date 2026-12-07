package org.sequeless.app.query;

import org.sequeless.query.api.QueryService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

/**
 * Binds the one {@link ReferenceLabelResolver} the host uses to read relationship targets, over the released query
 * service. The released query service is injected lazily, as {@link ReleasedQueryConfiguration} injects it.
 */
@Configuration(proxyBeanMethods = false)
public class ReferenceLabelConfiguration {

    @Bean
    public ReferenceLabelResolver referenceLabelResolver(@Lazy QueryService queryService) {
        return new ReferenceLabelResolver(queryService);
    }
}
