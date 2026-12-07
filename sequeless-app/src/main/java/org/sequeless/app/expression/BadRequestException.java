package org.sequeless.app.expression;

/**
 * A dry run or expression check request the server cannot accept. Examples are an unknown state or property, and a
 * value that does not fit its property's datatype. An expression that is blank or too long is refused too. The REST layer renders it as a {@code
 * bad-request} problem with status 400.
 */
public final class BadRequestException extends RuntimeException {

    /**
     * @param message the problem, naming what the request got wrong
     */
    public BadRequestException(String message) {
        super(message);
    }
}
