package org.sequeless.app.rest;

/**
 * Thrown when an ontology request is malformed: an {@code If-Match} value that is not a version, or an unknown {@code
 * mode}. Mapped to HTTP 400 by {@link OntologyApiExceptionAdvice}.
 */
final class InvalidOntologyRequestException extends RuntimeException {

    InvalidOntologyRequestException(String message) {
        super(message);
    }
}
