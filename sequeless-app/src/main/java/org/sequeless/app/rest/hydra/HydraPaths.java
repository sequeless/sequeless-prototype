package org.sequeless.app.rest.hydra;

/**
 * The two paths of the Hydra discovery surface, relative to the servlet context path and the API base path. The IRIs
 * of the documents are built from them by {@link org.sequeless.app.rest.jsonld.JsonLdIris#iri(String)}, the same
 * function that builds object {@code @id} values, so the two rules cannot differ.
 */
final class HydraPaths {

    /** The path of the entry point document. */
    static final String ENTRY_POINT = "/entrypoint";

    /** The path of the ApiDocumentation document. */
    static final String API_DOCUMENTATION = "/doc";

    private HydraPaths() {}
}
