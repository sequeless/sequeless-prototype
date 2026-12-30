package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.sequeless.app.support.DiscoveryDocuments.DOC_PATH;
import static org.sequeless.app.support.DiscoveryDocuments.ENTRY_PATH;
import static org.sequeless.app.support.DiscoveryDocuments.assertRequestClassHasProperty;
import static org.sequeless.app.support.DiscoveryDocuments.documentedMethod;
import static org.sequeless.app.support.DiscoveryDocuments.expand;
import static org.sequeless.app.support.DiscoveryDocuments.operationOf;
import static org.sequeless.app.support.DiscoveryDocuments.templateOf;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.DiscoveryDocuments;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Proves the Hydra operations end to end for the transitions that have no outbound action: the entry point links and
 * the ApiDocumentation that describes them, against the real application wired to a real Postgres container.
 *
 * <p>Each test reads the documented method and template of an operation, then sends the request through that
 * operation. Only the bodies are written here, and they follow the request class the ApiDocumentation documents.
 *
 * <p>This class fires only transitions with no outbound action, and it never reaches an address outside its process.
 * A Project leaves Draft only through {@code activate}, which carries a webhook, so this class never activates a
 * Project. Its one fire step sends {@code hold} to a Draft Project, where {@code hold} is unavailable, and checks the
 * documented 409. The successful fire of a transition with an outbound action, against an in-process stub, is in
 * {@link HydraOperationsOutboundActionEndToEndTest}.
 *
 * <p>{@code properties} is a value no other {@code @SpringBootTest} in this module uses, so Spring's test context cache
 * does not reuse another class's context and its stopped Testcontainers {@code DataSource}. See {@code
 * ObjectsEndToEndTest}.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-hydra-operations")
class HydraOperationsEndToEndTest extends PostgresTestcontainersSupport {

    @LocalServerPort
    private int port;

    private RestTestClient restTestClient;

    @BeforeEach
    void setUp() {
        restTestClient = RestTestClient.bindToServer()
                .baseUrl("http://localhost:" + port)
                .build();
    }

    @Test
    void browseReadAddEditAndDeleteOfTaskRunThroughTheirDocumentedLinks() throws Exception {
        JsonNode entry = fetchJson(ENTRY_PATH);
        JsonNode doc = fetchJson(DOC_PATH);

        assertThat(documentedMethod(doc, "Task.add")).isEqualTo("POST");
        assertRequestClassHasProperty(doc, "api:Task.AddRequest", "properties");
        BusinessObjectResponse created = addTask(entry, "Hydra add");

        assertThat(documentedMethod(doc, "Task.read")).isEqualTo("GET");
        restTestClient
                .get()
                .uri(expand(
                        templateOf(entry, "Task.read"),
                        Map.of("id", created.id().toString())))
                .exchange()
                .expectStatus()
                .is2xxSuccessful();

        assertThat(documentedMethod(doc, "Task.browse")).isEqualTo("GET");
        JsonNode collection = fetchJson(expand(templateOf(entry, "Task.browse"), Map.of("page", "0", "size", "20")));
        // The collection's hydra:search is the template the entry point lists for Task.browse: one builder, one value.
        assertThat(collection.get("hydra:search")).isEqualTo(entry.get("api:Task.browse"));

        // One edit carries both value forms (D34): a list for title, a bare scalar for estimatedHours.
        assertThat(documentedMethod(doc, "Task.edit")).isEqualTo("PUT");
        assertRequestClassHasProperty(doc, "api:Task.EditRequest", "version");
        assertRequestClassHasProperty(doc, "api:Task.EditRequest", "properties");
        Map<String, Object> editBody = Map.of(
                "version", created.version(),
                "properties", Map.of("title", List.of("Hydra edit"), "estimatedHours", 5));
        restTestClient
                .put()
                .uri(expand(
                        templateOf(entry, "Task.edit"),
                        Map.of("id", created.id().toString())))
                .contentType(MediaType.APPLICATION_JSON)
                .body(editBody)
                .exchange()
                .expectStatus()
                .is2xxSuccessful();

        BusinessObjectResponse doomed = addTask(entry, "Hydra delete");
        assertThat(documentedMethod(doc, "Task.delete")).isEqualTo("DELETE");
        assertThat(templateOf(entry, "Task.delete")).endsWith("{?version}");
        assertThat(documentedStatusCodes(doc, "Task.delete")).containsExactlyInAnyOrder(204, 400, 404, 409, 428);
        restTestClient
                .delete()
                .uri(expand(
                        templateOf(entry, "Task.delete"),
                        Map.of("id", doomed.id().toString(), "version", String.valueOf(doomed.version()))))
                .exchange()
                .expectStatus()
                .is2xxSuccessful();
    }

    @Test
    void holdFiredThroughTheProjectFireLinkIsRefusedOnADraftProject() throws Exception {
        JsonNode entry = fetchJson(ENTRY_PATH);
        JsonNode doc = fetchJson(DOC_PATH);
        BusinessObjectResponse draft = createProject("Hydra fire");

        assertThat(documentedMethod(doc, "Project.fire.hold")).isEqualTo("POST");
        assertRequestClassHasProperty(doc, "api:FireRequest", "expectedVersion");
        assertThat(documentedStatusCodes(doc, "Project.fire.hold")).contains(409);
        restTestClient
                .post()
                .uri(expand(
                        templateOf(entry, "Project.fire.hold"),
                        Map.of("id", draft.id().toString())))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expectedVersion", draft.version()))
                .exchange()
                .expectStatus()
                .isEqualTo(HttpStatus.CONFLICT)
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.type")
                .value(type -> assertThat(type.toString()).endsWith("transition-not-available"));
    }

    private BusinessObjectResponse addTask(JsonNode entry, String title) {
        return restTestClient
                .post()
                .uri(expand(templateOf(entry, "Task.add"), Map.of()))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("title", List.of(title))))
                .exchange()
                .expectStatus()
                .is2xxSuccessful()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    /** Copied from {@code AutomationEndToEndTest.createProject}. */
    private BusinessObjectResponse createProject(String title) {
        return restTestClient
                .post()
                .uri("/api/objects/Project")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("title", List.of(title))))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    /** The status codes an operation documents in the ApiDocumentation, in document order. */
    private static List<Integer> documentedStatusCodes(JsonNode doc, String operation) {
        List<Integer> codes = new ArrayList<>();
        for (JsonNode status : operationOf(doc, operation).get("hydra:possibleStatus")) {
            codes.add(status.get("hydra:statusCode").asInt());
        }
        return codes;
    }

    private JsonNode fetchJson(String path) throws Exception {
        return DiscoveryDocuments.fetch(restTestClient, path);
    }
}
