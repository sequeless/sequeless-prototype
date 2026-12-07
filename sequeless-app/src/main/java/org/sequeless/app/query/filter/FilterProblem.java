package org.sequeless.app.query.filter;

/**
 * One problem with a filter-language expression. A parse error has a position; a semantic problem usually has none, and
 * then the four position numbers are {@code null}.
 *
 * @param message the human-readable problem
 * @param offset the zero-based character index in the expression, or {@code null}
 * @param line the one-based line of {@code offset}, or {@code null}
 * @param column the one-based column of {@code offset} within its line, or {@code null}
 * @param length the length of the token at {@code offset}, or {@code null}
 */
public record FilterProblem(String message, Integer offset, Integer line, Integer column, Integer length) {

    /**
     * @param message the human-readable problem
     * @return a problem with no position
     */
    public static FilterProblem positionless(String message) {
        return new FilterProblem(message, null, null, null, null);
    }
}
