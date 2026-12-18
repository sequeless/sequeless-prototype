package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import org.apache.jena.graph.Graph;
import org.apache.jena.graph.Node;
import org.apache.jena.graph.NodeFactory;
import org.apache.jena.riot.Lang;
import org.apache.jena.riot.RDFParser;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.hydra.EntryPointLinks.OperationLink;
import org.sequeless.app.rest.jsonld.IriTemplate;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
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
    private static final String STATE_OPEN = NS + "#open";
    private static final String STATE_DONE = NS + "#done";

    private static final String DOC_PATH = "/api/doc";
    private static final String ENTRY_PATH = "/api/entrypoint";
    private static final String BASE = "https://example.test/";
    private static final String HYDRA = "http://www.w3.org/ns/hydra/core#";
    private static final String RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

    /** Single-valued: {@code atMost(1)} is the schema's form of one optional value; {@code optional()} is unbounded. */
    private static final AttributeDefinition STATUS = new AttributeDefinition(
            STATUS_IRI,
            "status",
            Cardinality.atMost(1),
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
                .startsWith(TASK_IRI, PROJECT_IRI);
    }

    @Test
    void bothDocumentsParseAsJsonLd11() throws JsonProcessingException {
        ObjectMapper mapper = new ObjectMapper();

        Graph apiDocumentation = parse(mapper.writeValueAsString(document(Optional.of(links()))));
        Graph entryPoint = parse(mapper.writeValueAsString(entryPoint(Optional.of(links()))));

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
        assertThat(contextOf(entry).keySet()).containsExactly("hydra", "rdf", "rdfs", "xsd", "api");
        assertThat(entry.get("@id")).isEqualTo(ENTRY_PATH);
        assertThat(entry.get("@type")).isEqualTo(List.of("hydra:Resource", "api:EntryPoint"));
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

    @Test
    void theStaticDocumentHasNoTypeClassesAndNoOperationKeysWhateverTypesArePassed() {
        Map<String, Object> document = document(Optional.empty());

        assertThat(ids(document)).isEmpty();
        assertThat(entryPoint(Optional.empty()).keySet())
                .containsExactly("@context", "@id", "@type", "hydra:title", "hydra:apiDocumentation");
    }

    @Test
    void entryPointKeysEachLinkAsAnIriTemplate() {
        OperationLink link = links().get(0);

        Map<String, Object> entry = entryPoint(Optional.of(List.of(link)));

        assertThat(entry).containsKey("api:" + link.name());
        Map<String, Object> template = mapOf(entry.get("api:" + link.name()));
        assertThat(template.get("@type")).isEqualTo("hydra:IriTemplate");
        assertThat(template.get("hydra:template")).isEqualTo(link.iriTemplate().template());
        assertThat(template.get("hydra:variableRepresentation")).isEqualTo("hydra:BasicRepresentation");
        assertThat(template.get("hydra:mapping"))
                .asInstanceOf(org.assertj.core.api.InstanceOfAssertFactories.LIST)
                .hasSize(link.iriTemplate().variables().size());
    }

    @Test
    void operationsAddTheEntryPointClassWithOneTemplatedLinkEach() {
        List<OperationLink> links = links();

        Map<String, Object> entryClass = classById(document(Optional.of(links)), "api:EntryPoint");

        assertThat(supportedProperties(entryClass)).hasSize(links.size());
        Map<String, Object> first = supportedProperties(entryClass).get(0);
        assertThat(first.get("hydra:readable")).isEqualTo(true);
        assertThat(first.get("hydra:writable")).isEqualTo(false);
        assertThat(hydraProperty(first).get("@type")).isEqualTo("hydra:TemplatedLink");
    }

    @Test
    void everyRequestClassPropertyIsWritableAndTheEnvelopeIsRequired() {
        Map<String, Object> document = document(Optional.of(links()));

        List<Map<String, Object>> requestClasses = requestClasses(document);
        assertThat(requestClasses).isNotEmpty();
        for (Map<String, Object> cls : requestClasses) {
            assertThat(supportedProperties(cls)).allSatisfy(supported -> {
                assertThat(supported).containsEntry("hydra:writable", true);
            });
        }
        assertThat(supportedProperties(classById(document, "api:Task.EditRequest")))
                .allSatisfy(supported -> assertThat(supported).containsEntry("hydra:required", true));
        assertThat(supportedProperties(classById(document, "api:FireRequest")))
                .allSatisfy(supported -> assertThat(supported).containsEntry("hydra:required", true));
    }

    @Test
    void everyRequestClassPropertyIsNotReadable() {
        List<Map<String, Object>> requestClasses = requestClasses(document(Optional.of(links())));

        assertThat(requestClasses).isNotEmpty();
        for (Map<String, Object> cls : requestClasses) {
            assertThat(supportedProperties(cls))
                    .allSatisfy(supported -> assertThat(supported).containsEntry("hydra:readable", false));
        }
    }

    @Test
    void theWritablePropertiesCarryApiMultipleFromTheirCardinality() {
        Map<String, Object> properties = classById(document(Optional.of(links())), "api:Task.Properties");

        assertThat(supportedProperties(properties))
                .extracting(supported -> supported.get("api:name"), supported -> supported.get("api:multiple"))
                .containsExactly(tuple("status", false), tuple("belongsToProject", true));
    }

    @Test
    void apiMultipleIsFalseOnlyWhereAPropertyTakesAtMostOneValue() {
        TypeDefinition shape = new TypeDefinition(
                NS + "#Shape",
                "Shape",
                List.of(),
                List.of(
                        attribute("exactlyOne", Cardinality.exactly(1)),
                        attribute("atMostOne", Cardinality.atMost(1)),
                        attribute("zeroOrOne", Cardinality.range(0, 1)),
                        attribute("anyNumber", Cardinality.optional()),
                        attribute("atMostTwo", Cardinality.atMost(2)),
                        attribute("oneOrMore", Cardinality.required())),
                DisplayHints.none(),
                false);
        Schema schema = new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(shape));

        Map<String, Object> document =
                ApiDocumentationMapper.apiDocumentation(schema.types(), DOC_PATH, ENTRY_PATH, Optional.of(List.of()));

        assertThat(supportedProperties(classById(document, "api:Shape.Properties")))
                .extracting(supported -> supported.get("api:name"), supported -> supported.get("api:multiple"))
                .containsExactly(
                        tuple("exactlyOne", false),
                        tuple("atMostOne", false),
                        tuple("zeroOrOne", false),
                        tuple("anyNumber", true),
                        tuple("atMostTwo", true),
                        tuple("oneOrMore", true));
    }

    @Test
    void aReadOnlyPropertyIsAbsentFromTheRequestClassButStaysOnTheType() {
        Map<String, Object> document = document(Optional.of(List.of()));

        assertThat(supportedProperties(classById(document, "api:Project.Properties")))
                .isEmpty();
        assertThat(supportedProperties(classById(document, PROJECT_IRI)))
                .extracting(supported -> supported.get("api:name"))
                .containsExactly("openTaskCount");
    }

    @Test
    void everySupportedPropertyOfATypeOrRequestClassCarriesItsApiName() {
        Map<String, Object> document = document(Optional.of(links()));

        for (Map<String, Object> cls : supportedClasses(document)) {
            if ("api:EntryPoint".equals(cls.get("@id"))) {
                continue;
            }
            assertThat(supportedProperties(cls))
                    .allSatisfy(supported -> assertThat(supported).containsKey("api:name"));
        }
        assertThat(supportedProperties(supportedClasses(document).get(1)).get(0))
                .containsEntry("api:name", "openTaskCount");
    }

    @Test
    void aPropertyWhoseNameBreaksTheNameRuleGetsNoApiName() {
        AttributeDefinition badName = new AttributeDefinition(
                NS + "#9lives",
                "nine lives",
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                Datatype.STRING);
        Schema schema = new Schema(
                new OntologyVersion(1),
                NS,
                Optional.empty(),
                Map.of(),
                List.of(new TypeDefinition(
                        NS + "#Cat", "Cat", List.of(), List.of(badName), DisplayHints.none(), false)));

        Map<String, Object> document =
                ApiDocumentationMapper.apiDocumentation(schema.types(), DOC_PATH, ENTRY_PATH, Optional.of(List.of()));

        assertThat(supportedProperties(supportedClasses(document).get(0)).get(0))
                .doesNotContainKey("api:name");
    }

    @Test
    void aTypeWhoseNameBreaksTheNameRuleHasNoRequestClasses() {
        TypeDefinition badName =
                new TypeDefinition(NS + "#1Thing", "Thing", List.of(), List.of(), DisplayHints.none(), false);
        Schema schema = new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(badName));

        Map<String, Object> document =
                ApiDocumentationMapper.apiDocumentation(schema.types(), DOC_PATH, ENTRY_PATH, Optional.of(List.of()));

        assertThat(ids(document))
                .doesNotContain("api:1Thing.AddRequest", "api:1Thing.EditRequest", "api:1Thing.Properties");
    }

    @Test
    void anAbstractTypeHasEditButNoAddRequest() {
        TypeDefinition base = new TypeDefinition(NS + "#Base", "Base", List.of(), List.of(), DisplayHints.none(), true);
        Schema schema = new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(base));

        Map<String, Object> document =
                ApiDocumentationMapper.apiDocumentation(schema.types(), DOC_PATH, ENTRY_PATH, Optional.of(List.of()));

        assertThat(ids(document)).contains("api:Base.EditRequest").doesNotContain("api:Base.AddRequest");
    }

    @Test
    void fireRequestIsEmittedOnceEvenWithZeroOperations() {
        Map<String, Object> document = document(Optional.of(List.of()));

        assertThat(ids(document)).containsOnlyOnce("api:FireRequest");
        assertThat(ids(document)).contains("api:EntryPoint", "api:Task.AddRequest", "api:Task.EditRequest");
    }

    @Test
    void theEnvelopePropertiesRangeIsAClassOfTheDocument() {
        Map<String, Object> document = document(Optional.of(List.of()));

        Map<String, Object> add = classById(document, "api:Task.AddRequest");
        Map<String, Object> property = hydraProperty(supportedProperties(add).get(0));
        assertThat(property.get("@id")).isEqualTo("api:Task.AddRequest.properties");
        assertThat(property.get("@type")).isEqualTo("rdf:Property");
        assertThat(property.get("rdfs:range")).isEqualTo(Map.of("@id", "api:Task.Properties"));
        assertThat(ids(document)).contains("api:Task.Properties");
    }

    @Test
    void aRelationshipInTheWritablePropertiesIsAHydraLinkToItsTargetType() {
        Map<String, Object> properties = classById(document(Optional.of(List.of())), "api:Task.Properties");

        Map<String, Object> belongs = supportedProperties(properties).stream()
                .filter(supported -> "belongs to project".equals(supported.get("hydra:title")))
                .findFirst()
                .orElseThrow();
        assertThat(hydraProperty(belongs).get("@type")).isEqualTo("hydra:Link");
        assertThat(hydraProperty(belongs).get("rdfs:range")).isEqualTo(Map.of("@id", PROJECT_IRI));
    }

    /**
     * For every operation, its template variables and the top-level body keys of its request class are disjoint. The
     * keys are read from the document a client receives, so a variable or a key added later that collides fails here.
     * The links include a fire operation, so the {@code expectedVersion} body is checked as well.
     */
    @Test
    void templateVariablesNeverShareANameWithBodyKeys() {
        List<OperationLink> operations = links(ApiDocumentationMapperTest::taskMachine);
        Map<String, Object> document = document(Optional.of(operations));

        assertThat(operations)
                .extracting(OperationLink::expects)
                .contains("api:Task.AddRequest", "api:Task.EditRequest", "api:FireRequest");
        for (OperationLink operation : operations) {
            List<String> bodyKeys = bodyKeysOf(document, operation.expects());
            List<String> collisions = operation.iriTemplate().variables().stream()
                    .map(IriTemplate.Variable::name)
                    .filter(bodyKeys::contains)
                    .toList();
            assertThat(collisions).as(operation.name()).isEmpty();
        }
    }

    @Test
    void theMapperSourceImportsNoSpringJacksonOrJena() throws IOException {
        String source =
                Files.readString(Path.of("src/main/java/org/sequeless/app/rest/hydra/ApiDocumentationMapper.java"));

        assertThat(source)
                .doesNotContain("import org.springframework")
                .doesNotContain("import com.fasterxml")
                .doesNotContain("import org.apache.jena");
    }

    private static List<OperationLink> links() {
        return links(id -> Optional.empty());
    }

    private static List<OperationLink> links(Function<String, Optional<StateMachineDefinition>> stateMachineOf) {
        return EntryPointLinks.links(
                SCHEMA,
                stateMachineOf,
                new Automation(SCHEMA.ontologyVersion(), Map.of()),
                new JsonLdIris("", "", "/api"));
    }

    /**
     * The state machine of a type: Task has one user-fireable transition, {@code hold}, so the links include a fire
     * operation. Every other type has none.
     */
    private static Optional<StateMachineDefinition> taskMachine(String typeIri) {
        if (!TASK_IRI.equals(typeIri)) {
            return Optional.empty();
        }
        State open = new State(STATE_OPEN, "Open", 0);
        State done = new State(STATE_DONE, "Done", 1);
        Transition hold = new Transition(
                "hold",
                STATE_OPEN,
                STATE_DONE,
                new UserActionTrigger(),
                Optional.empty(),
                Optional.empty(),
                Optional.empty());
        return Optional.of(new StateMachineDefinition(TASK_IRI + "#machine", List.of(open, done), open, List.of(hold)));
    }

    /**
     * The {@code api:name} of each top-level key of an operation's request class, in document order. Empty when the
     * operation sends no body.
     */
    private static List<String> bodyKeysOf(Map<String, Object> document, String requestClass) {
        if (requestClass == null) {
            return List.of();
        }
        return supportedProperties(classById(document, requestClass)).stream()
                .map(supported -> (String) supported.get("api:name"))
                .toList();
    }

    private static Map<String, Object> document() {
        return document(Optional.of(List.of()));
    }

    private static Map<String, Object> document(Optional<List<OperationLink>> operations) {
        return ApiDocumentationMapper.apiDocumentation(SCHEMA.types(), DOC_PATH, ENTRY_PATH, operations);
    }

    private static Map<String, Object> entryPoint() {
        return entryPoint(Optional.of(List.of()));
    }

    private static Map<String, Object> entryPoint(Optional<List<OperationLink>> operations) {
        return ApiDocumentationMapper.entryPoint(ENTRY_PATH, DOC_PATH, operations);
    }

    private static Graph parse(String json) {
        return RDFParser.fromString(json, Lang.JSONLD11).base(BASE).toGraph();
    }

    private static AttributeDefinition attribute(String localName, Cardinality cardinality) {
        return new AttributeDefinition(
                NS + "#" + localName,
                localName,
                cardinality,
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                Datatype.STRING);
    }

    private static List<Map<String, Object>> requestClasses(Map<String, Object> document) {
        return supportedClasses(document).stream()
                .filter(cls -> ((String) cls.get("@id")).startsWith("api:"))
                .filter(cls -> !"api:EntryPoint".equals(cls.get("@id")))
                .toList();
    }

    private static List<String> ids(Map<String, Object> document) {
        return supportedClasses(document).stream()
                .map(cls -> (String) cls.get("@id"))
                .toList();
    }

    private static Map<String, Object> classById(Map<String, Object> document, String id) {
        return supportedClasses(document).stream()
                .filter(cls -> id.equals(cls.get("@id")))
                .findFirst()
                .orElseThrow();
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
    private static Map<String, Object> mapOf(Object value) {
        return (Map<String, Object>) value;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> contextOf(Map<String, Object> document) {
        return (Map<String, Object>) document.get("@context");
    }
}
