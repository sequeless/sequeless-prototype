package org.sequeless.app.query.filter;

import java.util.List;
import java.util.Objects;

/**
 * A filter-language expression that does not parse, names an unknown field, or uses an operator its field does not
 * accept. The REST layer answers it with a 400 {@code invalid-filter} problem whose {@code errors} lists every problem.
 */
public final class InvalidFilterException extends RuntimeException {

    private final List<FilterProblem> problems;

    /**
     * @param problems the problems found; must not be {@code null} or empty
     * @throws IllegalArgumentException if {@code problems} is empty
     */
    public InvalidFilterException(List<FilterProblem> problems) {
        super(messageOf(Objects.requireNonNull(problems, "problems must not be null")));
        this.problems = List.copyOf(problems);
    }

    /**
     * @return the problems, in the order they were found; never empty
     */
    public List<FilterProblem> problems() {
        return problems;
    }

    private static String messageOf(List<FilterProblem> problems) {
        if (problems.isEmpty()) {
            throw new IllegalArgumentException("an InvalidFilterException needs at least one problem");
        }
        return problems.get(0).message();
    }
}
