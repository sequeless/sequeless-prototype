package org.sequeless.app.query;

import java.util.List;
import java.util.Optional;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.store.spi.Operator;

/**
 * The single source of the filter and sort rules a property is held to: which operators apply to
 * it, and whether it is filterable or sortable at all. The type descriptor reports these rules, and
 * the Browse validation in {@link DefaultObjectQueryService} applies {@link #applicable}, so the two
 * cannot drift apart.
 *
 * <p>Stateless and dependency-free beyond the schema and store SPI types.
 */
public final class PropertyOperators {

    /** The operators in the order the descriptor lists them. */
    private static final List<Operator> FIXED_ORDER = List.of(
            Operator.EQ,
            Operator.NE,
            Operator.IN,
            Operator.LT,
            Operator.LTE,
            Operator.GT,
            Operator.GTE,
            Operator.CONTAINS,
            Operator.STARTS_WITH,
            Operator.IS_NULL,
            Operator.NOT_NULL);

    private PropertyOperators() {}

    /**
     * @param operator the operator to test
     * @param property the property the operator would apply to
     * @return whether {@code operator} may be applied to {@code property}, by datatype alone: every
     *     operator except the ordering ones and the string ones applies to any property, the
     *     ordering operators need an ordered datatype, the string operators need {@code STRING}
     */
    public static boolean applicable(Operator operator, PropertyDefinition property) {
        return switch (operator) {
            case EQ, NE, IN, IS_NULL, NOT_NULL -> true;
            case LT, LTE, GT, GTE ->
                property instanceof AttributeDefinition attribute
                        && switch (attribute.datatype()) {
                            case INTEGER, LONG, DECIMAL, DOUBLE, DATE, DATE_TIME -> true;
                            default -> false;
                        };
            case CONTAINS, STARTS_WITH ->
                property instanceof AttributeDefinition attribute && attribute.datatype() == Datatype.STRING;
        };
    }

    /**
     * @param property the property to test
     * @param derivation the derivation of {@code property}, or empty if it is an ordinary stored
     *     property
     * @return whether the property holds a single value and is not a derived property whose rule is
     *     unmaterialised; the two conditions shared by filtering and sorting
     */
    public static boolean queryable(PropertyDefinition property, Optional<DerivationRule> derivation) {
        boolean singleValued = property.cardinality().maxIsExactlyOne();
        boolean materialisedOrStored =
                derivation.map(DerivationRule::materialised).orElse(true);
        return singleValued && materialisedOrStored;
    }

    /**
     * @param property the property to test
     * @param derivation the derivation of {@code property}, or empty if it is an ordinary stored
     *     property
     * @return whether a filter may name the property: it is {@link #queryable} and the ontology flag
     *     {@link PropertyDefinition#filterable()} is set
     */
    public static boolean filterable(PropertyDefinition property, Optional<DerivationRule> derivation) {
        return queryable(property, derivation) && property.filterable();
    }

    /**
     * @param property the property to test
     * @param derivation the derivation of {@code property}, or empty if it is an ordinary stored
     *     property
     * @return whether a sort may name the property: it is {@link #queryable} and the ontology flag
     *     {@link PropertyDefinition#sortable()} is set
     */
    public static boolean sortable(PropertyDefinition property, Optional<DerivationRule> derivation) {
        return queryable(property, derivation) && property.sortable();
    }

    /**
     * @param property the property to describe
     * @param derivation the derivation of {@code property}, or empty if it is an ordinary stored
     *     property
     * @return the operators a filter on {@code property} accepts, in the fixed order
     *     {@code eq ne in lt lte gt gte contains startswith isnull notnull}; empty when the property
     *     is not {@link #filterable}
     */
    public static List<Operator> operators(PropertyDefinition property, Optional<DerivationRule> derivation) {
        if (!filterable(property, derivation)) {
            return List.of();
        }
        return FIXED_ORDER.stream()
                .filter(operator -> applicable(operator, property))
                .toList();
    }

    /**
     * @param operator the operator to spell
     * @return the token the REST filter grammar uses for {@code operator}, for example {@code eq},
     *     {@code startswith} or {@code isnull}
     */
    public static String token(Operator operator) {
        return switch (operator) {
            case EQ -> "eq";
            case NE -> "ne";
            case IN -> "in";
            case LT -> "lt";
            case LTE -> "lte";
            case GT -> "gt";
            case GTE -> "gte";
            case CONTAINS -> "contains";
            case STARTS_WITH -> "startswith";
            case IS_NULL -> "isnull";
            case NOT_NULL -> "notnull";
        };
    }
}
