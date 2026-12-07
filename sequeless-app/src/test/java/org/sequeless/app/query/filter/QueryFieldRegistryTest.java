package org.sequeless.app.query.filter;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;

class QueryFieldRegistryTest {

    @Test
    void directEntriesSkipMultiValuedProperties() {
        QueryFieldRegistry registry = FilterTestFixtures.registry();

        assertThat(registry.find("status")).isPresent();
        assertThat(registry.find("priority")).isPresent();
        assertThat(registry.find("assignedTo")).isPresent();
        assertThat(registry.find("tags")).isEmpty();
    }

    @Test
    void viaEntriesAreOneHopOverSingleValuedRelationships() {
        QueryFieldRegistry registry = FilterTestFixtures.registry();

        Optional<QueryFieldRegistry.Entry> via = registry.find("assignedTo.name");
        assertThat(via).isPresent();
        assertThat(via.get()).isInstanceOf(QueryFieldRegistry.Via.class);
        assertThat(via.get().property().iri()).isEqualTo(FilterTestFixtures.NAME_IRI);
        assertThat(registry.find("assignedTo.assignedTo")).isEmpty();
    }

    @Test
    void datatypeShapes() {
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.STRING)))
                .isEqualTo(new QueryFieldRegistry.Shape("string", null));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.ANY_URI)))
                .isEqualTo(new QueryFieldRegistry.Shape("string", null));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.TIME)))
                .isEqualTo(new QueryFieldRegistry.Shape("string", "time"));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.DURATION)))
                .isEqualTo(new QueryFieldRegistry.Shape("string", "duration"));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.LONG)))
                .isEqualTo(new QueryFieldRegistry.Shape("integer", null));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.DOUBLE)))
                .isEqualTo(new QueryFieldRegistry.Shape("number", null));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.BOOLEAN)))
                .isEqualTo(new QueryFieldRegistry.Shape("boolean", null));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.DATE)))
                .isEqualTo(new QueryFieldRegistry.Shape("string", "date"));
        assertThat(QueryFieldRegistry.shapeOf(attribute(Datatype.DATE_TIME)))
                .isEqualTo(new QueryFieldRegistry.Shape("string", "date-time"));
        assertThat(QueryFieldRegistry.shapeOf(FilterTestFixtures.ASSIGNED_TO))
                .isEqualTo(new QueryFieldRegistry.Shape("string", "uuid"));
    }

    @Test
    void anyFieldsHoldDirectAttributesOnly() {
        QueryFieldRegistry registry = FilterTestFixtures.registry();

        assertThat(registry.anyFields().all())
                .extracting(definition -> definition.getPath())
                .containsExactlyInAnyOrder("status", "priority");
    }

    private static AttributeDefinition attribute(Datatype datatype) {
        return new AttributeDefinition(
                "https://sequeless.dev/ns/ft#value",
                "value",
                new Cardinality(0, OptionalInt.of(1)),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                datatype,
                true,
                true);
    }
}
