package org.sequeless.app.query.filter;

import java.util.List;
import java.util.Objects;

/**
 * The answer to a completion request: whether the text is a whole filter, the range a chosen suggestion replaces, the
 * suggestions, and the error the text carries, if any.
 *
 * @param complete whether the whole text parses as a filter
 * @param replaceFrom the zero-based offset where a chosen suggestion's text starts; {@code <= replaceTo}
 * @param replaceTo the zero-based offset where the replaced text ends
 * @param suggestions the candidates, in order, at most the requested limit
 * @param error the problem the text carries, or {@code null} when it parses or is a valid prefix; its numbers are never
 *     {@code null}
 */
public record FilterCompletion(
        boolean complete, int replaceFrom, int replaceTo, List<Suggestion> suggestions, FilterProblem error) {

    public FilterCompletion {
        Objects.requireNonNull(suggestions, "suggestions must not be null");
        suggestions = List.copyOf(suggestions);
    }

    /**
     * One candidate.
     *
     * @param kind {@code field}, {@code path}, {@code operator}, {@code keyword} or {@code value}
     * @param text the candidate as shown
     * @param insert the text to put in place of the replaced range
     * @param detail the lower-case datatype, {@code relationship to <Type>}, {@code via <relationship label>}, or
     *     {@code null}
     */
    public record Suggestion(String kind, String text, String insert, String detail) {}
}
