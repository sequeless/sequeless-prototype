package org.sequeless.app.automation;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;
import org.sequeless.ontology.schema.api.Cardinality;

/**
 * Unit tests for {@link ShapeCoercion}. The declared cardinality is the only input that decides
 * a wrap: each property below is declared in the fixture schema with the cardinality its test needs, and none is chosen
 * by name.
 */
class ShapeCoercionTest {

    private static final String TYPE = "https://sequeless.org/ns/test#Thing";
    private static final String OTHER_TYPE = "https://sequeless.org/ns/test#Other";
    private static final String NAME = "https://sequeless.org/ns/test#name";
    private static final String TAGS = "https://sequeless.org/ns/test#tags";
    private static final String LABELS = "https://sequeless.org/ns/test#labels";
    private static final String UNDECLARED = "https://sequeless.org/ns/test#undeclared";
    private static final String NEVER = "https://sequeless.org/ns/test#never";

    /**
     * Unbounded (no maximum), above-one and zero maximums are wrapped; only a maximum of exactly one is single-valued.
     */
    private final ShapeCoercion shape = new ShapeCoercion(BindingFakes.schemaDeclaring(
            TYPE,
            Map.of(
                    NAME,
                    Cardinality.atMost(1),
                    TAGS,
                    new Cardinality(0, OptionalInt.empty()),
                    LABELS,
                    Cardinality.range(0, 3),
                    NEVER,
                    new Cardinality(0, OptionalInt.of(0)))));

    @Test
    void aScalarOnAMultiValuedPropertyBecomesAOneElementList() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(TAGS, "one"));

        assertThat(shaped).isEqualTo(Map.of(TAGS, List.of("one")));
    }

    @Test
    void aMaximumOfZeroWrapsAScalarBecauseOnlyAMaximumOfExactlyOneIsSingleValued() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(NEVER, "one"));

        assertThat(shaped).isEqualTo(Map.of(NEVER, List.of("one")));
    }

    @Test
    void aListOnAMultiValuedPropertyStaysAsItIs() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(TAGS, List.of("a", "b")));

        assertThat(shaped).isEqualTo(Map.of(TAGS, List.of("a", "b")));
    }

    @Test
    void aMaximumAboveOneIsMultiValuedToo() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(LABELS, "x"));

        assertThat(shaped).isEqualTo(Map.of(LABELS, List.of("x")));
    }

    @Test
    void aSingleValuedPropertyIsUntouched() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(NAME, "Ada"));

        assertThat(shaped).isEqualTo(Map.of(NAME, "Ada"));
    }

    @Test
    void aPropertyTheSchemaDoesNotDeclareIsLeftAlone() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(UNDECLARED, "x"));

        assertThat(shaped).isEqualTo(Map.of(UNDECLARED, "x"));
    }

    @Test
    void aTypeTheSchemaDoesNotDeclareLeavesEveryValueAlone() {
        Map<String, Object> shaped = shape.coerce(BindingFakes.SCOPE, OTHER_TYPE, Map.of(TAGS, "one"));

        assertThat(shaped).isEqualTo(Map.of(TAGS, "one"));
    }

    @Test
    void aMixedWriteShapesOnlyTheScalarsOfMultiValuedProperties() {
        Map<String, Object> shaped =
                shape.coerce(BindingFakes.SCOPE, TYPE, Map.of(NAME, "Ada", TAGS, "one", LABELS, List.of("a", "b")));

        assertThat(shaped).isEqualTo(Map.of(NAME, "Ada", TAGS, List.of("one"), LABELS, List.of("a", "b")));
    }
}
