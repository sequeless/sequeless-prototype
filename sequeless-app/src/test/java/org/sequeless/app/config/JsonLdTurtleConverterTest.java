package org.sequeless.app.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.apache.jena.datatypes.xsd.XSDDatatype;
import org.apache.jena.graph.Graph;
import org.apache.jena.graph.Node;
import org.apache.jena.graph.NodeFactory;
import org.apache.jena.riot.Lang;
import org.apache.jena.riot.RDFParser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.rest.QueryResultResponse;
import org.sequeless.app.rest.ReferenceResponse;
import org.sequeless.app.rest.TypeDetailResponse;
import org.sequeless.app.rest.jsonld.JsonLdDecorator;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.sequeless.app.rest.jsonld.TypeContexts;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.store.core.api.TypeDescription;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.mock.http.MockHttpOutputMessage;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.HandlerMapping;
import tools.jackson.databind.json.JsonMapper;

class JsonLdTurtleConverterTest {

    private static final String NS = "https://sequeless.org/ns/ref#";
    private static final String HYDRA = "http://www.w3.org/ns/hydra/core#";
    private static final String RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
    private static final String PROJECT_IRI = NS + "Project";
    private static final String PERSON_IRI = NS + "Person";
    private static final String ID = "3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11";
    private static final String OWNER_ID = "9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933";
    private static final String REQUEST_URL = "https://example.org/api/objects/Project/" + ID;
    private static final MediaType TURTLE = MediaType.parseMediaType("text/turtle");

    private static final TypeDefinition PERSON = new TypeDefinition(
            PERSON_IRI,
            "Person",
            List.of(),
            List.of(attribute(NS + "name", Datatype.STRING)),
            DisplayHints.none(),
            false);

    private static final TypeDefinition PROJECT = new TypeDefinition(
            PROJECT_IRI,
            "Project",
            List.of(),
            List.of(
                    attribute(NS + "title", Datatype.STRING),
                    attribute(NS + "openTaskCount", Datatype.INTEGER),
                    attribute(NS + "totalEstimatedHours", Datatype.DECIMAL),
                    new RelationshipDefinition(
                            NS + "owner",
                            "owner",
                            Cardinality.optional(),
                            false,
                            false,
                            false,
                            false,
                            false,
                            DisplayHints.none(),
                            PERSON_IRI,
                            Optional.empty(),
                            false)),
            DisplayHints.none(),
            false);

    private static final Schema SCHEMA =
            new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of("ex", NS), List.of(PROJECT, PERSON));

    private final MetaModelService metaModelService = mock(MetaModelService.class);
    private final JsonMapper jsonMapper = JsonMapper.builder().build();

    @AfterEach
    void clearRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void turtleIsIsomorphicToTheJsonLdGraph() throws Exception {
        stubOntology();
        BusinessObjectResponse project = project();
        JsonLdDecorator inline =
                JsonLdDecorator.inline(new JsonLdIris("", "", "/api"), name -> TypeContexts.of(PROJECT));
        String json = jsonMapper.writeValueAsString(inline.object(jsonMapper.convertValue(project, Map.class)));
        Graph fromJsonLd =
                RDFParser.fromString(json, Lang.JSONLD11).base(REQUEST_URL).toGraph();

        Graph fromTurtle = parse(write(converter(""), project, objectRequest()));

        assertThat(fromTurtle.isIsomorphicWith(fromJsonLd)).isTrue();
    }

    @Test
    void turtleForObjectContainsTypeAndProperties() throws Exception {
        stubOntology();

        Graph graph = parse(write(converter(""), project(), objectRequest()));

        Node subject = node(REQUEST_URL);
        assertThat(graph.contains(subject, node(RDF_TYPE), node(PROJECT_IRI))).isTrue();
        assertThat(graph.contains(subject, node(NS + "title"), NodeFactory.createLiteralString("Alpha")))
                .isTrue();
        assertThat(graph.contains(
                        subject, node(NS + "openTaskCount"), NodeFactory.createLiteralDT("4", XSDDatatype.XSDinteger)))
                .isTrue();
    }

    @Test
    void relationshipHasLiteralAndLink() throws Exception {
        stubOntology();

        Graph graph = parse(write(converter(""), project(), objectRequest()));

        Node subject = node(REQUEST_URL);
        assertThat(graph.contains(subject, node(NS + "owner"), NodeFactory.createLiteralString(OWNER_ID)))
                .isTrue();
        assertThat(graph.contains(
                        subject, node(NS + "owner"), node("https://example.org/api/objects/Person/" + OWNER_ID)))
                .isTrue();
    }

    @Test
    void pageHasCollectionMembers() throws Exception {
        stubOntology();
        QueryResultResponse page = new QueryResultResponse(List.of(project()), 0, 20, 1L, 1, Map.of());
        MockHttpServletRequest request = objectRequest();
        request.setRequestURI("/api/objects/Project");

        Graph graph = parse(write(converter(""), page, request));

        Node collection = node("https://example.org/api/objects/Project");
        assertThat(graph.contains(collection, node(RDF_TYPE), node(HYDRA + "Collection")))
                .isTrue();
        assertThat(graph.contains(collection, node(HYDRA + "member"), node(REQUEST_URL)))
                .isTrue();
    }

    @Test
    void typeDetailIsWrittenAsApiType() throws Exception {
        stubOntology();
        TypeDetailResponse detail = new TypeDetailResponse(
                PROJECT_IRI, "Project", "Project", false, List.of(), null, false, List.of(), null);
        MockHttpServletRequest request = objectRequest();
        request.setRequestURI("/api/types/Project");

        Graph graph = parse(write(converter(""), detail, request));

        assertThat(graph.contains(node(PROJECT_IRI), node(RDF_TYPE), node("https://sequeless.org/ns/api#Type")))
                .isTrue();
    }

    @Test
    void writesNothingForOtherBodyClasses() {
        JsonLdTurtleConverter converter = converter("");

        assertThat(converter.canWrite(List.class, TURTLE)).isFalse();
        assertThat(converter.canWrite(ProblemDetail.class, TURTLE)).isFalse();
        assertThat(converter.canWrite(String.class, TURTLE)).isFalse();
        assertThat(converter.canWrite(BusinessObjectResponse.class, MediaType.APPLICATION_JSON))
                .isFalse();
        assertThat(converter.canWrite(BusinessObjectResponse.class, TURTLE)).isTrue();
    }

    @Test
    void readsNothing() {
        JsonLdTurtleConverter converter = converter("");

        assertThat(converter.canRead(BusinessObjectResponse.class, TURTLE)).isFalse();
        assertThat(converter.getSupportedMediaTypes()).containsExactly(TURTLE);
    }

    @Test
    void cacheControlIsNoStoreOnlyWithoutBaseIri() throws Exception {
        stubOntology();

        MockHttpOutputMessage unset = write(converter(""), project(), objectRequest());
        MockHttpOutputMessage set = write(converter("https://api.example.test"), project(), null);

        assertThat(unset.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(set.getHeaders().getCacheControl()).isNull();
    }

    @Test
    void configuredBaseIriIsUsedForTheIris() throws Exception {
        stubOntology();

        MockHttpOutputMessage out = write(converter("https://api.example.test"), project(), null);

        Graph graph = parse(new String(out.getBodyAsBytes(), StandardCharsets.UTF_8));
        assertThat(graph.contains(
                        node("https://api.example.test/api/objects/Project/" + ID), node(RDF_TYPE), node(PROJECT_IRI)))
                .isTrue();
    }

    private void stubOntology() {
        when(metaModelService.schema(any(Scope.class))).thenReturn(SCHEMA);
        when(metaModelService.describeType(any(Scope.class), eq("Project")))
                .thenReturn(new TypeDescription(PROJECT, Optional.empty(), Map.of(), SCHEMA));
        when(metaModelService.describeType(any(Scope.class), eq("Person")))
                .thenReturn(new TypeDescription(PERSON, Optional.empty(), Map.of(), SCHEMA));
    }

    private JsonLdTurtleConverter converter(String baseIri) {
        return new JsonLdTurtleConverter(jsonMapper, metaModelService, baseIri, "/api");
    }

    /**
     * Writes {@code body} as Turtle inside a request context. A {@code null} request leaves the context unset, which
     * is valid only when a base IRI is configured.
     */
    private static MockHttpOutputMessage write(
            JsonLdTurtleConverter converter, Object body, MockHttpServletRequest request) throws Exception {
        if (request != null) {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        }
        MockHttpOutputMessage out = new MockHttpOutputMessage();
        converter.write(body, TURTLE, out);
        return out;
    }

    private static Graph parse(MockHttpOutputMessage out) {
        return parse(new String(out.getBodyAsBytes(), StandardCharsets.UTF_8));
    }

    private static Graph parse(String turtle) {
        return RDFParser.fromString(turtle, Lang.TURTLE).base(REQUEST_URL).toGraph();
    }

    private static MockHttpServletRequest objectRequest() {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/objects/Project/" + ID);
        request.setScheme("https");
        request.setServerName("example.org");
        request.setServerPort(443);
        request.setAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE, Map.of("type", "Project"));
        return request;
    }

    private static BusinessObjectResponse project() {
        return new BusinessObjectResponse(
                UUID.fromString(ID),
                "Project",
                PROJECT_IRI,
                3L,
                "Active",
                Map.of(
                        "title",
                        "Alpha",
                        "openTaskCount",
                        4,
                        "totalEstimatedHours",
                        new BigDecimal("12.5"),
                        "owner",
                        OWNER_ID),
                new BusinessObjectResponse.AuditResponse(
                        Instant.parse("2026-12-01T09:30:00Z"),
                        "anonymous",
                        Instant.parse("2026-12-02T14:05:00Z"),
                        "anonymous"),
                Map.of("owner", new ReferenceResponse(UUID.fromString(OWNER_ID), "Person", "Ann")));
    }

    private static Node node(String iri) {
        return NodeFactory.createURI(iri);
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
}
