package org.sequeless.app.expression;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.OptionalInt;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;

/**
 * Turns a raw JSON value into a kernel {@link Value} by the property's datatype and cardinality. The rules match the
 * ones the object create and edit paths apply, so a value that fits there fits here.
 *
 * <ul>
 *   <li>{@code STRING}, {@code ANY_URI}, {@code TIME} and {@code DURATION} take a string.
 *   <li>{@code INTEGER} and {@code LONG} take a whole number, as a JSON number.
 *   <li>{@code DECIMAL} and {@code DOUBLE} take a number, or a string holding one.
 *   <li>{@code BOOLEAN} takes a boolean; {@code DATE} an ISO-8601 date; {@code DATE_TIME} an ISO-8601 instant with an offset.
 *   <li>A relationship takes the UUID string of the target object.
 *   <li>A property with a cardinality of exactly one takes one value; any other property takes a JSON array.
 * </ul>
 *
 * <p>A value that does not fit gets a {@link BadRequestException} that names the property.
 */
public final class JsonValues {

    private JsonValues() {}

    /**
     * @param property the property the value belongs to; must not be {@code null}
     * @param raw the raw JSON value, a {@code String}, {@code Number}, {@code Boolean}, {@code List} or {@code null}
     * @return the value as a kernel {@link Value}
     * @throws BadRequestException if {@code raw} does not fit the property's datatype or cardinality
     */
    public static Value toValue(PropertyDefinition property, Object raw) {
        String name = GuardContexts.shortName(property.iri());
        if (raw == null) {
            throw new BadRequestException("Property '" + name + "' has no value");
        }
        OptionalInt max = property.cardinality().max();
        boolean single = max.isPresent() && max.getAsInt() == 1;
        if (single) {
            if (raw instanceof List<?>) {
                throw new BadRequestException("Property '" + name + "' takes a single value, not a list");
            }
            return scalar(property, raw, name);
        }
        if (!(raw instanceof List<?> elements)) {
            throw new BadRequestException("Property '" + name + "' takes a list of values");
        }
        List<Value> values = new ArrayList<>();
        for (Object element : elements) {
            if (element instanceof List<?>) {
                throw new BadRequestException("Property '" + name + "' takes scalar values, not nested lists");
            }
            values.add(scalar(property, element, name));
        }
        return Value.list(values);
    }

    private static Value scalar(PropertyDefinition property, Object raw, String name) {
        if (property instanceof RelationshipDefinition) {
            return reference(raw, name);
        }
        if (property instanceof AttributeDefinition attribute) {
            return attribute(attribute.datatype(), raw, name);
        }
        throw new IllegalArgumentException("Unsupported property kind: " + property.iri());
    }

    private static Value attribute(Datatype datatype, Object raw, String name) {
        return switch (datatype) {
            case STRING, ANY_URI, TIME, DURATION -> {
                if (!(raw instanceof String text)) {
                    throw fails(name, "expects a string");
                }
                yield Value.text(text);
            }
            case INTEGER, LONG -> integer(raw, name);
            case DECIMAL, DOUBLE -> decimal(raw, name);
            case BOOLEAN -> {
                if (!(raw instanceof Boolean bool)) {
                    throw fails(name, "expects a boolean");
                }
                yield Value.bool(bool);
            }
            case DATE -> {
                if (!(raw instanceof String text)) {
                    throw fails(name, "expects an ISO-8601 date string");
                }
                try {
                    yield Value.date(LocalDate.parse(text));
                } catch (DateTimeParseException e) {
                    throw fails(name, "expects an ISO-8601 date string");
                }
            }
            case DATE_TIME -> {
                if (!(raw instanceof String text)) {
                    throw fails(name, "expects an ISO-8601 date-time string with an offset");
                }
                try {
                    yield Value.dateTime(Instant.parse(text));
                } catch (DateTimeParseException e) {
                    throw fails(name, "expects an ISO-8601 date-time string with an offset");
                }
            }
        };
    }

    private static Value integer(Object raw, String name) {
        if (raw instanceof Number number) {
            Optional<Long> whole = wholeNumber(number.toString());
            if (whole.isPresent()) {
                return Value.integer(whole.get());
            }
        }
        throw fails(name, "expects an integer");
    }

    private static Value decimal(Object raw, String name) {
        if (raw instanceof Number || raw instanceof String) {
            try {
                return Value.decimal(new BigDecimal(raw.toString()));
            } catch (NumberFormatException e) {
                throw fails(name, "expects a decimal number");
            }
        }
        throw fails(name, "expects a decimal number");
    }

    private static Value reference(Object raw, String name) {
        if (raw instanceof String text) {
            try {
                return Value.ref(ObjectId.parse(text));
            } catch (IllegalArgumentException e) {
                throw fails(name, "expects a UUID string");
            }
        }
        throw fails(name, "expects a UUID string");
    }

    /**
     * @param text the number's decimal text, as Jackson or the caller produced it
     * @return the number as a {@code long} when it is a whole number in range, else empty
     */
    private static Optional<Long> wholeNumber(String text) {
        try {
            BigDecimal decimal = new BigDecimal(text).stripTrailingZeros();
            return decimal.scale() <= 0 ? Optional.of(decimal.longValueExact()) : Optional.empty();
        } catch (NumberFormatException | ArithmeticException e) {
            return Optional.empty();
        }
    }

    private static BadRequestException fails(String name, String expectation) {
        return new BadRequestException("Property '" + name + "' " + expectation);
    }
}
