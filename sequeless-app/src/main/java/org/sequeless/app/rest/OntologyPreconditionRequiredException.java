package org.sequeless.app.rest;

/**
 * Thrown when the server requires an {@code If-Match} header on an ontology import and the request has none. Mapped to
 * HTTP 428 by {@link OntologyApiExceptionAdvice}.
 *
 * <p>Its own type, not {@link PreconditionRequiredException}: that one also offers a version in the body or the
 * query, which an ontology import does not have.
 */
final class OntologyPreconditionRequiredException extends RuntimeException {

    OntologyPreconditionRequiredException() {
        super("An If-Match header with the current Ontology version is required.");
    }
}
