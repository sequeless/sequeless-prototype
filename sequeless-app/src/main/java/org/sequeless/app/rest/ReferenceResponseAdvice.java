package org.sequeless.app.rest;

import org.springframework.core.MethodParameter;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

/**
 * Adds {@link BusinessObjectResponse#references()} to the object bodies {@link ObjectsController} returns, after the
 * controller has built them. The controller's mapper is static and cannot reach the resolver, so the advice does it on
 * the way out. Delegates to {@link ReferenceAnnotator}.
 *
 * <p>Ordered at 100, before the JSON-LD advice (A-JSONLD, at 200), so that advice sees the references already filled
 * (decision 29). A body that is neither an object nor a browse page is returned unchanged.
 */
@RestControllerAdvice(assignableTypes = ObjectsController.class)
@Order(100)
final class ReferenceResponseAdvice implements ResponseBodyAdvice<Object> {

    private final ReferenceAnnotator annotator;

    /**
     * @param annotator the builder of the references; must not be {@code null}
     */
    ReferenceResponseAdvice(ReferenceAnnotator annotator) {
        this.annotator = annotator;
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
        if (body instanceof BusinessObjectResponse object) {
            return annotator.annotate(object);
        }
        if (body instanceof QueryResultResponse page) {
            return new QueryResultResponse(
                    annotator.annotateAll(page.items()),
                    page.page(),
                    page.size(),
                    page.totalItems(),
                    page.totalPages(),
                    page.facets());
        }
        return body;
    }
}
