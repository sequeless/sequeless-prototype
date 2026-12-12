package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the real application on a random port, wired to its shipped {@code application.yaml}
 * defaults, and proves the Hydra discovery surface end to end: {@code GET /api/entrypoint} and
 * {@code GET /api/doc} serve JSON-LD that describes the reference ontology.
 *
 * <p>Bodies are fetched as {@link String} and parsed with a Jackson 2 {@link ObjectMapper}, so the
 * assertions walk the JSON-LD tree directly and never depend on the mapper's Java types.
 *
 * <p>Extends {@link PostgresTestcontainersSupport}: {@code sequeless.persistence.adapter=postgres}
 * is baked into {@code application.yaml}, so every context this module boots needs a reachable
 * Postgres. See that class's javadoc.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-hydra-discovery")
class DiscoveryEndToEndTest extends PostgresTestcontainersSupport {

    private static final String REF = "https://sequeless.dev/ns/ref#";
    private static final String DOC_PATH = "/api/doc";
    private static final String ENTRY_PATH = "/api/entrypoint";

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
    void apiDocumentationListsEveryReferenceClass() throws Exception {
        Set<String> ids = supportedClassIds(fetchJson(DOC_PATH));

        assertThat(ids).contains(REF + "Deliverable", REF + "Person", REF + "Project", REF + "Task", REF + "WorkItem");
    }

    @Test
    void supportedClassIdsIncludeEntryPointFireRequestAndTheRequestClassesOfAddableTypes() throws Exception {
        JsonNode entry = fetchJson(ENTRY_PATH);
        Set<String> ids = supportedClassIds(fetchJson(DOC_PATH));

        assertThat(ids).contains("api:EntryPoint", "api:FireRequest");
        List<String> addable = new ArrayList<>();
        for (String type : List.of("Deliverable", "Person", "Project", "Task", "WorkItem")) {
            if (entry.has("api:" + type + ".add")) {
                addable.add(type);
                assertThat(ids)
                        .contains(
                                "api:" + type + ".AddRequest",
                                "api:" + type + ".EditRequest",
                                "api:" + type + ".Properties");
            }
        }
        assertThat(addable).as("reference types with an add operation").isNotEmpty();
    }

    private static Set<String> supportedClassIds(JsonNode doc) {
        Set<String> ids = new HashSet<>();
        for (JsonNode cls : doc.get("hydra:supportedClass")) {
            ids.add(cls.get("@id").asText());
        }
        return ids;
    }

    @Test
    void workItemClassIsTitledWorkItem() throws Exception {
        JsonNode workItem = classById(fetchJson(DOC_PATH), REF + "WorkItem");

        assertThat(workItem.get("hydra:title").asText()).isEqualTo("Work Item");
    }

    @Test
    void taskClassExposesAssignedToAsLinkToPerson() throws Exception {
        JsonNode task = classById(fetchJson(DOC_PATH), REF + "Task");

        JsonNode property = supportedPropertyByIri(task, REF + "assignedTo").get("hydra:property");
        assertThat(property.get("@type").asText()).as("assignedTo @type").isEqualTo("hydra:Link");
        assertThat(property.get("rdfs:range").get("@id").asText())
                .as("assignedTo rdfs:range")
                .isEqualTo(REF + "Person");
    }

    @Test
    void apiDocumentationIsServedAsJsonLdForAnyAccept() {
        assertServedAsJsonLd(DOC_PATH);
    }

    @Test
    void entryPointIsServedAsJsonLdForAnyAccept() {
        assertServedAsJsonLd(ENTRY_PATH);
    }

    @Test
    void entryPointLinksToApiDocumentation() throws Exception {
        JsonNode apiDocumentation = fetchJson(ENTRY_PATH).get("hydra:apiDocumentation");

        assertThat(apiDocumentation.get("@id").asText()).isEqualTo(DOC_PATH);
    }

    @Test
    void apiDocumentationLinksToEntryPoint() throws Exception {
        JsonNode entrypoint = fetchJson(DOC_PATH).get("hydra:entrypoint");

        assertThat(entrypoint.get("@id").asText()).isEqualTo(ENTRY_PATH);
    }

    private void assertServedAsJsonLd(String path) {
        restTestClient
                .get()
                .uri(path)
                .accept(MediaType.ALL)
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .value(
                        HttpHeaders.CONTENT_TYPE,
                        contentType -> assertThat(contentType).startsWith("application/ld+json"));
    }

    private JsonNode fetchJson(String path) throws Exception {
        String body = restTestClient
                .get()
                .uri(path)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        assertThat(body).isNotNull();
        return objectMapper.readTree(body);
    }

    private static JsonNode classById(JsonNode doc, String iri) {
        for (JsonNode cls : doc.get("hydra:supportedClass")) {
            if (cls.get("@id").asText().equals(iri)) {
                return cls;
            }
        }
        throw new AssertionError("No supportedClass with @id '" + iri + "' found");
    }

    private static JsonNode supportedPropertyByIri(JsonNode cls, String iri) {
        for (JsonNode supported : cls.get("hydra:supportedProperty")) {
            if (supported.get("hydra:property").get("@id").asText().equals(iri)) {
                return supported;
            }
        }
        throw new AssertionError("No supportedProperty for '" + iri + "' found");
    }
}
