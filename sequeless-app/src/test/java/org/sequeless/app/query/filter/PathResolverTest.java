package org.sequeless.app.query.filter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.spi.Criterion;
import org.sequeless.store.spi.Operator;

class PathResolverTest {

    private static final String RELATIONSHIP_IRI = FilterTestFixtures.ASSIGNED_TO_IRI;

    @Test
    void readsOnePageUpToFiveHundred() {
        AtomicInteger calls = new AtomicInteger();
        List<ObjectId> ids = PathResolver.targetIds("assignedTo.name", page -> {
            calls.incrementAndGet();
            return new QueryResult(List.of(), 300, Map.of());
        });

        assertThat(calls.get()).isEqualTo(1);
        assertThat(ids).isEmpty();
    }

    @Test
    void readsSecondPageUpToAThousand() {
        List<Integer> pages = new ArrayList<>();
        PathResolver.targetIds("assignedTo.name", page -> {
            pages.add(page);
            return new QueryResult(List.of(), 700, Map.of());
        });

        assertThat(pages).containsExactly(0, 1);
    }

    @Test
    void failsAboveAThousand() {
        assertThatThrownBy(() ->
                        PathResolver.targetIds("assignedTo.name", page -> new QueryResult(List.of(), 1001, Map.of())))
                .isInstanceOf(InvalidQueryException.class)
                .hasMessageContaining("assignedTo.name");
    }

    @Test
    void emptyTargetsGiveAContradiction() {
        List<Criterion> criteria = PathResolver.criteria(RELATIONSHIP_IRI, List.of());

        assertThat(criteria)
                .containsExactly(
                        new Criterion(RELATIONSHIP_IRI, Operator.IS_NULL, java.util.Optional.empty()),
                        new Criterion(RELATIONSHIP_IRI, Operator.NOT_NULL, java.util.Optional.empty()));
    }

    @Test
    void targetIdsBecomeOneInCriterionOnTheRelationship() {
        ObjectId first = new ObjectId(UUID.randomUUID());
        ObjectId second = new ObjectId(UUID.randomUUID());

        List<Criterion> criteria = PathResolver.criteria(RELATIONSHIP_IRI, List.of(first, second));

        assertThat(criteria).hasSize(1);
        Criterion criterion = criteria.get(0);
        assertThat(criterion.operator()).isEqualTo(Operator.IN);
        assertThat(criterion.value().orElseThrow()).isInstanceOf(ListValue.class);
        assertThat(((ListValue) criterion.value().orElseThrow()).values())
                .containsExactly(new ReferenceValue(first), new ReferenceValue(second));
    }
}
