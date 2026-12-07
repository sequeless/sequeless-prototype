package org.sequeless.app.query.filter;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.sequeless.filter.api.OperatorRegistry;

class FilterCompletionServiceTest {

    private static final FilterCompletionService SERVICE = new FilterCompletionService(OperatorRegistry.defaults());
    private static final FilterValueSource NO_VALUES = FilterValueSource.NONE;

    private static FilterCompletion complete(String text, int cursor, int limit, FilterValueSource values) {
        return SERVICE.complete(
                FilterTestFixtures.SCOPE,
                FilterTestFixtures.TASK_IRI,
                FilterTestFixtures.registry(),
                values,
                text,
                cursor,
                limit);
    }

    private static FilterCompletion complete(String text, int cursor) {
        return complete(text, cursor, 50, NO_VALUES);
    }

    private static List<String> texts(FilterCompletion completion) {
        return completion.suggestions().stream()
                .map(FilterCompletion.Suggestion::text)
                .toList();
    }

    @Test
    void emptyTextOffersFieldsPathsAndAny() {
        FilterCompletion completion = complete("", 0);

        assertThat(texts(completion)).contains("status", "assignedTo", "assignedTo.name", "any");
        assertThat(completion.suggestions())
                .anySatisfy(suggestion -> {
                    assertThat(suggestion.text()).isEqualTo("assignedTo.name");
                    assertThat(suggestion.kind()).isEqualTo("path");
                    assertThat(suggestion.detail()).isEqualTo("via assignedTo");
                })
                .anySatisfy(suggestion -> {
                    assertThat(suggestion.text()).isEqualTo("any");
                    assertThat(suggestion.kind()).isEqualTo("keyword");
                });
    }

    @Test
    void afterFieldOffersPermittedOperatorsOnly() {
        FilterCompletion completion = complete("status ", 7);

        assertThat(texts(completion)).contains("is", "contains");
        assertThat(texts(completion)).doesNotContain("is like", "like", "meets");
        assertThat(completion.suggestions())
                .allSatisfy(suggestion -> assertThat(suggestion.kind()).isEqualTo("operator"));
    }

    @Test
    void valuePositionUsesTheHook() {
        FilterValueSource values = (scope, type, property, prefix, limit) -> List.of("OPEN");

        FilterCompletion completion = complete("status is ", 10, 50, values);

        assertThat(completion.suggestions()).singleElement().satisfies(suggestion -> {
            assertThat(suggestion.kind()).isEqualTo("value");
            assertThat(suggestion.text()).isEqualTo("OPEN");
            assertThat(suggestion.insert()).isEqualTo("'OPEN'");
        });
    }

    @Test
    void afterCompleteConditionOffersAndOr() {
        FilterCompletion completion = complete("status is 'OPEN' ", 17);

        assertThat(texts(completion)).containsExactly("and", "or");
        assertThat(completion.suggestions())
                .allSatisfy(suggestion -> assertThat(suggestion.kind()).isEqualTo("keyword"));
    }

    @Test
    void relationshipFieldGivesNoValues() {
        FilterValueSource values = (scope, type, property, prefix, limit) -> List.of("should-not-appear");

        FilterCompletion completion = complete("assignedTo is ", 14, 50, values);

        assertThat(completion.suggestions()).noneMatch(suggestion -> "value".equals(suggestion.kind()));
    }

    @Test
    void prefixFiltersCandidates() {
        FilterCompletion completion = complete("st", 2);

        assertThat(texts(completion)).containsExactly("status");
    }

    @Test
    void limitIsApplied() {
        FilterCompletion completion = complete("", 0, 1, NO_VALUES);

        assertThat(completion.suggestions()).hasSize(1);
    }

    @Test
    void completeIsTrueOnlyForAWholeFilter() {
        assertThat(complete("status is 'OPEN'", 16).complete()).isTrue();
        assertThat(complete("status is", 9).complete()).isFalse();
        assertThat(complete("", 0).complete()).isFalse();
    }

    @Test
    void validPrefixHasNullError() {
        assertThat(complete("status is", 9).error()).isNull();
    }

    @Test
    void unknownPathInACompleteConditionIsAnError() {
        FilterProblem error = complete("foo is 1", 8).error();

        assertThat(error).isNotNull();
        assertThat(error.offset()).isZero();
        assertThat(error.line()).isEqualTo(1);
        assertThat(error.column()).isEqualTo(1);
    }

    @Test
    void syntaxErrorBeforeTheEndIsAnError() {
        assertThat(complete("status is 'a' ) x", 17).error()).isNotNull();
    }

    @Test
    void unterminatedQuotedValueWithSpaceIsAPrefix() {
        // The parser reports an unclosed quote at its opening quote, which lies before the last word; still a prefix.
        assertThat(complete("status is 'Ada Lo", 17).error()).isNull();
    }

    @Test
    void nullOnAnOperatorOtherThanIsIsAnError() {
        FilterProblem error =
                complete("priority is 1 and status contains null", 38).error();

        assertThat(error).isNotNull();
        assertThat(error.message()).contains("only valid with 'is' and 'is not'");
        assertThat(error.offset()).isEqualTo(18);
        assertThat(error.length()).isEqualTo(6);
    }

    @Test
    void replaceRangeCoversThePartialWord() {
        FilterCompletion completion = complete("st", 2);

        assertThat(completion.replaceFrom()).isZero();
        assertThat(completion.replaceTo()).isEqualTo(2);
    }

    @Test
    void replaceRangeAtAnOperator() {
        FilterCompletion completion = complete("status i", 8);

        assertThat(completion.replaceFrom()).isEqualTo(7);
        assertThat(completion.replaceTo()).isEqualTo(8);
    }

    @Test
    void replaceRangeAtAQuotedValue() {
        FilterCompletion completion = complete("status is 'O", 12);

        assertThat(completion.replaceFrom()).isEqualTo(10);
        assertThat(completion.replaceTo()).isEqualTo(12);
    }

    @Test
    void replaceRangeIsEmptyAtACleanPosition() {
        FilterCompletion completion = complete("status ", 7);

        assertThat(completion.replaceFrom()).isEqualTo(7);
        assertThat(completion.replaceTo()).isEqualTo(7);
    }

    @Test
    void newlinesDoNotShiftOffsets() {
        FilterCompletion completion = complete("status\nis ", 10);

        assertThat(completion.replaceFrom()).isEqualTo(10);
        assertThat(completion.replaceTo()).isEqualTo(10);
    }
}
