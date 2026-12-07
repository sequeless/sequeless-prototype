package org.sequeless.app.rest;

/**
 * JSON body of {@code GET /api/settings}: a fixed whitelist of non-secret settings the application
 * runs with. It carries no URL, user name, password or connection string.
 *
 * @param apiBasePath the path prefix the REST controllers are served under
 * @param authorization the authorization adapter
 * @param ontology the ontology reasoner
 * @param validation the validation adapter
 * @param expression the expression adapter
 * @param persistence the persistence adapter
 * @param automation the automation adapter and whether an automation port is running
 * @param jsonLd whether JSON-LD responses are enabled
 */
public record SettingsResponse(
        String apiBasePath,
        Adapter authorization,
        Ontology ontology,
        Adapter validation,
        Adapter expression,
        Adapter persistence,
        Automation automation,
        JsonLd jsonLd) {

    /**
     * An adapter selection.
     *
     * @param adapter the adapter name, or {@code null} when none is configured
     */
    public record Adapter(String adapter) {}

    /**
     * The ontology settings.
     *
     * @param reasoner the reasoner, {@code owl}, {@code rdfs} or {@code none}
     */
    public record Ontology(String reasoner) {}

    /**
     * The automation settings.
     *
     * @param adapter the automation adapter, {@code none} when unset
     * @param running whether an automation port bean is present
     */
    public record Automation(String adapter, boolean running) {}

    /**
     * The JSON-LD settings.
     *
     * @param enabled whether JSON-LD responses are enabled
     */
    public record JsonLd(boolean enabled) {}
}
