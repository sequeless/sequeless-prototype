package org.sequeless.app.expression;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.sequeless.app.expression.ExpressionChecker.ExpressionCheck;
import org.sequeless.expression.api.ExpressionContext;
import org.sequeless.expression.api.ExpressionDiagnostic;
import org.sequeless.expression.api.ExpressionDiagnostic.Severity;
import org.sequeless.expression.api.ExpressionPort;
import org.sequeless.expression.jexl.JexlExpressionPort;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Unit-tests {@link ExpressionChecker} against the real JEXL adapter, plus one stub port for the warning case. No Spring
 * context is started, and no mocking library is used.
 */
class ExpressionCheckerTest {

    private static final String NS = "https://sequeless.org/ns/ref#";
    private static final DisplayHints HINTS = DisplayHints.none();
    private static final TypeDefinition PROJECT = new TypeDefinition(
            NS + "Project",
            "Project",
            List.of(),
            List.of(
                    new AttributeDefinition(
                            NS + "amount",
                            "Amount",
                            Cardinality.optional(),
                            false,
                            false,
                            false,
                            false,
                            false,
                            HINTS,
                            Datatype.INTEGER),
                    new AttributeDefinition(
                            NS + "title",
                            "Title",
                            Cardinality.optional(),
                            false,
                            false,
                            false,
                            false,
                            false,
                            HINTS,
                            Datatype.STRING)),
            HINTS,
            false);

    private final ExpressionChecker checker = new ExpressionChecker(new JexlExpressionPort());

    @Test
    void validExpressionHasNoDiagnostics() {
        ExpressionCheck check = checker.check(PROJECT, "self.amount > 5");

        assertThat(check.diagnostics()).isEmpty();
        assertThat(check.valid()).isTrue();
        assertThat(check.unknownProperties()).isEmpty();
    }

    @Test
    void syntaxErrorHasPosition() {
        ExpressionCheck check = checker.check(PROJECT, "self.amount >");

        assertThat(check.valid()).isFalse();
        assertThat(check.diagnostics()).hasSize(1);
        ExpressionDiagnostic diagnostic = check.diagnostics().get(0);
        assertThat(diagnostic.severity()).isEqualTo(Severity.ERROR);
        assertThat(diagnostic.line()).isEqualTo(1);
        assertThat(diagnostic.column()).isPositive();
    }

    @Test
    void unknownPropertyIsListedOnce() {
        ExpressionCheck check = checker.check(PROJECT, "self.foo > 1 && self.foo < 9");

        assertThat(check.unknownProperties()).containsExactly("foo");
    }

    @Test
    void stringLiteralsAreIgnoredWhenFindingProperties() {
        ExpressionCheck check = checker.check(PROJECT, "self.amount > 0 && self.title == 'self.secret'");

        assertThat(check.unknownProperties()).isEmpty();
    }

    @Test
    void longStringLiteralWithEscapesIsIgnoredWithoutOverflow() {
        String escapes = "\\'".repeat(600);
        String literal = "'" + escapes + "'";
        ExpressionCheck check = checker.check(PROJECT, "self.amount > 0 && self.title == " + literal);

        assertThat(check.unknownProperties()).isEmpty();
    }

    @Test
    void stateIsNotUnknown() {
        ExpressionCheck check = checker.check(PROJECT, "self.state == 'https://sequeless.org/ns/ref#Draft'");

        assertThat(check.unknownProperties()).isEmpty();
    }

    @Test
    void warningDoesNotMakeInvalid() {
        ExpressionCheck check = new ExpressionChecker(warningOnly()).check(PROJECT, "self.amount > 5");

        assertThat(check.valid()).isTrue();
        assertThat(check.diagnostics()).hasSize(1);
        assertThat(check.diagnostics().get(0).severity()).isEqualTo(Severity.WARNING);
    }

    private static ExpressionPort warningOnly() {
        return new ExpressionPort() {
            @Override
            public Value evaluate(String expression, ExpressionContext context) {
                throw new UnsupportedOperationException("the stub never evaluates");
            }

            @Override
            public String renderTemplate(String template, ExpressionContext context) {
                throw new UnsupportedOperationException("the stub never renders");
            }

            @Override
            public List<ExpressionDiagnostic> validate(String expression) {
                return List.of(new ExpressionDiagnostic(Severity.WARNING, "a warning", 1, 1, 4));
            }
        };
    }
}
