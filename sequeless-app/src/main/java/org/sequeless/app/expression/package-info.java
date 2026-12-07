/**
 * Transition dry runs and expression checks, the logic behind the dry-run and expression validation endpoints.
 *
 * <p>The classes here take the released {@link org.sequeless.expression.api.ExpressionPort} and the schema and
 * behaviour definitions. They store, fire, render and apply nothing. They never depend on the core use cases of the
 * store library. {@link org.sequeless.app.expression.GuardContexts} repeats the guard context rules of the released
 * state machine interpreter, and a parity test pins them. The REST adapters in {@code
 * org.sequeless.app.rest} map these results onto their wire shapes.
 */
package org.sequeless.app.expression;
