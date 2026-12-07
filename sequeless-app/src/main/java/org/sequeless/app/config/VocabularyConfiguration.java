package org.sequeless.app.config;

import org.sequeless.app.vocabulary.VocabularyCatalogue;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Declares the {@link VocabularyCatalogue} bean that {@code VocabularyController} serves.
 *
 * <p>The catalogue is fixed data, so one instance serves every request and needs no other
 * configuration.
 */
@Configuration(proxyBeanMethods = false)
public class VocabularyConfiguration {

    /**
     * @return the vocabulary the ontology authoring terms are served from
     */
    @Bean
    public VocabularyCatalogue vocabularyCatalogue() {
        return new VocabularyCatalogue();
    }
}
