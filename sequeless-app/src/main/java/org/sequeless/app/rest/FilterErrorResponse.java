package org.sequeless.app.rest;

import org.sequeless.app.query.filter.FilterProblem;

/**
 * One problem of a filter-language expression, as the {@code errors} member of an {@code invalid-filter} problem lists
 * it, and as a completion's {@code error} reports it. A parse error carries its position, and a semantic problem's
 * position numbers are {@code null}.
 *
 * @param message the human-readable problem
 * @param offset the zero-based character index in the expression, or {@code null}
 * @param line the one-based line of {@code offset}, or {@code null}
 * @param column the one-based column of {@code offset} within its line, or {@code null}
 * @param length the length of the token at {@code offset}, or {@code null}
 */
public record FilterErrorResponse(String message, Integer offset, Integer line, Integer column, Integer length) {

    /**
     * @param problem the problem found; must not be {@code null}
     * @return the wire form of {@code problem}
     */
    static FilterErrorResponse from(FilterProblem problem) {
        return new FilterErrorResponse(
                problem.message(), problem.offset(), problem.line(), problem.column(), problem.length());
    }
}
