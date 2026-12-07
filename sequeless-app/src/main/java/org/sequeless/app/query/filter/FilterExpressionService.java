package org.sequeless.app.query.filter;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.filter.api.AndFilter;
import org.sequeless.filter.api.AnyFilter;
import org.sequeless.filter.api.AnyFilterExpander;
import org.sequeless.filter.api.FieldFilter;
import org.sequeless.filter.api.FilterNode;
import org.sequeless.filter.api.FilterParseException;
import org.sequeless.filter.api.FilterParser;
import org.sequeless.filter.api.FilterValidator;
import org.sequeless.filter.api.FilterViolation;
import org.sequeless.filter.api.OperatorRegistry;
import org.sequeless.filter.api.OrFilter;

/**
 * Parses a filter-language expression into a checked tree: parse, validate against the registry's permitted operators,
 * reject a JSON null on any operator but {@code is} and {@code is not}, and expand each {@code any} over the direct
 * fields whose values fit it.
 *
 * <p>Every problem is reported as an {@link InvalidFilterException}. A parse error carries its position in the expression
 * as typed, even when the text has line breaks; a semantic problem has none.
 */
public final class FilterExpressionService {

    /** The longest expression accepted, in characters. */
    public static final int MAX_LENGTH = 2000;

    private final OperatorRegistry operators;

    /**
     * Decides whether one value fits one field: whether it can be coerced to the field's datatype. The query service
     * supplies it, because the coercion belongs with the other value rules.
     */
    @FunctionalInterface
    public interface ValueFit {

        /**
         * @param entry the field the value would be compared with; must not be {@code null}
         * @param value the JSON value of the condition, which may be a JSON array; must not be {@code null}
         * @return whether the value coerces to the field's datatype
         */
        boolean fits(QueryFieldRegistry.Entry entry, JsonNode value);
    }

    /**
     * @param operators the operator registry the parser reads spellings from; must not be {@code null}
     */
    public FilterExpressionService(OperatorRegistry operators) {
        this.operators = Objects.requireNonNull(operators, "operators must not be null");
    }

    /**
     * @param text the expression as the caller sent it; must not be {@code null}
     * @param registry the fields the expression may name; must not be {@code null}
     * @param fit decides which values an {@code any} expansion keeps for each field; must not be {@code null}
     * @return the checked tree, with no {@link AnyFilter} left in it
     * @throws InvalidFilterException if the text is too long, does not parse, names an unknown field, uses an operator
     *     its field does not accept, gives a null to an operator other than {@code is} and {@code is not}, or has an
     *     {@code any} that matches no field
     */
    public FilterNode parse(String text, QueryFieldRegistry registry, ValueFit fit) {
        Objects.requireNonNull(text, "text must not be null");
        Objects.requireNonNull(registry, "registry must not be null");
        Objects.requireNonNull(fit, "fit must not be null");
        if (text.length() > MAX_LENGTH) {
            throw new InvalidFilterException(
                    List.of(FilterProblem.positionless("Filter is longer than " + MAX_LENGTH + " characters")));
        }
        String flat = text.replace('\r', ' ').replace('\n', ' ');
        FilterNode parsed;
        try {
            parsed = FilterParser.parse(flat, operators, registry.fields());
        } catch (FilterParseException e) {
            throw new InvalidFilterException(List.of(positioned(text, e.getOffset(), e.getMessage())));
        }
        FilterNode expanded = expandAny(parsed, registry, fit);
        List<FilterProblem> problems = new ArrayList<>();
        for (FilterViolation violation : FilterValidator.validate(expanded, operators, registry.fields())) {
            problems.add(FilterProblem.positionless(violation.message()));
        }
        collectNullProblems(expanded, problems);
        if (!problems.isEmpty()) {
            throw new InvalidFilterException(problems);
        }
        return expanded;
    }

    /**
     * The position a parse error has in the text as typed. Line breaks were replaced by spaces for the parser, which
     * keeps every offset, so the line and column are read back from the original text.
     *
     * @param text the text as typed; must not be {@code null}
     * @param offset the zero-based character index the parser reported
     * @param message the parser's message
     * @return the problem, with its line, column and token length
     */
    static FilterProblem positioned(String text, int offset, String message) {
        int at = Math.clamp(offset, 0, text.length());
        int line = 1;
        int lineStart = 0;
        for (int i = 0; i < at; i++) {
            if (isLineBreak(text, i)) {
                line++;
                lineStart = i + 1;
            }
        }
        return new FilterProblem(message, at, line, at - lineStart + 1, tokenLength(text, at));
    }

    /**
     * @param text the text as typed
     * @param i the index of one character
     * @return whether that character ends a line: a line feed, or a carriage return not followed by a line feed (a
     *     carriage return and line feed together end one line, at the feed)
     */
    static boolean isLineBreak(String text, int i) {
        char c = text.charAt(i);
        if (c == '\n') {
            return true;
        }
        return c == '\r' && (i + 1 >= text.length() || text.charAt(i + 1) != '\n');
    }

    /**
     * @param text the text as typed
     * @param at the zero-based index of the token's first character
     * @return the length of the token there: a word run, a quoted string through its closing quote, otherwise one
     *     character; zero at the end of the text
     */
    static int tokenLength(String text, int at) {
        if (at >= text.length()) {
            return 0;
        }
        char first = text.charAt(at);
        if (first == '\'') {
            int close = text.indexOf('\'', at + 1);
            return close < 0 ? text.length() - at : close - at + 1;
        }
        if (isWordChar(first)) {
            int end = at;
            while (end < text.length() && isWordChar(text.charAt(end))) {
                end++;
            }
            return end - at;
        }
        return 1;
    }

    /**
     * @param c one character
     * @return whether it belongs to a word: a letter, a digit, an underscore or a dot
     */
    static boolean isWordChar(char c) {
        return Character.isLetterOrDigit(c) || c == '_' || c == '.';
    }

    private FilterNode expandAny(FilterNode node, QueryFieldRegistry registry, ValueFit fit) {
        return switch (node) {
            case FieldFilter field -> field;
            case AndFilter and ->
                new AndFilter(and.operands().stream()
                        .map(operand -> expandAny(operand, registry, fit))
                        .toList());
            case OrFilter or ->
                new OrFilter(or.operands().stream()
                        .map(operand -> expandAny(operand, registry, fit))
                        .toList());
            case AnyFilter any -> expandOne(any, registry, fit);
        };
    }

    private FilterNode expandOne(AnyFilter any, QueryFieldRegistry registry, ValueFit fit) {
        FilterNode expansion = AnyFilterExpander.expand(any, registry.anyFields(), operators);
        List<FilterNode> operands = expansion instanceof OrFilter or ? or.operands() : List.of(expansion);
        List<FilterNode> fitting = operands.stream()
                .filter(operand -> operand instanceof FieldFilter field && fits(field, registry, fit))
                .toList();
        if (fitting.isEmpty()) {
            throw new InvalidFilterException(List.of(
                    FilterProblem.positionless("'any " + any.op() + "' matches no field its operator and value fit")));
        }
        return fitting.size() == 1 ? fitting.get(0) : new OrFilter(fitting);
    }

    private static boolean fits(FieldFilter field, QueryFieldRegistry registry, ValueFit fit) {
        if (field.value() == null) {
            return true;
        }
        return registry.find(field.path())
                .map(entry -> fit.fits(entry, field.value()))
                .orElse(false);
    }

    /**
     * @param node a parsed, expanded tree
     * @return the first condition that gives a null to an operator other than {@code is} and {@code is not}, or empty
     */
    static Optional<FieldFilter> firstNullMisuse(FilterNode node) {
        return switch (node) {
            case FieldFilter field -> {
                JsonNode value = field.value();
                boolean misuse =
                        value != null && value.isNull() && !"is".equals(field.op()) && !"is not".equals(field.op());
                yield misuse ? Optional.of(field) : Optional.empty();
            }
            case AndFilter and ->
                and.operands().stream()
                        .map(FilterExpressionService::firstNullMisuse)
                        .flatMap(Optional::stream)
                        .findFirst();
            case OrFilter or ->
                or.operands().stream()
                        .map(FilterExpressionService::firstNullMisuse)
                        .flatMap(Optional::stream)
                        .findFirst();
            case AnyFilter any -> Optional.empty();
        };
    }

    private static void collectNullProblems(FilterNode node, List<FilterProblem> problems) {
        switch (node) {
            case FieldFilter field -> {
                JsonNode value = field.value();
                boolean nullValue = value != null && value.isNull();
                if (nullValue && !"is".equals(field.op()) && !"is not".equals(field.op())) {
                    problems.add(FilterProblem.positionless(
                            "A null value is only valid with 'is' and 'is not', not with '" + field.op() + "'"));
                }
            }
            case AndFilter and -> and.operands().forEach(operand -> collectNullProblems(operand, problems));
            case OrFilter or -> or.operands().forEach(operand -> collectNullProblems(operand, problems));
            case AnyFilter any -> {
                // An any expression is expanded before this check runs, so none reaches it.
            }
        }
    }
}
