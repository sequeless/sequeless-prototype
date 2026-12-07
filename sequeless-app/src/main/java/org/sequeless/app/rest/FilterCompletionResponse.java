package org.sequeless.app.rest;

import java.util.List;
import org.sequeless.app.query.filter.FilterCompletion;

/**
 * The answer to a filter-completion request: whether the text is a whole filter, the range a chosen suggestion replaces,
 * the suggestions, and the error the text carries, if any.
 *
 * @param complete whether the whole text parses as a filter
 * @param replaceFrom the zero-based offset where the replaced text starts
 * @param replaceTo the zero-based offset where the replaced text ends
 * @param suggestions the candidates, in order
 * @param error the problem the text carries, or {@code null}; its position numbers are never {@code null}
 */
public record FilterCompletionResponse(
        boolean complete, int replaceFrom, int replaceTo, List<Suggestion> suggestions, FilterErrorResponse error) {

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

    /**
     * @param completion the completion the query service computed; must not be {@code null}
     * @return the wire form of {@code completion}
     */
    static FilterCompletionResponse from(FilterCompletion completion) {
        return new FilterCompletionResponse(
                completion.complete(),
                completion.replaceFrom(),
                completion.replaceTo(),
                completion.suggestions().stream()
                        .map(suggestion -> new Suggestion(
                                suggestion.kind(), suggestion.text(), suggestion.insert(), suggestion.detail()))
                        .toList(),
                completion.error() == null ? null : FilterErrorResponse.from(completion.error()));
    }
}
