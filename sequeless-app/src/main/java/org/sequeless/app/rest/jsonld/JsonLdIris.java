package org.sequeless.app.rest.jsonld;

/**
 * Builds the IRIs of the REST bodies: the {@code @id} values of the JSON-LD bodies and the Hydra discovery documents,
 * their links and their templates. This is the one function that turns a path into an IRI. An IRI is the configured
 * base IRI, the servlet context path, the API base path and the resource path, in that order. Pure string logic with
 * no Spring types.
 *
 * <p>With no base IRI, the result is relative and starts with the context path. The IRI never comes from the
 * {@code Host} header.
 */
public final class JsonLdIris {

    private final String prefix;

    /**
     * @param baseIri the configured base IRI, from {@code sequeless.api.base-iri}; {@code null} or blank means none
     * @param contextPath the servlet context path, {@code ""} for the root context
     * @param basePath the configured API base path, from {@code sequeless.api.base-path}; {@code null} or blank means
     *     the root
     */
    public JsonLdIris(String baseIri, String contextPath, String basePath) {
        this.prefix = withoutTrailingSlash(baseIri == null ? "" : baseIri.trim())
                + (contextPath == null ? "" : contextPath)
                + withoutTrailingSlash(basePath == null ? "" : basePath.trim());
    }

    /**
     * @param path the resource path, starting with {@code /}, for example {@code /objects/Task/1}
     * @return the IRI of the resource
     */
    public String iri(String path) {
        return prefix + path;
    }

    private static String withoutTrailingSlash(String value) {
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }
}
