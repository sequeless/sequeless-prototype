package org.sequeless.app.rest.jsonld;

import java.util.Locale;
import java.util.Map;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.rest.QueryResultResponse;
import org.sequeless.app.rest.TypeDetailResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.MethodParameter;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;
import tools.jackson.databind.json.JsonMapper;

/**
 * Adds the JSON-LD keys to the JSON body of an object, a page or a type detail, for the controllers in
 * {@code org.sequeless.app.rest}. Runs for a JSON media type only: {@code application/json}, {@code application/ld+json}
 * and other {@code +json} types, but not {@code application/problem+json}. The Turtle body is decorated by the converter.
 *
 * <p>Ordered at 200, after {@code ReferenceResponseAdvice} (100), so the references are filled before this advice adds
 * their {@code @id}. Every other body is returned unchanged.
 *
 * <p>Disabled with {@code sequeless.api.json-ld.enabled=false}, which removes the bean.
 */
@ControllerAdvice(basePackages = "org.sequeless.app.rest")
@ConditionalOnProperty(prefix = "sequeless.api.json-ld", name = "enabled", matchIfMissing = true)
@Order(200)
final class JsonLdResponseAdvice implements ResponseBodyAdvice<Object> {

    private final JsonMapper jsonMapper;
    private final String baseIri;
    private final String basePath;

    /**
     * @param jsonMapper the auto-configured Jackson 3 mapper, used to read a body as a map; must not be {@code null}
     * @param baseIri the base IRI from {@code sequeless.api.base-iri}; blank when unset
     * @param basePath the API base path from {@code sequeless.api.base-path}
     */
    JsonLdResponseAdvice(
            JsonMapper jsonMapper,
            @Value("${sequeless.api.base-iri:}") String baseIri,
            @Value("${sequeless.api.base-path:/api}") String basePath) {
        this.jsonMapper = jsonMapper;
        this.baseIri = baseIri;
        this.basePath = basePath;
    }

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    public Object beforeBodyWrite(
            Object body,
            MethodParameter returnType,
            MediaType selectedContentType,
            Class<? extends HttpMessageConverter<?>> selectedConverterType,
            ServerHttpRequest request,
            ServerHttpResponse response) {
        if (!isPlainJson(selectedContentType) || !isDecoratable(body)) {
            return body;
        }
        if (!(request instanceof ServletServerHttpRequest servletRequest)) {
            return body;
        }
        String contextPath = servletRequest.getServletRequest().getContextPath();
        JsonLdDecorator decorator = JsonLdDecorator.linked(new JsonLdIris(baseIri, contextPath, basePath));
        if (body instanceof BusinessObjectResponse) {
            return decorator.object(toMap(body));
        }
        if (body instanceof QueryResultResponse) {
            return decorator.page(toMap(body), requestedType(servletRequest));
        }
        return decorator.type(toMap(body));
    }

    private static boolean isDecoratable(Object body) {
        return body instanceof BusinessObjectResponse
                || body instanceof QueryResultResponse
                || body instanceof TypeDetailResponse;
    }

    /** Matches {@code application/json} and every {@code application/*+json} type except {@code application/problem+json}. */
    private static boolean isPlainJson(MediaType type) {
        if (type == null || !"application".equalsIgnoreCase(type.getType())) {
            return false;
        }
        String subtype = type.getSubtype().toLowerCase(Locale.ROOT);
        return subtype.equals("json") || (subtype.endsWith("+json") && !subtype.equals("problem+json"));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> toMap(Object body) {
        return jsonMapper.convertValue(body, Map.class);
    }

    private static String requestedType(ServletServerHttpRequest request) {
        Map<?, ?> variables =
                (Map<?, ?>) request.getServletRequest().getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        return String.valueOf(variables.get("type"));
    }
}
