package org.sequeless.app.config;

import jakarta.servlet.http.HttpServletRequest;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.apache.jena.rdf.model.Model;
import org.apache.jena.rdf.model.ModelFactory;
import org.apache.jena.riot.Lang;
import org.apache.jena.riot.RDFParser;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.rest.QueryResultResponse;
import org.sequeless.app.rest.TypeDetailResponse;
import org.sequeless.app.rest.jsonld.JsonLdDecorator;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.sequeless.app.rest.jsonld.TypeContexts;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpOutputMessage;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.HandlerMapping;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes the object, page and type detail responses as Turtle for {@code text/turtle}. It writes no other body class
 * and reads nothing.
 *
 * <p>The body is decorated in inline mode, so every {@code @context} is a map and no context URL is fetched. Jackson
 * serialises that map. The Jena JSON-LD 1.1 reader parses it against a base, and Jena writes Turtle. The prefixes are
 * {@code api}, {@code hydra}, {@code xsd} and the ontology's own prefixes.
 *
 * <p>The base is {@code sequeless.api.base-iri} when set. Otherwise it is the request URL, which the relative IRIs
 * resolve against, and the response is marked {@code Cache-Control: no-store}.
 *
 * <p>This class is the only main class of the module that imports Jena.
 */
final class JsonLdTurtleConverter implements HttpMessageConverter<Object> {

    private static final MediaType TURTLE = MediaType.parseMediaType("text/turtle");
    private static final String API = "https://sequeless.dev/ns/api#";
    private static final String HYDRA = "http://www.w3.org/ns/hydra/core#";
    private static final String XSD = "http://www.w3.org/2001/XMLSchema#";

    private final JsonMapper jsonMapper;
    private final MetaModelService metaModelService;
    private final String baseIri;
    private final String basePath;

    /**
     * @param jsonMapper the mapper that serialises the decorated map; must not be {@code null}
     * @param metaModelService the use case that describes each type and the ontology prefixes; must not be {@code null}
     * @param baseIri the base IRI from {@code sequeless.api.base-iri}; blank when unset
     * @param basePath the API base path from {@code sequeless.api.base-path}
     */
    JsonLdTurtleConverter(JsonMapper jsonMapper, MetaModelService metaModelService, String baseIri, String basePath) {
        this.jsonMapper = jsonMapper;
        this.metaModelService = metaModelService;
        this.baseIri = baseIri == null ? "" : baseIri.trim();
        this.basePath = basePath;
    }

    @Override
    public boolean canRead(Class<?> clazz, MediaType mediaType) {
        return false;
    }

    @Override
    public boolean canWrite(Class<?> clazz, MediaType mediaType) {
        return isDecoratable(clazz) && (mediaType == null || mediaType.isCompatibleWith(TURTLE));
    }

    @Override
    public List<MediaType> getSupportedMediaTypes() {
        return List.of(TURTLE);
    }

    /**
     * @throws UnsupportedOperationException always: this converter reads no body
     */
    @Override
    public Object read(Class<? extends Object> clazz, HttpInputMessage inputMessage) {
        throw new UnsupportedOperationException("The Turtle converter reads no request body");
    }

    @Override
    public void write(Object body, MediaType contentType, HttpOutputMessage outputMessage) throws IOException {
        HttpServletRequest request = currentRequest();
        String contextPath = request == null ? "" : request.getContextPath();
        String base = baseIri.isBlank() ? requestUrl(request) : baseIri;
        Scope scope = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
        JsonLdDecorator decorator = JsonLdDecorator.inline(
                new JsonLdIris(baseIri, contextPath, basePath),
                name -> TypeContexts.of(
                        metaModelService.describeType(scope, name).type()));
        String json = jsonMapper.writeValueAsString(decorate(body, decorator, requestedType(request)));

        Model model = ModelFactory.createModelForGraph(
                RDFParser.fromString(json, Lang.JSONLD11).base(base).toGraph());
        model.setNsPrefixes(prefixes(metaModelService.schema(scope).prefixes()));
        ByteArrayOutputStream turtle = new ByteArrayOutputStream();
        model.write(turtle, "TURTLE");

        outputMessage.getHeaders().setContentType(contentType == null ? TURTLE : contentType);
        if (baseIri.isBlank()) {
            outputMessage.getHeaders().setCacheControl("no-store");
        }
        outputMessage.getBody().write(turtle.toByteArray());
    }

    private static boolean isDecoratable(Class<?> clazz) {
        return BusinessObjectResponse.class.isAssignableFrom(clazz)
                || QueryResultResponse.class.isAssignableFrom(clazz)
                || TypeDetailResponse.class.isAssignableFrom(clazz);
    }

    private Map<String, Object> decorate(Object body, JsonLdDecorator decorator, String requestedType) {
        if (body instanceof BusinessObjectResponse) {
            return decorator.object(toMap(body));
        }
        if (body instanceof QueryResultResponse) {
            return decorator.page(toMap(body), requestedType);
        }
        return decorator.type(toMap(body));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> toMap(Object body) {
        return jsonMapper.convertValue(body, Map.class);
    }

    /** The ontology's prefixes, with the API's own prefixes taking precedence over a clash. */
    private static Map<String, String> prefixes(Map<String, String> ontologyPrefixes) {
        Map<String, String> prefixes = new LinkedHashMap<>();
        prefixes.put("api", API);
        prefixes.put("hydra", HYDRA);
        prefixes.put("xsd", XSD);
        ontologyPrefixes.forEach(prefixes::putIfAbsent);
        return prefixes;
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes
                ? attributes.getRequest()
                : null;
    }

    private static String requestUrl(HttpServletRequest request) {
        if (request == null) {
            throw new IllegalStateException("A Turtle response needs a base IRI or a request URL");
        }
        return request.getRequestURL().toString();
    }

    private static String requestedType(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        Object variables = request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        return variables instanceof Map<?, ?> map ? String.valueOf(map.get("type")) : null;
    }
}
