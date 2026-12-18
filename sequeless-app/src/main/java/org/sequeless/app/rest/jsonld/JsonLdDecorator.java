package org.sequeless.app.rest.jsonld;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;

/**
 * Adds the JSON-LD keys to a body that is already a plain map: {@code @context}, {@code @id} and {@code @type}, first
 * and in this order. The existing keys keep their name, value and order. Pure logic with no Spring, Jackson or Jena
 * types.
 *
 * <p>Two modes differ only in the {@code @context} of an object. {@link #linked} points it at the type context URL.
 * {@link #inline} embeds the type context map, so a parser never fetches a document. The page and type detail
 * contexts are always inline.
 */
public final class JsonLdDecorator {

    /** How an object refers to its type context. */
    public enum Mode {
        /** The {@code @context} of an object is the URL of its type context document. */
        LINKED,
        /** The {@code @context} of an object is the type context map itself. */
        INLINE
    }

    private static final Map<String, Object> PAGE_CONTEXT = ordered(
            "@version", 1.1,
            "hydra", "http://www.w3.org/ns/hydra/core#",
            "api", "https://sequeless.org/ns/api#",
            "rdfs", "http://www.w3.org/2000/01/rdf-schema#",
            "items", ordered("@id", "hydra:member", "@container", "@set"),
            "totalItems", "hydra:totalItems",
            "page", "api:page",
            "size", "api:size",
            "totalPages", "api:totalPages",
            "facets", ordered("@id", "api:facets", "@type", "@json"));

    private static final Map<String, Object> TYPE_DETAIL_CONTEXT = ordered(
            "@version", 1.1,
            "@vocab", "https://sequeless.org/ns/api#",
            "api", "https://sequeless.org/ns/api#",
            "rdfs", "http://www.w3.org/2000/01/rdf-schema#",
            "iri", "@id",
            "label", "rdfs:label");

    private final JsonLdIris iris;
    private final Mode mode;
    private final Function<String, Map<String, Object>> typeContexts;
    private final Map<String, Map<String, Object>> inlineContexts = new HashMap<>();

    private JsonLdDecorator(JsonLdIris iris, Mode mode, Function<String, Map<String, Object>> typeContexts) {
        this.iris = Objects.requireNonNull(iris, "iris must not be null");
        this.mode = mode;
        this.typeContexts = typeContexts;
    }

    /**
     * @param iris the builder of the {@code @id} values for this request; must not be {@code null}
     * @return a decorator whose objects point at the type context URL
     */
    public static JsonLdDecorator linked(JsonLdIris iris) {
        return new JsonLdDecorator(iris, Mode.LINKED, null);
    }

    /**
     * @param iris the builder of the {@code @id} values for this request; must not be {@code null}
     * @param typeContexts the type context map of a short type name; called at most once per name for each decorator
     * @return a decorator whose objects embed their type context
     */
    public static JsonLdDecorator inline(JsonLdIris iris, Function<String, Map<String, Object>> typeContexts) {
        return new JsonLdDecorator(iris, Mode.INLINE, Objects.requireNonNull(typeContexts, "typeContexts"));
    }

    /**
     * @param object a {@code BusinessObjectResponse} as a map, with its {@code references} filled
     * @return the object with {@code @context}, {@code @id} and {@code @type} first; every reference gains an
     *     {@code @id}
     */
    public Map<String, Object> object(Map<String, Object> object) {
        String type = String.valueOf(object.get("type"));
        Map<String, Object> decorated = new LinkedHashMap<>();
        decorated.put("@context", contextOf(type));
        decorated.put("@id", iris.iri("/objects/" + segment(type) + "/" + object.get("id")));
        decorated.put("@type", object.get("typeIri"));
        for (Map.Entry<String, Object> entry : object.entrySet()) {
            Object value = entry.getValue();
            if ("references".equals(entry.getKey()) && value instanceof Map<?, ?>) {
                value = referencesWithIds(asMap(value));
            }
            decorated.put(entry.getKey(), value);
        }
        return decorated;
    }

    /**
     * @param page a {@code QueryResultResponse} as a map
     * @param requestedType the {@code type} path variable of the request, as the client wrote it: a short name or a
     *     full IRI
     * @return the page with an inline context, {@code @id} without the query string, the {@code hydra:Collection}
     *     type, every item decorated as an object, and {@code hydra:search}: the Browse {@link IriTemplate} of the
     *     type, the same template the entry point lists for it
     */
    public Map<String, Object> page(Map<String, Object> page, String requestedType) {
        Map<String, Object> decorated = new LinkedHashMap<>();
        decorated.put("@context", PAGE_CONTEXT);
        decorated.put("@id", iris.iri("/objects/" + segment(requestedType)));
        decorated.put("@type", "hydra:Collection");
        for (Map.Entry<String, Object> entry : page.entrySet()) {
            Object value = entry.getValue();
            if ("items".equals(entry.getKey()) && value instanceof List<?> items) {
                value = items.stream().map(item -> object(asMap(item))).toList();
            }
            decorated.put(entry.getKey(), value);
        }
        decorated.put("hydra:search", IriTemplate.browse(requestedType, iris).toJsonLd());
        return decorated;
    }

    /**
     * @param detail a {@code TypeDetailResponse} as a map
     * @return the detail with the inline type detail context and the {@code api:Type} type; its {@code iri} key is an
     *     alias of {@code @id} in that context
     */
    public Map<String, Object> type(Map<String, Object> detail) {
        Map<String, Object> decorated = new LinkedHashMap<>();
        decorated.put("@context", TYPE_DETAIL_CONTEXT);
        decorated.put("@type", "api:Type");
        decorated.putAll(detail);
        return decorated;
    }

    private Object contextOf(String type) {
        if (mode == Mode.LINKED) {
            return iris.iri("/types/" + segment(type) + "/context");
        }
        return inlineContexts.computeIfAbsent(type, typeContexts);
    }

    private Map<String, Object> referencesWithIds(Map<String, Object> references) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : references.entrySet()) {
            Object value = entry.getValue();
            result.put(
                    entry.getKey(),
                    value instanceof List<?> targets
                            ? targets.stream()
                                    .map(target -> withAtId(asMap(target)))
                                    .toList()
                            : withAtId(asMap(value)));
        }
        return result;
    }

    private Map<String, Object> withAtId(Map<String, Object> reference) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("@id", iris.iri("/objects/" + segment(reference.get("type")) + "/" + reference.get("id")));
        result.putAll(reference);
        return result;
    }

    /** Encodes one path segment. Short names and ids pass unchanged; an IRI given as a type does not break the path. */
    private static String segment(Object value) {
        return URLEncoder.encode(String.valueOf(value), StandardCharsets.UTF_8).replace("+", "%20");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }

    private static Map<String, Object> ordered(Object... keysAndValues) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < keysAndValues.length; i += 2) {
            map.put((String) keysAndValues[i], keysAndValues[i + 1]);
        }
        return map;
    }
}
