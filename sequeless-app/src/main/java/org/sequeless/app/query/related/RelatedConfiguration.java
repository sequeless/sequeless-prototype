package org.sequeless.app.query.related;

import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

/**
 * Wires the related-object expansion and the object neighbourhood. The {@link ObjectQueryService} parameters are
 * {@code @Lazy}, as the query configurations of this module take it. The lazy proxy breaks any cycle with the query
 * use case that other beans depend on.
 */
@Configuration(proxyBeanMethods = false)
public class RelatedConfiguration {

    /**
     * @param objectQueryService the lazily resolved query use case every expansion reads through
     * @return the related-object expansion service
     */
    @Bean
    public RelatedObjects relatedObjects(@Lazy ObjectQueryService objectQueryService) {
        return new RelatedObjects(objectQueryService);
    }

    /**
     * @param objectQueryService the lazily resolved query use case every neighbourhood read and browse runs through
     * @param metaModelService the use case that supplies the schema the relationships are read from
     * @return the object neighbourhood service
     */
    @Bean
    public ObjectNeighbourhood objectNeighbourhood(
            @Lazy ObjectQueryService objectQueryService, MetaModelService metaModelService) {
        return new ObjectNeighbourhood(objectQueryService, metaModelService);
    }
}
