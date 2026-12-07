package org.sequeless.app.query.filter;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.filter.api.CompletionEngine;
import org.sequeless.filter.api.CompletionHint;
import org.sequeless.filter.api.CursorPosition;
import org.sequeless.filter.api.FilterNode;
import org.sequeless.filter.api.FilterParseException;
import org.sequeless.filter.api.FilterParser;
import org.sequeless.filter.api.FilterValidator;
import org.sequeless.filter.api.FilterViolation;
import org.sequeless.filter.api.OperatorDefinition;
import org.sequeless.filter.api.OperatorRegistry;
import org.sequeless.filter.api.ParseResult;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;

/**
 * Suggests the next token of a filter-language expression: a field, an operator, a keyword or a value, and the range of
 * the text a chosen suggestion replaces. The parser's partial hint says where the cursor is; the library's engine
 * supplies the candidates at every position but a value, which comes from the {@link FilterValueSource}.
 *
 * <p>Line breaks are replaced by spaces before parsing, which keeps every offset; positions in an error are read back
 * from the text as typed.
 */
public final class FilterCompletionService {

    /** The most suggestions a caller may ask for. */
    static final int MAX_LIMIT = 50;

    private final OperatorRegistry operators;

    /**
     * @param operators the operator registry the parser and the engine read spellings from; must not be {@code null}
     */
    public FilterCompletionService(OperatorRegistry operators) {
        this.operators = Objects.requireNonNull(operators, "operators must not be null");
    }

    /**
     * @param scope the tenant and principal the value source is asked on behalf of; must not be {@code null}
     * @param typeIri the IRI of the browsed type; must not be {@code null}
     * @param registry the fields the expression may name; must not be {@code null}
     * @param values the source of suggested values; must not be {@code null}
     * @param expression the expression, possibly partial; must not be {@code null}
     * @param cursor the cursor's offset, clamped to the expression's length
     * @param limit the most suggestions to return, clamped to 1 to 50
     * @return the completion; never {@code null}
     * @throws InvalidFilterException if the expression is longer than {@link FilterExpressionService#MAX_LENGTH}
     */
    public FilterCompletion complete(
            Scope scope,
            String typeIri,
            QueryFieldRegistry registry,
            FilterValueSource values,
            String expression,
            int cursor,
            int limit) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(typeIri, "typeIri must not be null");
        Objects.requireNonNull(registry, "registry must not be null");
        Objects.requireNonNull(values, "values must not be null");
        Objects.requireNonNull(expression, "expression must not be null");
        if (expression.length() > FilterExpressionService.MAX_LENGTH) {
            throw new InvalidFilterException(List.of(FilterProblem.positionless(
                    "Filter is longer than " + FilterExpressionService.MAX_LENGTH + " characters")));
        }
        String flat = expression.replace('\r', ' ').replace('\n', ' ');
        int at = Math.clamp(cursor, 0, flat.length());
        int max = Math.clamp(limit, 1, MAX_LIMIT);

        boolean complete = false;
        FilterProblem error = null;
        if (!flat.isBlank()) {
            try {
                FilterNode node = FilterParser.parse(flat, operators, registry.fields());
                complete = true;
                List<FilterViolation> violations = FilterValidator.validate(node, operators, registry.fields());
                if (!violations.isEmpty()) {
                    FilterViolation first = violations.get(0);
                    error = locate(expression, flat, first.path(), first.message());
                } else {
                    error = FilterExpressionService.firstNullMisuse(node)
                            .map(field -> locate(
                                    expression,
                                    flat,
                                    field.path(),
                                    "A null value is only valid with 'is'" + " and 'is not', not with '" + field.op()
                                            + "'"))
                            .orElse(null);
                }
            } catch (FilterParseException e) {
                if (!isValidPrefix(flat, e.getOffset())) {
                    error = FilterExpressionService.positioned(expression, e.getOffset(), e.getMessage());
                }
            }
        }

        ParseResult partial = partialParse(flat, at, registry);
        if (partial instanceof ParseResult.Partial partialResult) {
            return suggest(scope, typeIri, registry, values, flat, at, max, partialResult.hint(), complete, error);
        }
        return new FilterCompletion(complete, at, at, List.of(), error);
    }

    private ParseResult partialParse(String flat, int at, QueryFieldRegistry registry) {
        try {
            return FilterParser.parsePartial(flat, at, operators, registry.fields());
        } catch (FilterParseException e) {
            return null;
        }
    }

    private FilterCompletion suggest(
            Scope scope,
            String typeIri,
            QueryFieldRegistry registry,
            FilterValueSource values,
            String flat,
            int at,
            int limit,
            CompletionHint hint,
            boolean complete,
            FilterProblem error) {
        CursorPosition position = hint.getPosition();
        String fieldPath = hint.getFieldPath();
        List<FilterCompletion.Suggestion> suggestions = new ArrayList<>();
        int from;
        int to;
        switch (position) {
            case FIELD, BOOLEAN_OP -> {
                from = wordStart(flat, at);
                to = wordEnd(flat, at);
                String prefix = flat.substring(from, at);
                for (String candidate : candidates(flat, at, registry)) {
                    if (startsWith(candidate, prefix)) {
                        suggestions.add(
                                position == CursorPosition.FIELD
                                        ? fieldSuggestion(candidate, registry)
                                        : new FilterCompletion.Suggestion("keyword", candidate, candidate, null));
                    }
                }
            }
            case OPERATOR -> {
                int pathEnd = fieldPath == null ? at : pathEnd(flat, fieldPath, at);
                from = Math.min(skipSpaces(flat, pathEnd, at), at);
                to = wordEnd(flat, at);
                String prefix = flat.substring(from, at);
                List<String> permitted = registry.permittedOperators(fieldPath == null ? "" : fieldPath);
                for (String candidate : candidates(flat, at, registry)) {
                    if (startsWith(candidate, prefix) && permits(candidate, permitted)) {
                        suggestions.add(new FilterCompletion.Suggestion("operator", candidate, candidate, null));
                    }
                }
            }
            case VALUE -> {
                int quote = openQuote(flat, at);
                if (quote >= 0) {
                    from = quote;
                    to = at < flat.length() && flat.charAt(at) == '\'' ? at + 1 : at;
                    suggestions.addAll(valueSuggestions(
                            scope, typeIri, registry, values, fieldPath, flat.substring(quote + 1, at), limit));
                } else {
                    from = wordStart(flat, at);
                    to = wordEnd(flat, at);
                    suggestions.addAll(valueSuggestions(
                            scope, typeIri, registry, values, fieldPath, flat.substring(from, at), limit));
                }
            }
            default -> {
                from = at;
                to = at;
            }
        }
        List<FilterCompletion.Suggestion> capped =
                suggestions.size() > limit ? suggestions.subList(0, limit) : suggestions;
        return new FilterCompletion(complete, from, to, capped, error);
    }

    private List<String> candidates(String flat, int at, QueryFieldRegistry registry) {
        return new CompletionEngine(operators, registry.fields()).complete(flat, at);
    }

    private FilterCompletion.Suggestion fieldSuggestion(String candidate, QueryFieldRegistry registry) {
        if ("any".equals(candidate)) {
            return new FilterCompletion.Suggestion("keyword", candidate, candidate, null);
        }
        String kind = candidate.contains(".") ? "path" : "field";
        String detail =
                registry.find(candidate).map(FilterCompletionService::detailOf).orElse(null);
        return new FilterCompletion.Suggestion(kind, candidate, candidate, detail);
    }

    private List<FilterCompletion.Suggestion> valueSuggestions(
            Scope scope,
            String typeIri,
            QueryFieldRegistry registry,
            FilterValueSource values,
            String fieldPath,
            String prefix,
            int limit) {
        Optional<QueryFieldRegistry.Entry> entry = fieldPath == null ? Optional.empty() : registry.find(fieldPath);
        if (entry.isEmpty() || entry.get().property() instanceof RelationshipDefinition) {
            return List.of();
        }
        QueryFieldRegistry.Entry field = entry.get();
        List<String> texts;
        if (field.fixedValues().isEmpty()) {
            String type = field instanceof QueryFieldRegistry.Via via
                    ? via.relationship().targetTypeIri()
                    : typeIri;
            texts = values.values(scope, type, shortName(field.property().iri()), prefix, limit);
        } else {
            texts = field.fixedValues().stream()
                    .filter(value -> startsWith(value, prefix))
                    .toList();
        }
        boolean bare = isNumericOrBoolean(field.property());
        return texts.stream()
                .limit(limit)
                .map(text -> new FilterCompletion.Suggestion("value", text, bare ? text : quoted(text), null))
                .toList();
    }

    private boolean permits(String candidate, List<String> permitted) {
        Optional<OperatorDefinition> operator = operators.findByCanonicalOrAlias(candidate);
        return operator.isPresent() && permitted.contains(operator.get().getCanonicalName());
    }

    /**
     * Locates a semantic problem at the first whole-word occurrence of {@code path} in the text, which is where the field
     * the problem concerns is written. A problem whose field the text does not show is placed at the start.
     */
    private static FilterProblem locate(String expression, String flat, String path, String message) {
        int at = wholeWordIndex(flat, path);
        FilterProblem position = FilterExpressionService.positioned(expression, at, message);
        return new FilterProblem(message, position.offset(), position.line(), position.column(), path.length());
    }

    private static int wholeWordIndex(String flat, String word) {
        int index = flat.indexOf(word);
        while (index >= 0) {
            int after = index + word.length();
            boolean bounded = (index == 0 || !FilterExpressionService.isWordChar(flat.charAt(index - 1)))
                    && (after >= flat.length() || !FilterExpressionService.isWordChar(flat.charAt(after)));
            if (bounded && countQuotes(flat, 0, index) % 2 == 0) {
                return index;
            }
            index = flat.indexOf(word, index + 1);
        }
        return 0;
    }

    /**
     * A parse error is a valid prefix when it lies at the end of the text, in the last word typed (which is still being
     * written), or at a quote that is never closed (a value still being typed, which may contain spaces); only an error
     * in a finished part of the text is reported.
     */
    private static boolean isValidPrefix(String flat, int offset) {
        if (offset < flat.length()
                && flat.charAt(offset) == '\''
                && countQuotes(flat, offset, flat.length()) % 2 == 1) {
            return true;
        }
        int end = flat.length();
        while (end > 0 && flat.charAt(end - 1) == ' ') {
            end--;
        }
        if (offset >= end) {
            return true;
        }
        int lastWordStart = flat.lastIndexOf(' ', end - 1) + 1;
        return offset >= lastWordStart;
    }

    private static int wordStart(String flat, int at) {
        int from = at;
        while (from > 0 && FilterExpressionService.isWordChar(flat.charAt(from - 1))) {
            from--;
        }
        return from;
    }

    private static int wordEnd(String flat, int at) {
        int to = at;
        while (to < flat.length() && FilterExpressionService.isWordChar(flat.charAt(to))) {
            to++;
        }
        return to;
    }

    private static int pathEnd(String flat, String fieldPath, int at) {
        int index = flat.lastIndexOf(fieldPath, at);
        return index < 0 ? at : index + fieldPath.length();
    }

    private static int skipSpaces(String flat, int from, int limit) {
        int index = from;
        while (index < limit && flat.charAt(index) == ' ') {
            index++;
        }
        return index;
    }

    /**
     * @return the index of the quote that opens the value being typed at {@code at}, or {@code -1} when none is open
     */
    private static int openQuote(String flat, int at) {
        for (int i = at - 1; i >= 0; i--) {
            if (flat.charAt(i) == '\'') {
                return flat.substring(i + 1, at).indexOf('\'') < 0 ? i : -1;
            }
        }
        return -1;
    }

    /**
     * @return the number of single quotes in {@code [from, to)}; an odd count from an opening quote means it is unclosed
     *     (a doubled quote inside a value counts two and leaves the parity alone)
     */
    private static int countQuotes(String flat, int from, int to) {
        int count = 0;
        for (int i = from; i < to; i++) {
            if (flat.charAt(i) == '\'') {
                count++;
            }
        }
        return count;
    }

    private static boolean startsWith(String candidate, String prefix) {
        return candidate.regionMatches(true, 0, prefix, 0, prefix.length());
    }

    private static boolean isNumericOrBoolean(PropertyDefinition property) {
        if (!(property instanceof AttributeDefinition attribute)) {
            return false;
        }
        Datatype datatype = attribute.datatype();
        return switch (datatype) {
            case INTEGER, LONG, DECIMAL, DOUBLE, BOOLEAN -> true;
            case STRING, ANY_URI, TIME, DURATION, DATE, DATE_TIME -> false;
        };
    }

    private static String quoted(String text) {
        return "'" + text.replace("'", "''") + "'";
    }

    private static String detailOf(QueryFieldRegistry.Entry entry) {
        return switch (entry) {
            case QueryFieldRegistry.Via via -> "via " + via.relationship().label();
            case QueryFieldRegistry.State state -> "lifecycle state";
            case QueryFieldRegistry.Direct direct ->
                switch (direct.property()) {
                    case RelationshipDefinition relationship ->
                        "relationship to " + shortName(relationship.targetTypeIri());
                    case AttributeDefinition attribute ->
                        attribute.datatype().name().toLowerCase(Locale.ROOT);
                };
        };
    }

    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
