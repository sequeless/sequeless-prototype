package org.sequeless.app.query.filter;

import java.util.Optional;
import org.sequeless.store.spi.Operator;

/**
 * Maps the filter language's operator spellings (filter-core's canonical names) to the store's {@link Operator}s, and
 * back. A null value turns {@code is} into {@link Operator#IS_NULL} and {@code is not} into {@link Operator#NOT_NULL};
 * {@code does not exist} and {@code exists} are the same two operators without a value.
 */
public final class FilterOperators {

    private FilterOperators() {}

    /**
     * @param operator a store operator; must not be {@code null}
     * @return the filter language's canonical name for it
     */
    public static String filterName(Operator operator) {
        return switch (operator) {
            case IS_NULL -> "does not exist";
            case NOT_NULL -> "exists";
            case EQ -> "is";
            case NE -> "is not";
            case IN -> "is in";
            case LT -> "is less than";
            case LTE -> "is less than or equal to";
            case GT -> "is greater than";
            case GTE -> "is greater than or equal to";
            case CONTAINS -> "contains";
            case STARTS_WITH -> "starts with";
        };
    }

    /**
     * @param name a canonical filter operator name; must not be {@code null}
     * @param nullValue whether the operator's value is JSON null
     * @return the store operator, or empty when the name is not one the filter language's fields permit
     */
    public static Optional<Operator> fromFilterName(String name, boolean nullValue) {
        return switch (name) {
            case "is" -> Optional.of(nullValue ? Operator.IS_NULL : Operator.EQ);
            case "is not" -> Optional.of(nullValue ? Operator.NOT_NULL : Operator.NE);
            case "does not exist" -> Optional.of(Operator.IS_NULL);
            case "exists" -> Optional.of(Operator.NOT_NULL);
            case "is in" -> Optional.of(Operator.IN);
            case "is less than" -> Optional.of(Operator.LT);
            case "is less than or equal to" -> Optional.of(Operator.LTE);
            case "is greater than" -> Optional.of(Operator.GT);
            case "is greater than or equal to" -> Optional.of(Operator.GTE);
            case "contains" -> Optional.of(Operator.CONTAINS);
            case "starts with" -> Optional.of(Operator.STARTS_WITH);
            default -> Optional.empty();
        };
    }
}
