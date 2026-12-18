package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Proves the Hydra operations end to end: the entry point links and the ApiDocumentation that
 * describes them, against the real application wired to a real Postgres container.
 *
 * <p>Each test reads the documented method and template of an operation, then sends the request
 * through that operation. Only the bodies are written here, and they follow the request class the
 * ApiDocumentation documents. The Project fire step copies the setup of {@code
 * AutomationEndToEndTest}, so the activation runs without an outbound call in this context.
 *
 * <p>{@code properties} is a value no other {@code @SpringBootTest} in this module uses, so Spring's
 * test context cache does not reuse another class's context and its stopped Testcontainers
 * {@code DataSource}. See {@code ObjectsEndToEndTest}.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-hydra-operations")
class HydraOperationsEndToEndTest extends PostgresTestcontainersSupport {

    private static final String ENTRY_PATH = "/api/entrypoint";
    private static final String DOC_PATH = "/api/doc";
    private static final String ENTRY_POINT = "api:EntryPoint";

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
        restTestClient
                .delete()
                .uri(expand(
                        templateOf(entry, "Task.delete"),
                        Map.of("id", doomed.id().toString())))
                .exchange()
                .expectStatus()
                .is2xxSuccessful();
    }

    @Test
    void holdFiresThroughTheProjectFireLinkOnAnActivatedProject() throws Exception {
        JsonNode entry = fetchJson(ENTRY_PATH);
        JsonNode doc = fetchJson(DOC_PATH);
        String title = "Hydra fire";
        BusinessObjectResponse project = createProject(title);
        BusinessObjectResponse owner = createPerson("Ada Lovelace");
        BusinessObjectResponse activated = setOwnerAndActivate(project, title, owner);

        assertThat(documentedMethod(doc, "Project.fire.hold")).isEqualTo("POST");
        assertRequestClassHasProperty(doc, "api:FireRequest", "expectedVersion");
        restTestClient
                .post()
                .uri(expand(
                        templateOf(entry, "Project.fire.hold"),
                        Map.of("id", activated.id().toString())))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expectedVersion", activated.version()))
                .exchange()
                .expectStatus()
                .is2xxSuccessful();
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

    /** Copied from {@code AutomationEndToEndTest.createPerson}. */
    private BusinessObjectResponse createPerson(String name) {
        return restTestClient
                .post()
                .uri("/api/objects/Person")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("name", name)))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    /** Copied from {@code AutomationEndToEndTest.setOwnerAndActivate}. */
    private BusinessObjectResponse setOwnerAndActivate(
            BusinessObjectResponse project, String title, BusinessObjectResponse owner) {
        restTestClient
                .put()
                .uri("/api/objects/Project/" + project.id())
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "version",
                        1,
                        "properties",
                        Map.of(
                                "title", List.of(title),
                                "owner", owner.id().toString())))
                .exchange()
                .expectStatus()
                .isOk();

        return fireActivate(project.id().toString(), 2);
    }

    /** Copied from {@code AutomationEndToEndTest.fireTransition}, for the activate transition. */
    private BusinessObjectResponse fireActivate(String objectId, long expectedVersion) {
        return restTestClient
                .post()
                .uri("/api/objects/Project/" + objectId + "/transitions/activate")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expectedVersion", expectedVersion))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private static String templateOf(JsonNode entry, String operation) {
        return entry.get("api:" + operation).get("hydra:template").asText();
    }

    private static String documentedMethod(JsonNode doc, String operation) {
        return operationOf(doc, operation).get("hydra:method").asText();
    }

    private static JsonNode operationOf(JsonNode doc, String operation) {
        for (JsonNode supported : classById(doc, ENTRY_POINT).get("hydra:supportedProperty")) {
            JsonNode property = supported.get("hydra:property");
            if (("api:" + operation).equals(property.get("@id").asText())) {
                JsonNode documented = property.get("hydra:supportedOperation").get(0);
                assertThat(documented.get("api:name").asText()).isEqualTo(operation);
                return documented;
            }
        }
        throw new AssertionError("No operation documented for api:" + operation);
    }

    private static void assertRequestClassHasProperty(JsonNode doc, String classId, String apiName) {
        Set<String> names = new HashSet<>();
        for (JsonNode supported : classById(doc, classId).get("hydra:supportedProperty")) {
            names.add(supported.get("api:name").asText());
        }
        assertThat(names).as("api:name values of %s", classId).contains(apiName);
    }

    private static JsonNode classById(JsonNode doc, String id) {
        for (JsonNode cls : doc.get("hydra:supportedClass")) {
            if (id.equals(cls.get("@id").asText())) {
                return cls;
            }
        }
        throw new AssertionError("No supportedClass with @id " + id);
    }

    /**
     * Expands the template forms the operations use: simple {@code {name}} and form-style
     * {@code {?a,b}}. A variable with no value is left out of a query group. Fails if a placeholder
     * remains.
     */
    private static String expand(String template, Map<String, String> variables) {
        Matcher query = Pattern.compile("\\{\\?([A-Za-z0-9_,]+)\\}").matcher(template);
        StringBuilder expanded = new StringBuilder();
        while (query.find()) {
            List<String> pairs = new ArrayList<>();
            for (String name : query.group(1).split(",")) {
                if (variables.containsKey(name)) {
                    pairs.add(name + "=" + encode(variables.get(name)));
                }
            }
            String replacement = pairs.isEmpty() ? "" : "?" + String.join("&", pairs);
            query.appendReplacement(expanded, Matcher.quoteReplacement(replacement));
        }
        query.appendTail(expanded);
        String result = expanded.toString();
        for (Map.Entry<String, String> variable : variables.entrySet()) {
            result = result.replace("{" + variable.getKey() + "}", encode(variable.getValue()));
        }
        assertThat(result).as("expanded %s", template).doesNotContain("{");
        return result;
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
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
}
