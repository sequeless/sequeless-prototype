package org.sequeless.app.admin;

/**
 * Thrown when an import names an expected Ontology version that is not the current one: the caller edited a copy the
 * ontology has since moved past. The REST boundary maps it to HTTP 409 and reports the current version, so the client
 * can fetch the new text and merge.
 */
public final class StaleOntologyException extends RuntimeException {

    private final long currentVersion;

    /**
     * @param currentVersion the version the ontology is at now
     */
    public StaleOntologyException(long currentVersion) {
        super("The ontology is at version " + currentVersion + ", not the version the import expected");
        this.currentVersion = currentVersion;
    }

    /**
     * @return the version the ontology is at now
     */
    public long currentVersion() {
        return currentVersion;
    }
}
