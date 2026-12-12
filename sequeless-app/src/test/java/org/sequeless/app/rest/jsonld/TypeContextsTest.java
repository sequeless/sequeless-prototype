package org.sequeless.app.rest.jsonld;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;

class TypeContextsTest {

    private static final String NS = "https://sequeless.org/ns/ref#";
    private static final String TITLE_IRI = NS + "title";
    private static final String OWNER_IRI = NS + "owner";
    private static final String PROJECT_IRI = NS + "Project";

    private static final Map<Datatype, String> XSD_TERMS = Map.ofEntries(
            Map.entry(Datatype.INTEGER, "xsd:integer"),
            Map.entry(Datatype.LONG, "xsd:long"),
            Map.entry(Datatype.DECIMAL, "xsd:decimal"),
            Map.entry(Datatype.DOUBLE, "xsd:double"),
            Map.entry(Datatype.BOOLEAN, "xsd:boolean"),
            Map.entry(Datatype.DATE, "xsd:date"),
            Map.entry(Datatype.TIME, "xsd:time"),
            Map.entry(Datatype.DATE_TIME, "xsd:dateTime"),
            Map.entry(Datatype.DURATION, "xsd:duration"),
            Map.entry(Datatype.ANY_URI, "xsd:anyURI"));

    @Test
    void mapsEachPropertyToItsIri() {
        Map<String, Object> context =
                TypeContexts.of(project(attribute(TITLE_IRI, Datatype.STRING), relationship(OWNER_IRI)));

        assertThat(context.get("title")).isEqualTo(TITLE_IRI);
        assertThat(context.get("owner")).isEqualTo(OWNER_IRI);
    }

    @Test
    void datatypesGetXsdCoercion() {
        for (Datatype datatype : Datatype.values()) {
            Map<String, Object> context = TypeContexts.of(project(attribute(NS + datatype.name(), datatype)));

            Object term = context.get(datatype.name());
            if (datatype == Datatype.STRING) {
                assertThat(term).as("STRING").isEqualTo(NS + "STRING");
            } else {
                assertThat(term)
                        .as(datatype.name())
                        .isEqualTo(Map.of("@id", NS + datatype.name(), "@type", XSD_TERMS.get(datatype)));
            }
        }
        assertThat(XSD_TERMS).hasSize(Datatype.values().length - 1);
    }

    @Test
    void relationshipHasNoTypeCoercion() {
        Map<String, Object> context = TypeContexts.of(project(relationship(OWNER_IRI)));

        assertThat(context.get("owner")).isEqualTo(OWNER_IRI);
    }

    @Test
    void propertiesAndReferencesAreNest() {
        Map<String, Object> context = TypeContexts.of(project(attribute(TITLE_IRI, Datatype.STRING)));

        assertThat(context.get("properties")).isEqualTo("@nest");
        assertThat(context.get("references")).isEqualTo("@nest");
    }

    @Test
    void envelopeTermsAreDefined() {
        Map<String, Object> context = TypeContexts.of(project(attribute(TITLE_IRI, Datatype.STRING)));

        assertThat(context.get("@version")).isEqualTo(1.1);
        assertThat(context.get("xsd")).isEqualTo("http://www.w3.org/2001/XMLSchema#");
        assertThat(context.get("api")).isEqualTo("https://sequeless.org/ns/api#");
        assertThat(context.get("id")).isEqualTo("api:id");
        assertThat(context.get("type")).isEqualTo("api:type");
        assertThat(context.get("typeIri")).isEqualTo("api:typeIri");
        assertThat(context.get("state")).isEqualTo("api:state");
        assertThat(context.get("label")).isEqualTo("api:label");
        assertThat(context.get("version")).isEqualTo(Map.of("@id", "api:version", "@type", "xsd:long"));
        assertThat(context.get("related")).isEqualTo(Map.of("@id", "api:related", "@type", "@json"));
    }

    @Test
    void auditHasScopedContext() {
        Map<String, Object> context = TypeContexts.of(project(attribute(TITLE_IRI, Datatype.STRING)));

        @SuppressWarnings("unchecked")
        Map<String, Object> audit = (Map<String, Object>) context.get("audit");
        assertThat(audit.get("@id")).isEqualTo("api:audit");
        @SuppressWarnings("unchecked")
        Map<String, Object> scoped = (Map<String, Object>) audit.get("@context");
        assertThat(scoped.keySet()).containsExactly("createdAt", "createdBy", "updatedAt", "updatedBy");
        assertThat(scoped.get("createdAt")).isEqualTo(Map.of("@id", "api:createdAt", "@type", "xsd:dateTime"));
        assertThat(scoped.get("createdBy")).isEqualTo("api:createdBy");
    }

    @Test
    void propertyNamedLikeAnEnvelopeTermIsOmitted() {
        Map<String, Object> context = TypeContexts.of(
                project(attribute(NS + "state", Datatype.STRING), attribute(NS + "label", Datatype.STRING)));

        assertThat(context.get("state")).isEqualTo("api:state");
        assertThat(context.get("label")).isEqualTo(NS + "label");
    }

    @Test
    void contextIsDeterministic() {
        TypeDefinition type = project(attribute(TITLE_IRI, Datatype.STRING), relationship(OWNER_IRI));

        Map<String, Object> first = TypeContexts.of(type);
        Map<String, Object> second = TypeContexts.of(type);

        assertThat(first).isEqualTo(second);
        assertThat(List.copyOf(first.keySet())).isEqualTo(List.copyOf(second.keySet()));
    }

    private static TypeDefinition project(PropertyDefinition... properties) {
        return new TypeDefinition(PROJECT_IRI, "Project", List.of(), List.of(properties), DisplayHints.none(), false);
    }

    private static AttributeDefinition attribute(String iri, Datatype datatype) {
        return new AttributeDefinition(
                iri,
                iri.substring(iri.lastIndexOf('#') + 1),
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                datatype);
    }

    private static RelationshipDefinition relationship(String iri) {
        return new RelationshipDefinition(
                iri,
                "owner",
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                NS + "Person",
                Optional.empty(),
                false);
    }
}
