package org.sequeless.app.config;

import org.sequeless.app.rest.hydra.ApiDocumentationLinkInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Registers {@link ApiDocumentationLinkInterceptor} with Spring MVC. The interceptor is registered
 * with no path patterns, so it is consulted for every request, and it decides per handler whether
 * to add the Hydra {@code Link} header. Only handlers in {@code org.sequeless.app.rest} get it.
 *
 * <p>The interceptor is a bean, injected here by constructor, so the base path is read once, in
 * the interceptor. This class only wires it in and does not change any other MVC configuration.
 */
@Configuration(proxyBeanMethods = false)
public class HydraLinkConfiguration implements WebMvcConfigurer {

    private final ApiDocumentationLinkInterceptor apiDocumentationLinkInterceptor;

    public HydraLinkConfiguration(ApiDocumentationLinkInterceptor apiDocumentationLinkInterceptor) {
        this.apiDocumentationLinkInterceptor = apiDocumentationLinkInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(apiDocumentationLinkInterceptor);
    }
}
