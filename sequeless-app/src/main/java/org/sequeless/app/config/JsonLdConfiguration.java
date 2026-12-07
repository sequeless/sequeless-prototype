package org.sequeless.app.config;

import java.util.List;
import org.sequeless.app.admin.MetaModelService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.databind.json.JsonMapper;

/**
 * Registers {@link JsonLdTurtleConverter} for {@code text/turtle} responses. The converter goes at the end of the
 * message converter list, so every existing converter keeps its place.
 *
 * <p>The whole configuration is conditional on {@code sequeless.api.json-ld.enabled}, which defaults to true. With the
 * flag off no converter is registered, and {@code text/turtle} is refused with 406. The converter is not a bean on
 * purpose: a converter bean would be placed before the defaults by Spring Boot.
 *
 * <p>The {@link MetaModelService} is injected lazily, as {@code TypesController} does, so the web layer does not force
 * its creation.
 */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "sequeless.api.json-ld", name = "enabled", matchIfMissing = true)
public class JsonLdConfiguration implements WebMvcConfigurer {

    private final JsonMapper jsonMapper;
    private final MetaModelService metaModelService;
    private final String baseIri;
    private final String basePath;

    /**
     * @param jsonMapper the auto-configured Jackson 3 mapper that serialises the decorated map; must not be {@code null}
     * @param metaModelService the use case that describes each type for its inline context; must not be {@code null}
     * @param baseIri the base IRI from {@code sequeless.api.base-iri}; blank when unset
     * @param basePath the API base path from {@code sequeless.api.base-path}
     */
    public JsonLdConfiguration(
            JsonMapper jsonMapper,
            @Lazy MetaModelService metaModelService,
            @Value("${sequeless.api.base-iri:}") String baseIri,
            @Value("${sequeless.api.base-path:/api}") String basePath) {
        this.jsonMapper = jsonMapper;
        this.metaModelService = metaModelService;
        this.baseIri = baseIri;
        this.basePath = basePath;
    }

    @Override
    public void extendMessageConverters(List<HttpMessageConverter<?>> converters) {
        converters.add(new JsonLdTurtleConverter(jsonMapper, metaModelService, baseIri, basePath));
    }
}
