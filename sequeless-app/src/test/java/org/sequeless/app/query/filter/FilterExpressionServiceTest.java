package org.sequeless.app.query.filter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.sequeless.filter.api.AndFilter;
import org.sequeless.filter.api.FieldFilter;
import org.sequeless.filter.api.FilterNode;
import org.sequeless.filter.api.OperatorRegistry;
import org.sequeless.filter.api.OrFilter;

class FilterExpressionServiceTest {

    private static final FilterExpressionService SERVICE = new FilterExpressionService(OperatorRegistry.defaults());
    private static final FilterExpressionService.ValueFit ANY_VALUE_FITS = (entry, value) -> true;

    private static FilterNode parse(String text) {
        return SERVICE.parse(text, FilterTestFixtures.registry(), ANY_VALUE_FITS);
    }

    private static List<FilterProblem> problemsOf(String text) {
        try {
            parse(text);
        } catch (InvalidFilterException e) {
            return e.problems();
        }
        throw new AssertionError("expected an invalid filter: " + text);
    }

    @Test
    void parsesAndOrPrecedence() {
        FilterNode node = parse("status is 'a' or status is 'b' and priority is 3");

        assertThat(node).isInstanceOf(OrFilter.class);
        List<FilterNode> operands = ((OrFilter) node).operands();
        assertThat(operands).hasSize(2);
        assertThat(operands.get(0)).isInstanceOf(FieldFilter.class);
        assertThat(operands.get(1)).isInstanceOf(AndFilter.class);
    }

    @Test
    void refusesIsLike() {
        assertThatThrownBy(() -> parse("status is like 'x'"))
                .isInstanceOf(InvalidFilterException.class)
                .hasMessageContaining("not permitted");
    }

    @Test
    void refusesIsNotLike() {
        assertThatThrownBy(() -> parse("status is not like 'x'"))
                .isInstanceOf(InvalidFilterException.class)
                .hasMessageContaining("not permitted");
    }

    @Test
    void anyExpandsOverDirectFieldsOnly() {
        FilterNode node = parse("any contains 'x'");

        // Only the direct string field permits contains: the one-hop assignedTo.name is never an any operand.
        assertThat(node).isInstanceOf(FieldFilter.class);
        assertThat(((FieldFilter) node).path()).isEqualTo("status");
    }

    @Test
    void anyWithNoCompatibleFieldIsAProblem() {
        FilterExpressionService.ValueFit nothingFits = (entry, value) -> false;

        assertThatThrownBy(() -> SERVICE.parse("any contains 'x'", FilterTestFixtures.registry(), nothingFits))
                .isInstanceOf(InvalidFilterException.class)
                .hasMessageContaining("matches no field");
    }

    @Test
    void unknownFieldHasOffsetLineColumnLength() {
        FilterProblem problem = problemsOf("foo is 1").get(0);

        assertThat(problem.message()).isEqualTo("Unknown field path: 'foo'");
        assertThat(problem.offset()).isZero();
        assertThat(problem.line()).isEqualTo(1);
        assertThat(problem.column()).isEqualTo(1);
        assertThat(problem.length()).isEqualTo(3);
    }

    @Test
    void parseErrorOffsetIsMappedToLineAndColumnOnTwoLines() {
        FilterProblem problem = problemsOf("status is 'OPEN'\nfoo is 1").get(0);

        assertThat(problem.offset()).isEqualTo(17);
        assertThat(problem.line()).isEqualTo(2);
        assertThat(problem.column()).isEqualTo(1);
        assertThat(problem.length()).isEqualTo(3);
    }

    @Test
    void tooLongExpressionIsAProblem() {
        String longText = "status is '" + "x".repeat(FilterExpressionService.MAX_LENGTH) + "'";

        FilterProblem problem = problemsOf(longText).get(0);

        assertThat(problem.message()).contains("longer than");
        assertThat(problem.offset()).isNull();
    }

    @Test
    void nullValueOnlyWithIsAndIsNot() {
        assertThat(parse("status is null")).isInstanceOf(FieldFilter.class);
        assertThat(parse("status is not null")).isInstanceOf(FieldFilter.class);
        assertThat(problemsOf("status contains null").get(0).message()).contains("only valid with 'is' and 'is not'");
    }

    @Test
    void permittedOperatorsAreEnforced() {
        assertThat(problemsOf("priority contains 'x'"))
                .anySatisfy(problem -> assertThat(problem.message()).contains("not permitted"));
    }
}
