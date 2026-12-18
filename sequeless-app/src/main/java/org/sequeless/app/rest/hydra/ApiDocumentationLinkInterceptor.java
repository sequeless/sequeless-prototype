package org.sequeless.app.rest.hydra;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Advertises the Hydra ApiDocumentation on every response produced by a REST controller, as a
 * {@code Link} header with {@code rel="http://www.w3.org/ns/hydra/core#apiDocumentation"}.
 *
 * <p>The target is the {@code @id} of the ApiDocumentation document: absolute when {@code sequeless.api.base-iri} is
 * set, relative otherwise, as the document itself is.
 *
 * <p>The header is set in {@link #preHandle}, before the handler runs, so it is present on error
 * responses from controller methods as well as on success responses. It is added only when the
 * handler is a {@link HandlerMethod} whose bean type lives in {@code org.sequeless.app.rest} or one
 * of its subpackages. Static resources, the SPA fallback, Actuator and springdoc handlers are not
 * {@code HandlerMethod}s in that package, so they never receive the header.
 *
 * <p>The package test is exact: the package itself, or a child package whose name starts with
 * {@code org.sequeless.app.rest.}. A sibling such as {@code org.sequeless.app.restful} does not
 * match.
 */
@Component
public class ApiDocumentationLinkInterceptor implements HandlerInterceptor {

    private static final String REST_PACKAGE = "org.sequeless.app.rest";

    private static final String API_DOCUMENTATION_REL = "http://www.w3.org/ns/hydra/core#apiDocumentation";

    private final String baseIri;
    private final String basePath;

    /**
     * @param baseIri the base IRI from {@code sequeless.api.base-iri}; blank when unset, which keeps the target relative
     * @param basePath the API base path, from {@code sequeless.api.base-path} (default {@code /api});
     *     normalised by {@link JsonLdIris}
     */
    public ApiDocumentationLinkInterceptor(
            @Value("${sequeless.api.base-iri:}") String baseIri,
            @Value("${sequeless.api.base-path:/api}") String basePath) {
        this.baseIri = baseIri;
        this.basePath = basePath;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (handler instanceof HandlerMethod handlerMethod && isRestController(handlerMethod)) {
            String documentation =
                    new JsonLdIris(baseIri, request.getContextPath(), basePath).iri(HydraPaths.API_DOCUMENTATION);
            response.setHeader(HttpHeaders.LINK, "<" + documentation + ">; rel=\"" + API_DOCUMENTATION_REL + "\"");
        }
        return true;
    }

    private static boolean isRestController(HandlerMethod handlerMethod) {
        String packageName = handlerMethod.getBeanType().getPackageName();
        return packageName.equals(REST_PACKAGE) || packageName.startsWith(REST_PACKAGE + ".");
    }
}
