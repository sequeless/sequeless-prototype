package org.sequeless.app.query;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.filter.api.AndFilter;
import org.sequeless.filter.api.FieldFilter;
import org.sequeless.filter.api.FilterNode;
import org.sequeless.filter.api.OrFilter;
import org.sequeless.kernel.values.TextValue;
import org.sequeless.spi.query.CriterionTree;
import org.sequeless.store.spi.Criterion;
import org.sequeless.store.spi.Operator;

class CriterionMapperTreeTest {

    private static final String STATUS = "https://sequeless.dev/ns/ft#status";
    private static final String PRIORITY = "https://sequeless.dev/ns/ft#priority";
    private static final String NAME = "https://sequeless.dev/ns/ft#name";

    private static final Criterion FLAT = new Criterion(NAME, Operator.EQ, Optional.of(new TextValue("ada")));
    private static final CriterionTree.Leaf OPEN =
            new CriterionTree.Leaf(new Criterion(STATUS, Operator.EQ, Optional.of(new TextValue("OPEN"))));
    private static final CriterionTree.Leaf CLOSED =
            new CriterionTree.Leaf(new Criterion(STATUS, Operator.EQ, Optional.of(new TextValue("CLOSED"))));
    private static final CriterionTree.Leaf URGENT = new CriterionTree.Leaf(
            new Criterion(PRIORITY, Operator.GT, Optional.of(new org.sequeless.kernel.values.IntegerValue(3L))));

    @Test
    void andOfLeavesAndTreeFlattensTopLevelAnd() {
        Optional<FilterNode> node =
                CriterionMapper.toFilter(List.of(FLAT), Optional.of(new CriterionTree.And(List.of(OPEN, CLOSED))));

        assertThat(node).isPresent();
        AndFilter and = (AndFilter) node.get();
        assertThat(and.operands()).hasSize(3);
        assertThat(and.operands()).allSatisfy(operand -> assertThat(operand).isInstanceOf(FieldFilter.class));
    }

    @Test
    void orStaysOneConjunct() {
        Optional<FilterNode> node =
                CriterionMapper.toFilter(List.of(FLAT), Optional.of(new CriterionTree.Or(List.of(OPEN, CLOSED))));

        assertThat(node).isPresent();
        AndFilter and = (AndFilter) node.get();
        assertThat(and.operands()).hasSize(2);
        assertThat(and.operands().get(1)).isInstanceOf(OrFilter.class);
        assertThat(((OrFilter) and.operands().get(1)).operands()).hasSize(2);
    }

    @Test
    void emptyTreeAndNoCriteriaIsEmpty() {
        assertThat(CriterionMapper.toFilter(List.of(), Optional.empty())).isEmpty();
        assertThat(CriterionMapper.toFilter(List.of(), Optional.of(new CriterionTree.And(List.of()))))
                .isEmpty();
    }

    @Test
    void leafMapsLikeToFieldFilter() {
        Optional<FilterNode> node = CriterionMapper.toFilter(List.of(), Optional.of(URGENT));

        assertThat(node).contains(CriterionMapper.toFieldFilter(URGENT.criterion()));
    }
}
