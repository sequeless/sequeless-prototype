package org.sequeless.app.rest;

/**
 * Thrown by {@link ObjectsController} when a request that edits, deletes or fires a transition on an object supplies
 * no version: neither an {@code If-Match} header nor the version that its operation takes in the body or the query.
 * The core needs an expected version, so the REST boundary must resolve one before it can call in. Mapped by {@link
 * ApiExceptionAdvice} to HTTP 428 (Precondition Required).
 *
 * <p>Package-private: this is a REST-level precondition check, not a core use-case concern, so
 * nothing outside {@code org.sequeless.app.rest} has a reason to throw or catch it.
 */
final class PreconditionRequiredException extends RuntimeException {

    /**
     * @param versionSource where the operation takes its version other than {@code If-Match}, such as "a body
     *     'version'"
     */
    PreconditionRequiredException(String versionSource) {
        super("A version is required: supply either " + versionSource + " or an 'If-Match' header");
    }
}
