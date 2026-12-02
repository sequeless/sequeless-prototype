package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.apache.jena.graph.Graph;
import org.apache.jena.graph.Node;
import org.apache.jena.graph.NodeFactory;
import org.apache.jena.riot.Lang;
import org.apache.jena.riot.RDFParser;
import org.junit.jupiter.api.Test;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Unit-tests {@link ApiDocumentationMapper} against hand-built schema records. The JSON-LD check
 * parses the rendered map with Jena as the acceptance gate; Jackson is used here only to serialise
 * the map to text, never by the mapper itself.
 */
class ApiDocumentationMapperTest {

    private static final String NS = "https://sequeless.org/vocab/sq";
    private static final String TASK_IRI = NS + "#Task";
    private static final String PROJECT_IRI = NS + "#Project";
    private static final String ITEM_IRI = NS + "#Item";
    private static final String STATUS_IRI = NS + "#status";
    private static final String BELONGS_TO_PROJECT_IRI = NS + "#belongsToProject";
    private static final String OPEN_TASK_COUNT_IRI = NS + "#openTaskCount";

    private static final String DOC_PATH = "/api/doc";
    private static final String ENTRY_PATH = "/api/entrypoint";
    private static final String BASE = "https://example.test/";
    private static final String HYDRA = "http://www.w3.org/ns/hydra/core#";
    private static final String RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

    private static final AttributeDefinition STATUS = new AttributeDefinition(
            STATUS_IRI,
            "status",
            Cardinality.optional(),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING);

    private static final RelationshipDefinition BELONGS_TO_PROJECT = new RelationshipDefinition(
            BELONGS_TO_PROJECT_IRI,
            "belongs to project",
            Cardinality.required(),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            PROJECT_IRI,
            Optional.empty(),
            false);

    private static final AttributeDefinition OPEN_TASK_COUNT = new AttributeDefinition(
            OPEN_TASK_COUNT_IRI,
            "open task count",
            Cardinality.optional(),
            false,
            false,
            false,
            true,
            false,
            DisplayHints.none(),
            Datatype.INTEGER);

    /** Deliberately not alphabetical: Task sorts after Project, so a sort would break the order test. */
    private static final TypeDefinition TASK = new TypeDefinition(
            TASK_IRI, "Task", List.of(), List.of(STATUS, BELONGS_TO_PROJECT), DisplayHints.none(), false);

    private static final TypeDefinition PROJECT = new TypeDefinition(
            PROJECT_IRI, "Project", List.of(ITEM_IRI), List.of(OPEN_TASK_COUNT), DisplayHints.none(), false);

    private static final Schema SCHEMA =
            new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(TASK, PROJECT));

    @Test
    void supportedClassesKeepTheSchemaTypeOrder() {
        assertThat(supportedClasses(document()))
                .extracting(cls -> cls.get("@id"))
                .containsExactly(TASK_IRI, PROJECT_IRI);
    }

    @Test
    void bothDocumentsParseAsJsonLd11() throws JsonProcessingException {
        ObjectMapper mapper = new ObjectMapper();

        Graph apiDocumentation = parse(mapper.writeValueAsString(document()));
        Graph entryPoint = parse(mapper.writeValueAsString(entryPoint()));

        assertThat(apiDocumentation.size()).isPositive();
        assertThat(entryPoint.size()).isPositive();
        Node taskIri = NodeFactory.createURI(TASK_IRI);
        Node rdfType = NodeFactory.createURI(RDF_TYPE);
        Node hydraClass = NodeFactory.createURI(HYDRA + "Class");
        assertThat(apiDocumentation.contains(taskIri, rdfType, hydraClass)).isTrue();
    }

    @Test
    void entryPointHasTheContractedKeysInOrder() {
        Map<String, Object> entry = entryPoint();

        assertThat(entry.keySet()).containsExactly("@context", "@id", "@type", "hydra:title", "hydra:apiDocumentation");
        assertThat(contextOf(entry).keySet()).containsExactly("hydra", "rdf", "rdfs", "xsd");
        assertThat(entry.get("@id")).isEqualTo(ENTRY_PATH);
        assertThat(entry.get("@type")).isEqualTo("hydra:Resource");
        assertThat(entry.get("hydra:title")).isEqualTo("Sequeless API");
        assertThat(entry.get("hydra:apiDocumentation")).isEqualTo(Map.of("@id", DOC_PATH));
    }

    @Test
    void superTypesRenderAsSubClassOfAndAreOmittedWhenAbsent() {
        assertThat(supportedClasses(document()).get(1).get("rdfs:subClassOf"))
                .isEqualTo(List.of(Map.of("@id", ITEM_IRI)));
        assertThat(supportedClasses(document()).get(0)).doesNotContainKey("rdfs:subClassOf");
    }

    @Test
    void relationshipPropertyIsAHydraLinkToItsTargetType() {
        Map<String, Object> supported =
                supportedProperties(supportedClasses(document()).get(0)).get(1);

        assertThat(supported.get("@type")).isEqualTo("hydra:SupportedProperty");
        assertThat(supported.get("hydra:title")).isEqualTo("belongs to project");
        assertThat(supported.get("hydra:required")).isEqualTo(true);
        assertThat(supported.get("hydra:writable")).isEqualTo(true);
        Map<String, Object> property = hydraProperty(supported);
        assertThat(property.get("@id")).isEqualTo(BELONGS_TO_PROJECT_IRI);
        assertThat(property.get("@type")).isEqualTo("hydra:Link");
        assertThat(property.get("rdfs:range")).isEqualTo(Map.of("@id", PROJECT_IRI));
    }

    @Test
    void attributePropertyIsAnRdfPropertyWithXsdRange() {
        Map<String, Object> supported =
                supportedProperties(supportedClasses(document()).get(0)).get(0);

        assertThat(supported.get("hydra:title")).isEqualTo("status");
        assertThat(supported).doesNotContainKey("hydra:required");
        assertThat(supported.get("hydra:writable")).isEqualTo(true);
        Map<String, Object> property = hydraProperty(supported);
        assertThat(property.get("@id")).isEqualTo(STATUS_IRI);
        assertThat(property.get("@type")).isEqualTo("rdf:Property");
        assertThat(property.get("rdfs:range")).isEqualTo(Map.of("@id", Datatype.STRING.xsdIri()));
    }

    @Test
    void readOnlyPropertyIsNotWritable() {
        Map<String, Object> supported =
                supportedProperties(supportedClasses(document()).get(1)).get(0);

        assertThat(supported.get("hydra:writable")).isEqualTo(false);
    }

    private static Map<String, Object> document() {
        return ApiDocumentationMapper.apiDocumentation(SCHEMA, DOC_PATH, ENTRY_PATH);
    }

    private static Map<String, Object> entryPoint() {
        return ApiDocumentationMapper.entryPoint(ENTRY_PATH, DOC_PATH);
    }

    private static Graph parse(String json) {
        return RDFParser.fromString(json, Lang.JSONLD11).base(BASE).toGraph();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> supportedClasses(Map<String, Object> document) {
        return (List<Map<String, Object>>) document.get("hydra:supportedClass");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> supportedProperties(Map<String, Object> cls) {
        return (List<Map<String, Object>>) cls.get("hydra:supportedProperty");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> hydraProperty(Map<String, Object> supported) {
        return (Map<String, Object>) supported.get("hydra:property");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> contextOf(Map<String, Object> document) {
        return (Map<String, Object>) document.get("@context");
    }
}
