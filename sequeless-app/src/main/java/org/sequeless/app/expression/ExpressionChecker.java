package org.sequeless.app.expression;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.sequeless.expression.api.ExpressionDiagnostic;
import org.sequeless.expression.api.ExpressionDiagnostic.Severity;
import org.sequeless.expression.api.ExpressionPort;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Checks an Expression for syntax errors and for property names its type does not have. The syntax check is
 * {@link ExpressionPort#validate}, which never evaluates. An empty diagnostic list means the expression is valid. This
 * holds because the application's adapter is the JEXL one, and that adapter really parses the expression. A port that
 * does not check returns an empty list too, so a different adapter would need its own check.
 *
 * <p>Unknown properties are found here, not by the port. After string literals are removed, each {@code
 * self.<identifier>} whose identifier is neither a property short name of the type nor {@code state} is unknown.
 * Unknown properties never make an expression invalid. The UI shows them as warnings.
 *
 * <p>A blank expression, or one longer than {@link #MAX_LENGTH}, is refused with a {@link BadRequestException} before
 * the port is called.
 */
public final class ExpressionChecker {

    /** The longest expression or guard the server accepts, in characters. */
    public static final int MAX_LENGTH = 2000;

    private static final Pattern SELF_PROPERTY = Pattern.compile("(?<![\\w$.])self\\.([A-Za-z_]\\w*)");
    private static final String STATE = "state";

    private final ExpressionPort expressionPort;

    /**
     * @param expressionPort the port whose {@link ExpressionPort#validate} finds syntax errors; must not be {@code null}
     * @throws NullPointerException if {@code expressionPort} is {@code null}
     */
    public ExpressionChecker(ExpressionPort expressionPort) {
        this.expressionPort = Objects.requireNonNull(expressionPort, "expressionPort must not be null");
    }

    /**
     * @param type the type whose property names the expression may use; must not be {@code null}
     * @param expression the expression text; must not be {@code null}
     * @return the syntax diagnostics and the unknown property names, in order of first use
     * @throws BadRequestException if the expression is blank or longer than {@link #MAX_LENGTH}
     */
    public ExpressionCheck check(TypeDefinition type, String expression) {
        Objects.requireNonNull(type, "type must not be null");
        if (expression == null || expression.isBlank()) {
            throw new BadRequestException("Expression must not be blank");
        }
        if (expression.length() > MAX_LENGTH) {
            throw new BadRequestException("Expression must be at most " + MAX_LENGTH + " characters");
        }
        List<ExpressionDiagnostic> diagnostics = List.copyOf(expressionPort.validate(expression));
        return new ExpressionCheck(diagnostics, unknownProperties(type, expression));
    }

    /**
     * Replaces each string literal with a space. A quote without a closing quote stays as it is. The scan is a plain
     * loop, so a long literal cannot overflow the stack the way a repeated regex group can.
     */
    private static String withoutStringLiterals(String expression) {
        StringBuilder out = new StringBuilder(expression.length());
        int i = 0;
        while (i < expression.length()) {
            char c = expression.charAt(i);
            int close = (c == '\'' || c == '"') ? closingQuote(expression, i) : -1;
            if (close < 0) {
                out.append(c);
                i++;
            } else {
                out.append(' ');
                i = close + 1;
            }
        }
        return out.toString();
    }

    /** The index of the quote that closes the literal opened at {@code start}, or -1 when it is not closed. */
    private static int closingQuote(String text, int start) {
        char quote = text.charAt(start);
        for (int i = start + 1; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\\') {
                i++;
            } else if (c == quote) {
                return i;
            }
        }
        return -1;
    }

    private static List<String> unknownProperties(TypeDefinition type, String expression) {
        Set<String> declared = type.properties().stream()
                .map(property -> GuardContexts.shortName(property.iri()))
                .collect(Collectors.toSet());
        String withoutStrings = withoutStringLiterals(expression);
        Set<String> unknown = new LinkedHashSet<>();
        Matcher matcher = SELF_PROPERTY.matcher(withoutStrings);
        while (matcher.find()) {
            String name = matcher.group(1);
            if (!STATE.equals(name) && !declared.contains(name)) {
                unknown.add(name);
            }
        }
        return List.copyOf(unknown);
    }

    /**
     * The result of checking one expression.
     *
     * @param diagnostics the syntax diagnostics from the port, possibly empty; never {@code null}
     * @param unknownProperties the names of {@code self} properties the type does not have, distinct, in order of first
     *     use; never {@code null}
     */
    public record ExpressionCheck(List<ExpressionDiagnostic> diagnostics, List<String> unknownProperties) {

        /**
         * @param diagnostics the syntax diagnostics; copied
         * @param unknownProperties the unknown property names; copied
         */
        public ExpressionCheck {
            diagnostics = List.copyOf(diagnostics);
            unknownProperties = List.copyOf(unknownProperties);
        }

        /**
         * @return {@code true} when no diagnostic has severity {@link Severity#ERROR}; warnings and unknown properties
         *     do not make an expression invalid
         */
        public boolean valid() {
            return diagnostics.stream().noneMatch(diagnostic -> diagnostic.severity() == Severity.ERROR);
        }
    }
}
