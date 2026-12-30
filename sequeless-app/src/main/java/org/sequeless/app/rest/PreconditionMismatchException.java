package org.sequeless.app.rest;

/**
 * Thrown by {@link ObjectsController} when a request that edits, deletes or fires a transition on an object supplies
 * both a version in its body or query and an {@code If-Match} header, and the two disagree. There
 * is no existing generic "bad request" exception type in {@code org.sequeless.store.core} to reuse for
 * this — this is a REST-level precondition check, not a core use-case concern. Mapped by {@link
 * ApiExceptionAdvice} to HTTP 400 (Bad Request).
 *
 * <p>Package-private: nothing outside {@code org.sequeless.app.rest} has a reason to throw or
 * catch it.
 */
final class PreconditionMismatchException extends RuntimeException {

    /**
     * @param versionName what the message calls the version that disagrees with {@code If-Match}, such as "Body
     *     version"
     * @param suppliedVersion that version
     * @param ifMatchVersion the version in the {@code If-Match} header
     */
    PreconditionMismatchException(String versionName, long suppliedVersion, long ifMatchVersion) {
        super(versionName + " " + suppliedVersion + " does not match If-Match version " + ifMatchVersion);
    }
}
