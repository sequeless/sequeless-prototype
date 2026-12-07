package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Proves the related-object REST surface end to end against a real Postgres container. It covers {@code expand} on the
 * browse and read endpoints. It also covers the problem shapes of an unknown name and of a refused expansion, and the
 * neighbourhood of a person, a task and a project.
 *
 * <p>Extends {@link PostgresTestcontainersSupport} for the same reason every other {@code @SpringBootTest} in this
 * module does. The {@code spring.application.name} property keeps this class's context signature unique, so Spring's
 * context cache never reuses another class's already-stopped Testcontainers container.
 *
 * <p>Every test builds its own fixture data and asserts on its own ids, never on bare totals of a type.
 * The neighbourhood scan reads at most 200 projects, so the project assertion assumes fewer than 200 projects
 * exist in the shared tenant when this class runs.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-object-related")
class ObjectRelatedEndToEndTest extends PostgresTestcontainersSupport {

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

    // --- fixture helpers -------------------------------------------------------------------

    private BusinessObjectResponse createPerson(String name) {
        return createObject("Person", Map.of("name", name));
    }

    private BusinessObjectResponse createTask(Map<String, Object> properties, UUID assignedTo) {
        Map<String, Object> withAssignee = new HashMap<>(properties);
        if (assignedTo != null) {
            withAssignee.put("assignedTo", assignedTo.toString());
        }
        return createObject("Task", withAssignee);
    }

    private BusinessObjectResponse createProject(Map<String, Object> properties) {
        return createObject("Project", properties);
    }

    private BusinessObjectResponse createObject(String type, Map<String, Object> properties) {
        Map<String, Object> body = Map.of("properties", properties);
        return restTestClient
                .post()
                .uri("/api/objects/" + type)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private JsonNode fetchAsJson(String uri) {
        byte[] responseBody = restTestClient
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return parse(responseBody);
    }

    private JsonNode fetchProblemAsJson(String uri) {
        byte[] responseBody = restTestClient
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isBadRequest()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .returnResult()
                .getResponseBody();
        return parse(responseBody);
    }

    private JsonNode parse(byte[] body) {
        try {
            return objectMapper.readTree(body);
        } catch (Exception exception) {
            throw new RuntimeException(exception);
        }
    }

    /** The group of a neighbourhood side whose {@code relationship} is {@code name}. */
    private static JsonNode groupNamed(JsonNode groups, String name) {
        List<JsonNode> matches = new ArrayList<>();
        for (JsonNode group : groups) {
            if (group.get("relationship").asText().equals(name)) {
                matches.add(group);
            }
        }
        assertThat(matches).hasSize(1);
        return matches.get(0);
    }

    // --- expand on browse and read -----------------------------------------------------------

    @Test
    void readWithExpandCarriesRelated() {
        BusinessObjectResponse person = createPerson("Ada " + UUID.randomUUID());
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Write spec")), person.id());

        JsonNode body = fetchAsJson("/api/objects/Task/" + task.id() + "?expand=assignedTo");

        JsonNode related = body.get("related").get("assignedTo").get(0);
        assertThat(related.get("type").asText()).isEqualTo("Person");
        assertThat(related.get("id").asText()).isEqualTo(person.id().toString());
    }

    @Test
    void browseWithExpandCarriesRelatedPerRow() {
        BusinessObjectResponse person = createPerson("Grace " + UUID.randomUUID());
        BusinessObjectResponse first = createTask(Map.of("title", List.of("First")), person.id());
        BusinessObjectResponse second = createTask(Map.of("title", List.of("Second")), person.id());

        JsonNode page = fetchAsJson("/api/objects/Task?filter[assignedTo][eq]=" + person.id() + "&expand=assignedTo");

        assertThat(page.get("totalItems").asLong()).isEqualTo(2);
        for (JsonNode item : page.get("items")) {
            assertThat(item.get("related").get("assignedTo").get(0).get("id").asText())
                    .isEqualTo(person.id().toString());
        }
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(item -> ids.add(item.get("id").asText()));
        assertThat(ids)
                .containsExactlyInAnyOrder(first.id().toString(), second.id().toString());
    }

    @Test
    void withoutExpandThereIsNoRelatedKey() {
        BusinessObjectResponse person = createPerson("Linus " + UUID.randomUUID());
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Plain")), person.id());

        JsonNode read = fetchAsJson("/api/objects/Task/" + task.id());
        JsonNode browse = fetchAsJson("/api/objects/Task?filter[assignedTo][eq]=" + person.id());

        assertThat(read.has("related")).isFalse();
        assertThat(browse.get("items")).isNotEmpty();
        assertThat(browse.get("items"))
                .allSatisfy(item -> assertThat(item.has("related")).isFalse());
    }

    @Test
    void relatedItemsHaveReferencesAndNoRelated() {
        String ownerName = "Owner " + UUID.randomUUID();
        BusinessObjectResponse owner = createPerson(ownerName);
        BusinessObjectResponse project = createProject(
                Map.of("title", List.of("Alpha"), "owner", owner.id().toString()));
        // The project's derived total is a sum over its tasks, which the store reads only when a task has an estimate.
        BusinessObjectResponse task = createTask(
                Map.of(
                        "title",
                        List.of("Under alpha"),
                        "estimatedHours",
                        2.5,
                        "belongsToProject",
                        project.id().toString()),
                null);

        JsonNode body = fetchAsJson("/api/objects/Task/" + task.id() + "?expand=belongsToProject");

        JsonNode relatedProject = body.get("related").get("belongsToProject").get(0);
        assertThat(relatedProject.get("references").get("owner").get("label").asText())
                .isEqualTo(ownerName);
        assertThat(relatedProject.has("related")).isFalse();
    }

    @Test
    void expandUnknownIs400() {
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Unknown name")), null);

        JsonNode problem = fetchProblemAsJson("/api/objects/Task/" + task.id() + "?expand=nope");

        assertThat(problem.get("violations").get(0).get("message").asText()).isEqualTo("Unknown relationship 'nope'");
    }

    @Test
    void expandFourNamesIs400() {
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Four names")), null);

        JsonNode problem = fetchProblemAsJson("/api/objects/Task/" + task.id() + "?expand=a,b,c,d");

        assertThat(problem.toString()).contains("expand accepts at most 3 relationships");
    }

    // --- neighbourhood -----------------------------------------------------------------------

    @Test
    void neighbourhoodOfPersonCountsAssignedTasks() {
        BusinessObjectResponse person = createPerson("Ada " + UUID.randomUUID());
        createTask(Map.of("title", List.of("One")), person.id());
        createTask(Map.of("title", List.of("Two")), person.id());

        JsonNode body = fetchAsJson("/api/objects/Person/" + person.id() + "/neighbourhood");

        JsonNode assigned = groupNamed(body.get("incoming"), "assignedTo");
        assertThat(assigned.get("sourceType").asText()).isEqualTo("Task");
        assertThat(assigned.get("total").asLong()).isEqualTo(2);
        assertThat(assigned.get("complete").asBoolean()).isTrue();
    }

    @Test
    void neighbourhoodOfTaskListsAssignedToOutgoing() {
        String name = "Ada " + UUID.randomUUID();
        BusinessObjectResponse person = createPerson(name);
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Outgoing")), person.id());

        JsonNode body = fetchAsJson("/api/objects/Task/" + task.id() + "/neighbourhood");

        assertThat(body.get("object").get("id").asText()).isEqualTo(task.id().toString());
        JsonNode assigned = groupNamed(body.get("outgoing"), "assignedTo");
        assertThat(assigned.get("targetType").asText()).isEqualTo("Person");
        assertThat(assigned.get("total").asLong()).isEqualTo(1);
        assertThat(assigned.get("items").get(0).get("id").asText())
                .isEqualTo(person.id().toString());
        assertThat(assigned.get("items").get(0).get("label").asText()).isEqualTo(name);
        JsonNode project = groupNamed(body.get("outgoing"), "belongsToProject");
        assertThat(project.get("total").asLong()).isZero();
        assertThat(project.get("items").isEmpty()).isTrue();
    }

    @Test
    void neighbourhoodOfTaskScansHasTaskIncoming() {
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Scanned")), null);
        BusinessObjectResponse project = createProject(Map.of(
                "title", List.of("Holds the task"), "hasTask", List.of(task.id().toString())));
        // The scan reads every project's derived total, which the store reads only when a task has an estimate.
        createTask(
                Map.of(
                        "title",
                        List.of("Estimate"),
                        "estimatedHours",
                        2.5,
                        "belongsToProject",
                        project.id().toString()),
                null);

        JsonNode body = fetchAsJson("/api/objects/Task/" + task.id() + "/neighbourhood");

        JsonNode hasTask = groupNamed(body.get("incoming"), "hasTask");
        assertThat(hasTask.get("sourceType").asText()).isEqualTo("Project");
        List<String> ids = new ArrayList<>();
        hasTask.get("items").forEach(item -> ids.add(item.get("id").asText()));
        assertThat(ids).contains(project.id().toString());
    }

    @Test
    void neighbourhoodDepthTwoIs400() {
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Depth")), null);

        JsonNode problem = fetchProblemAsJson("/api/objects/Task/" + task.id() + "/neighbourhood?depth=2");

        assertThat(problem.get("violations").get(0).get("property").asText()).isEqualTo("depth");
    }

    @Test
    void neighbourhoodLimitIsCapped() {
        BusinessObjectResponse person = createPerson("Many " + UUID.randomUUID());
        for (int i = 0; i < 51; i++) {
            createTask(Map.of("title", List.of("Task " + i)), person.id());
        }

        JsonNode body = fetchAsJson("/api/objects/Person/" + person.id() + "/neighbourhood?limit=500");

        JsonNode assigned = groupNamed(body.get("incoming"), "assignedTo");
        assertThat(assigned.get("total").asLong()).isEqualTo(51);
        assertThat(assigned.get("items").size()).isEqualTo(50);
    }

    @Test
    void neighbourhoodUnknownObjectIs404() {
        restTestClient
                .get()
                .uri("/api/objects/Task/" + UUID.randomUUID() + "/neighbourhood")
                .exchange()
                .expectStatus()
                .isNotFound();
    }
}
