package org.sequeless.app.rest;

/**
 * Thrown by {@link ObjectsController} when a request that edits, deletes or fires a transition on an object resolves an
 * expected version below 1. The core requires an expected version of at least 1, so the REST
 * boundary refuses a lower one before the core sees it. Mapped by {@link ApiExceptionAdvice} to HTTP 400 (Bad Request).
 *
 * <p>Package-private: nothing outside {@code org.sequeless.app.rest} has a reason to throw or catch it.
 */
final class InvalidVersionException extends RuntimeException {

    /**
     * @param version the resolved version, which is below 1
     */
    InvalidVersionException(long version) {
        super("Version must be at least 1, but was " + version);
    }
}
