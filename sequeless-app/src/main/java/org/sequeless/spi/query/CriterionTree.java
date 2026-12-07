package org.sequeless.spi.query;

import java.util.List;
import java.util.Objects;
import org.sequeless.store.spi.Criterion;

/**
 * A boolean tree of criteria, as a filter-language expression parses to: {@link Leaf} conditions combined by {@link And}
 * and {@link Or}. A {@link Query} carries it next to its flat criteria, which combine with the tree by AND.
 *
 * <p>{@code Criterion} is named by its store-side type: the released filter tree is not used here.
 */
public sealed interface CriterionTree permits CriterionTree.Leaf, CriterionTree.And, CriterionTree.Or {

    /**
     * One condition.
     *
     * @param criterion the condition; must not be {@code null}
     */
    record Leaf(Criterion criterion) implements CriterionTree {
        public Leaf {
            Objects.requireNonNull(criterion, "criterion must not be null");
        }
    }

    /**
     * Conjunction of its operands, in order.
     *
     * @param operands the operands; must not be {@code null}; returned as an unmodifiable copy
     */
    record And(List<CriterionTree> operands) implements CriterionTree {
        public And {
            operands = List.copyOf(Objects.requireNonNull(operands, "operands must not be null"));
        }
    }

    /**
     * Disjunction of its operands, in order.
     *
     * @param operands the operands; must not be {@code null}; returned as an unmodifiable copy
     */
    record Or(List<CriterionTree> operands) implements CriterionTree {
        public Or {
            operands = List.copyOf(Objects.requireNonNull(operands, "operands must not be null"));
        }
    }
}
