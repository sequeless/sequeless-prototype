package org.sequeless.app.expression;

/**
 * A dry run names a transition that the type's state machine does not declare, or names a type that has no state
 * machine. The REST layer renders it as a {@code transition-not-found} problem with status 404.
 */
public final class TransitionNotFoundException extends RuntimeException {

    /**
     * @param message the problem, naming the transition or the type
     */
    public TransitionNotFoundException(String message) {
        super(message);
    }
}
