package org.sequeless.app.config;

import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.admin.OntologyAdministration;
import org.sequeless.app.admin.OntologyImports;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Declares {@link OntologyImports}, the compare-and-import and dry-run use cases the ontology endpoint needs on top of
 * the plain administration use case.
 */
@Configuration(proxyBeanMethods = false)
public class OntologyImportConfiguration {

    /**
     * @param ontologyAdministration the use case the imports run through, the same bean the rest of the application uses
     * @param metaModelService the source of the current Ontology version
     * @return the imports use case
     */
    @Bean
    OntologyImports ontologyImports(OntologyAdministration ontologyAdministration, MetaModelService metaModelService) {
        return new OntologyImports(ontologyAdministration, metaModelService);
    }
}
