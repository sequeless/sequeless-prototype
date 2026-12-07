package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.node.TextNode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;
import org.sequeless.filter.api.FieldFilter;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.schema.api.AggregateFunction;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.store.core.api.TypeDescription;

/**
 * Checks that {@link TypeResponseMapper#toDetail} carries the three capability components on each
 * property, and that the rollup summary still spells its operator with the shared token table.
 */
class TypeResponseMapperOperatorsTest {

    private static final String NS = "https://sequeless.org/vocab/sq";
    private static final String TASK_IRI = NS + "#Task";
    private static final String PROJECT_IRI = NS + "#Project";
    private static final String PERSON_IRI = NS + "#Person";
    private static final String STATUS_IRI = NS + "#status";
    private static final String ASSIGNED_TO_IRI = NS + "#assignedTo";
    private static final String BELONGS_TO_PROJECT_IRI = NS + "#belongsToProject";
    private static final String OPEN_TASK_COUNT_IRI = NS + "#openTaskCount";

    private static final AttributeDefinition STATUS = new AttributeDefinition(
            STATUS_IRI,
            "status",
            Cardinality.atMost(1),
            true,
            true,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING);

    private static final RelationshipDefinition ASSIGNED_TO = new RelationshipDefinition(
            ASSIGNED_TO_IRI,
            "assignedTo",
            Cardinality.atMost(1),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            PERSON_IRI,
            Optional.empty(),
            false);

    private static final AttributeDefinition OPEN_TASK_COUNT = new AttributeDefinition(
            OPEN_TASK_COUNT_IRI,
            "openTaskCount",
            new Cardinality(0, OptionalInt.of(1)),
            false,
            false,
            false,
            true,
            false,
            DisplayHints.none(),
            Datatype.INTEGER);

    private static final TypeDefinition TASK =
            new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(STATUS, ASSIGNED_TO), DisplayHints.none(), false);

    private static final TypeDefinition PROJECT =
            new TypeDefinition(PROJECT_IRI, "Project", List.of(), List.of(OPEN_TASK_COUNT), DisplayHints.none(), false);

    private static final Schema SCHEMA =
            new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(TASK, PROJECT));

    @Test
    void descriptorCarriesFilterableSortableAndOperatorsForAttributeAndRelationship() {
        TypeDescription description = new TypeDescription(TASK, Optional.empty(), Map.of(), SCHEMA);

        TypeDetailResponse detail = TypeResponseMapper.toDetail(description, SCHEMA);

        AttributePropertyResponse status = (AttributePropertyResponse) named(detail, "status");
        assertThat(status.filterable()).isTrue();
        assertThat(status.sortable()).isTrue();
        assertThat(status.operators()).containsExactly("eq", "ne", "in", "contains", "startswith", "isnull", "notnull");

        RelationshipPropertyResponse assignedTo = (RelationshipPropertyResponse) named(detail, "assignedTo");
        assertThat(assignedTo.filterable()).isTrue();
        assertThat(assignedTo.sortable()).isTrue();
        assertThat(assignedTo.operators()).containsExactly("eq", "ne", "in", "isnull", "notnull");
    }

    @Test
    void rollupSummaryStillUsesTheOperatorTokens() {
        FieldFilter statusNotDone = new FieldFilter(STATUS_IRI, "is not", TextNode.valueOf("done"));
        DerivationRule openTaskCount = new RollupRule(
                TASK_IRI,
                BELONGS_TO_PROJECT_IRI,
                AggregateFunction.COUNT,
                Optional.empty(),
                Optional.of(statusNotDone),
                true);
        TypeDescription description =
                new TypeDescription(PROJECT, Optional.empty(), Map.of(OPEN_TASK_COUNT_IRI, openTaskCount), SCHEMA);

        TypeDetailResponse detail = TypeResponseMapper.toDetail(description, SCHEMA);

        AttributePropertyResponse property = (AttributePropertyResponse) named(detail, "openTaskCount");
        assertThat(property.derivation().summary())
                .isEqualTo("count(Task via belongsToProject where status ne 'done')");
    }

    private static PropertyResponse named(TypeDetailResponse detail, String name) {
        return detail.properties().stream()
                .filter(property -> nameOf(property).equals(name))
                .findFirst()
                .orElseThrow(() -> new AssertionError("No property named '" + name + "'"));
    }

    private static String nameOf(PropertyResponse property) {
        return switch (property) {
            case AttributePropertyResponse attribute -> attribute.name();
            case RelationshipPropertyResponse relationship -> relationship.name();
        };
    }
}
