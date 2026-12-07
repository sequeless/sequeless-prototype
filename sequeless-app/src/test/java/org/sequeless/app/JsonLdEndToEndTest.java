package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.jena.graph.Graph;
import org.apache.jena.graph.Node;
import org.apache.jena.graph.NodeFactory;
import org.apache.jena.riot.Lang;
import org.apache.jena.riot.RDFParser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.EntityExchangeResult;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the application on a random port against a real Postgres container and proves the JSON-LD and Turtle
 * responses end to end. It covers the {@code @} keys of the default JSON, the {@code application/ld+json} media type,
 * the type context endpoint and the Turtle graph.
 *
 * <p>It also covers the 406 for an unsupported {@code Accept}, and the bodies that must stay as they were.
 *
 * <p>Extends {@link PostgresTestcontainersSupport} as the other end-to-end classes do. The distinct
 * {@code spring.application.name} keeps this class's context from being shared with them.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-jsonld")
class JsonLdEndToEndTest extends PostgresTestcontainersSupport {

    private static final String NS = "https://sequeless.dev/ns/ref#";
    private static final String HYDRA = "http://www.w3.org/ns/hydra/core#";
    private static final String RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
    private static final String TURTLE = "text/turtle";
    private static final String LD_JSON = "application/ld+json";

    @LocalServerPort
    private int port;

    private RestTestClient restTestClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        restTestClient = RestTestClient.bindToServer()
                .baseUrl("http://localhost:" + port)
                .build();
    }

    @Test
    void defaultAcceptReturnsJsonWithAtKeys() throws Exception {
        BusinessObjectResponse person = createPerson();
        BusinessObjectResponse project = createProject(person.id());

        JsonNode body = json(fetch("/api/objects/Project/" + project.id(), null));

        assertThat(body.get("@context").asText()).isEqualTo("/api/types/Project/context");
        assertThat(body.get("@id").asText()).isEqualTo("/api/objects/Project/" + project.id());
        assertThat(body.get("@type").asText()).isEqualTo(project.typeIri());
        assertThat(body.get("id").asText()).isEqualTo(project.id().toString());
    }

    @Test
    void referencesEntriesCarryAtId() throws Exception {
        BusinessObjectResponse person = createPerson();
        BusinessObjectResponse project = createProject(person.id());

        JsonNode owner =
                json(fetch("/api/objects/Project/" + project.id(), null)).at("/references/owner");

        assertThat(owner.get("@id").asText()).isEqualTo("/api/objects/Person/" + person.id());
        assertThat(owner.get("type").asText()).isEqualTo("Person");
    }

    @Test
    void applicationJsonLdReturnsTheSameBodyWithLdContentType() throws Exception {
        BusinessObjectResponse person = createPerson();
        BusinessObjectResponse project = createProject(person.id());
        String uri = "/api/objects/Project/" + project.id();

        EntityExchangeResult<byte[]> plain = fetch(uri, null);
        EntityExchangeResult<byte[]> ld = fetch(uri, LD_JSON);

        assertThat(ld.getResponseHeaders().getContentType().toString()).startsWith(LD_JSON);
        assertThat(json(ld)).isEqualTo(json(plain));
    }

    @Test
    void contextEndpointReturnsLdJsonWithNest() throws Exception {
        EntityExchangeResult<byte[]> result = restTestClient
                .get()
                .uri("/api/types/Project/context")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult();

        assertThat(result.getResponseHeaders().getContentType().toString()).startsWith(LD_JSON);
        assertThat(result.getResponseHeaders().getETag()).isNotNull();
        assertThat(result.getResponseHeaders().getCacheControl()).isEqualTo("no-cache");
        JsonNode context = json(result).get("@context");
        assertThat(context.get("properties").asText()).isEqualTo("@nest");
        assertThat(context.get("references").asText()).isEqualTo("@nest");
        assertThat(context.get("owner").asText()).isEqualTo(NS + "owner");
    }

    @Test
    void turtleForObjectContainsTypeAndProperties() throws Exception {
        BusinessObjectResponse person = createPerson();
        BusinessObjectResponse project = createProject(person.id());
        String uri = "/api/objects/Project/" + project.id();
        String base = baseUrl() + uri;

        EntityExchangeResult<byte[]> result = fetch(uri, TURTLE);
        Graph graph = turtle(result, base);

        assertThat(result.getStatus().value()).isEqualTo(200);
        assertThat(result.getResponseHeaders().getContentType().toString()).startsWith(TURTLE);
        Node subject = NodeFactory.createURI(base);
        assertThat(graph.contains(subject, node(RDF_TYPE), node(project.typeIri())))
                .isTrue();
        assertThat(graph.contains(subject, node(NS + "owner"), node(baseUrl() + "/api/objects/Person/" + person.id())))
                .isTrue();
        assertThat(graph.contains(
                        subject,
                        node(NS + "owner"),
                        NodeFactory.createLiteralString(person.id().toString())))
                .isTrue();
    }

    @Test
    void turtleForPageHasCollectionMembers() throws Exception {
        BusinessObjectResponse person = createPerson();
        BusinessObjectResponse project = createProject(person.id());
        String uri = "/api/objects/Project?filter[owner][eq]=" + person.id();
        String base = baseUrl() + "/api/objects/Project";

        Graph graph = turtle(fetch(uri, TURTLE), base);

        Node collection = NodeFactory.createURI(base);
        assertThat(graph.contains(collection, node(RDF_TYPE), node(HYDRA + "Collection")))
                .isTrue();
        assertThat(graph.contains(
                        collection, node(HYDRA + "member"), node(baseUrl() + "/api/objects/Project/" + project.id())))
                .isTrue();
    }

    @Test
    void pageHasContextAndCollectionType() throws Exception {
        BusinessObjectResponse person = createPerson();
        createProject(person.id());

        JsonNode page = json(fetch("/api/objects/Project?filter[owner][eq]=" + person.id(), null));

        assertThat(page.get("@context").has("hydra")).isTrue();
        assertThat(page.get("@type").asText()).isEqualTo("hydra:Collection");
        assertThat(page.get("@id").asText()).isEqualTo("/api/objects/Project");
        assertThat(page.get("items").get(0).get("@context").asText()).isEqualTo("/api/types/Project/context");
    }

    @Test
    void typeDetailHasContext() throws Exception {
        JsonNode detail = json(fetch("/api/types/Project", null));

        assertThat(detail.get("@context").has("@vocab")).isTrue();
        assertThat(detail.get("@type").asText()).isEqualTo("api:Type");
        assertThat(detail.get("iri").asText()).isEqualTo(NS + "Project");
    }

    @Test
    void unsupportedAcceptIs406Problem() throws Exception {
        EntityExchangeResult<byte[]> result = restTestClient
                .get()
                .uri("/api/objects/Task")
                .header(HttpHeaders.ACCEPT, "application/xml")
                .exchange()
                .expectBody()
                .returnResult();

        assertThat(result.getStatus().value()).isEqualTo(406);
        assertThat(result.getResponseHeaders().getContentType().toString()).startsWith("application/problem+json");
        assertThat(json(result).get("type").asText()).isEqualTo("https://sequeless.dev/problems/not-acceptable");
    }

    @Test
    void errorBodiesAreNotDecorated() throws Exception {
        JsonNode body = json(fetch("/api/objects/Unknown", null));

        assertThat(keysOf(body)).containsExactly("message");
    }

    @Test
    void typesListIsNotDecorated() throws Exception {
        JsonNode types = json(fetch("/api/types", null));

        assertThat(types.isArray()).isTrue();
        for (JsonNode type : types) {
            assertThat(keysOf(type)).noneMatch(key -> key.startsWith("@"));
        }
    }

    @Test
    void ontologyExportIsStillTurtleText() {
        EntityExchangeResult<byte[]> result = fetch("/api/ontology", TURTLE);

        assertThat(result.getStatus().value()).isEqualTo(200);
        assertThat(result.getResponseHeaders().getContentType().toString()).startsWith(TURTLE);
        assertThat(turtle(result, baseUrl() + "/api/ontology").size()).isPositive();
    }

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    private BusinessObjectResponse createPerson() {
        return createObject("Person", Map.of("name", "Ann " + UUID.randomUUID()));
    }

    private BusinessObjectResponse createProject(UUID owner) {
        return createObject(
                "Project", Map.of("title", List.of("Alpha " + UUID.randomUUID()), "owner", owner.toString()));
    }

    private BusinessObjectResponse createObject(String type, Map<String, Object> properties) {
        return restTestClient
                .post()
                .uri("/api/objects/" + type)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", properties))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private EntityExchangeResult<byte[]> fetch(String uri, String accept) {
        if (accept == null) {
            return restTestClient.get().uri(uri).exchange().expectBody().returnResult();
        }
        return restTestClient
                .get()
                .uri(uri)
                .header(HttpHeaders.ACCEPT, accept)
                .exchange()
                .expectBody()
                .returnResult();
    }

    private JsonNode json(EntityExchangeResult<byte[]> result) throws Exception {
        return objectMapper.readTree(result.getResponseBodyContent());
    }

    private static Graph turtle(EntityExchangeResult<byte[]> result, String base) {
        return RDFParser.fromString(new String(result.getResponseBodyContent(), StandardCharsets.UTF_8), Lang.TURTLE)
                .base(base)
                .toGraph();
    }

    private static Node node(String iri) {
        return NodeFactory.createURI(iri);
    }

    private static List<String> keysOf(JsonNode node) {
        List<String> keys = new ArrayList<>();
        node.fieldNames().forEachRemaining(keys::add);
        return keys;
    }
}
