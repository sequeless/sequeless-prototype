package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.springframework.web.util.UriBuilder;

/**
 * Proves the filter language end to end: {@code GET /api/objects/{type}?filter=...} with OR, {@code any}, one-hop paths
 * and the flat bracket form; the 400 {@code invalid-filter} problem; and the filter-completion endpoint. Every test uses
 * random values for the fields it filters on, so its result is exact even though the shared database holds other tests'
 * objects. Query values go through the URI builder, which encodes them once.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "sequeless.test.context=filter-e2e")
class FilterEndToEndTest extends PostgresTestcontainersSupport {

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
    void orReturnsBothSides() {
        String first = token("OR-a");
        String second = token("OR-b");
        String a = createTask(first, 1, null);
        String b = createTask(second, 1, null);

        JsonNode result = browse("status is '" + first + "' or status is '" + second + "'");

        assertThat(idsOf(result)).containsExactlyInAnyOrder(a, b);
    }

    @Test
    void filterTextCombinesWithAFlatFilterByAnd() {
        String status = token("AND");
        String matching = createTask(status, 3, null);
        createTask(status, 4, null);

        JsonNode result = fetch(builder -> builder.path("/api/objects/Task")
                .queryParam("size", 200)
                .queryParam("filter", "status is '" + status + "'")
                .queryParam("filter[priority][eq]", "3")
                .build());

        assertThat(idsOf(result)).containsExactly(matching);
    }

    @Test
    void anyContainsMatchesAString() {
        String status = token("ANY");
        String id = createTask(status, 1, null);

        JsonNode result = browse("any contains '" + status + "'");

        assertThat(idsOf(result)).contains(id);
    }

    @Test
    void pathFilterOnAssignedToName() {
        String name = token("Ada");
        String person = createObject("Person", Map.of("name", name));
        String assigned = createTask(token("PATH-a"), 1, UUID.fromString(person));
        createTask(token("PATH-b"), 1, null);

        JsonNode result = browse("assignedTo.name is '" + name + "'");

        assertThat(idsOf(result)).containsExactly(assigned);
    }

    @Test
    void flatBracketPathFilterAgrees() {
        String name = token("Grace");
        String person = createObject("Person", Map.of("name", name));
        String assigned = createTask(token("FLAT-a"), 1, UUID.fromString(person));

        JsonNode viaText = browse("assignedTo.name is '" + name + "'");
        JsonNode viaBracket = fetch(builder -> builder.path("/api/objects/Task")
                .queryParam("size", 200)
                .queryParam("filter[assignedTo.name][eq]", name)
                .build());

        assertThat(idsOf(viaBracket)).isEqualTo(idsOf(viaText)).contains(assigned);
    }

    @Test
    void pathFilterWithNoMatchingTargetMatchesNothing() {
        // No Person carries this name, so the target browse is empty and the path must match no task.
        String name = token("Nobody");
        createTask(token("NOTARGET"), 1, null);

        JsonNode result = browse("assignedTo.name is '" + name + "'");

        assertThat(result.get("items")).isEmpty();
    }

    @Test
    void existsAndDoesNotExistOnARelationship() {
        String status = token("EXISTS");
        String unassigned = createTask(status, 1, null);
        String person = createObject("Person", Map.of("name", token("Holder")));
        String assigned = createTask(status, 1, UUID.fromString(person));

        JsonNode noAssignee = browse("status is '" + status + "' and assignedTo does not exist");
        JsonNode withAssignee = browse("status is '" + status + "' and assignedTo exists");

        assertThat(idsOf(noAssignee)).containsExactly(unassigned);
        assertThat(idsOf(withAssignee)).containsExactly(assigned);
    }

    @Test
    void unknownFieldIs400InvalidFilter() {
        JsonNode problem = problem("foo is 1");

        assertThat(problem.get("type").asText()).isEqualTo("https://sequeless.org/problems/invalid-filter");
        assertThat(problem.get("errors").get(0).get("offset").asInt()).isZero();
        assertThat(problem.get("errors").get(0).get("message").asText()).isEqualTo("Unknown field path: 'foo'");
    }

    @Test
    void isLikeIs400() {
        JsonNode problem = problem("status is like 'x'");

        assertThat(problem.get("type").asText()).isEqualTo("https://sequeless.org/problems/invalid-filter");
        assertThat(problem.get("errors").get(0).get("offset").isNull()).isTrue();
    }

    @Test
    void completionOffersStatusFieldAndValuesHookIsEmpty() {
        JsonNode completion = completion("st", 2);

        assertThat(completion.get("suggestions").toString()).contains("\"text\":\"status\"");
        assertThat(completion.get("replaceFrom").asInt()).isZero();
        assertThat(completion.get("replaceTo").asInt()).isEqualTo(2);

        // The value hook answers from the data since A-SUGGEST; a prefix that matches no value still gets no
        // candidates.
        String unmatched = "status is '" + token("nothing-matches");
        assertThat(completion(unmatched, unmatched.length()).get("suggestions")).isEmpty();
    }

    @Test
    void completionReturnsReplaceRangeAndComplete() {
        JsonNode completion = completion("status is 'OPEN'", 16);

        assertThat(completion.get("complete").asBoolean()).isTrue();
        assertThat(completion.get("error").isNull()).isTrue();
        assertThat(completion.get("replaceFrom").asInt()).isEqualTo(16);
        assertThat(completion.get("replaceTo").asInt()).isEqualTo(16);
    }

    @Test
    void typeWithoutMatchesGivesEmptyPage() {
        JsonNode result = browse("status is '" + token("nothing-matches") + "'");

        assertThat(result.get("items")).isEmpty();
    }

    // --- helpers ---------------------------------------------------------------------------------

    private static String token(String prefix) {
        return prefix + "-" + UUID.randomUUID();
    }

    /** Creates a task and returns its id. The title is required and is sent as a list, as the other tests send it. */
    private String createTask(String status, int priority, UUID assignedTo) {
        Map<String, Object> properties = new HashMap<>();
        properties.put("title", List.of("Task " + status));
        properties.put("status", status);
        properties.put("priority", priority);
        if (assignedTo != null) {
            properties.put("assignedTo", assignedTo.toString());
        }
        return createObject("Task", properties);
    }

    private String createObject(String type, Map<String, Object> properties) {
        BusinessObjectResponse created = restTestClient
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
        return created.id().toString();
    }

    private JsonNode browse(String expression) {
        return fetch(builder -> builder.path("/api/objects/Task")
                .queryParam("size", 200)
                .queryParam("filter", expression)
                .build());
    }

    private JsonNode completion(String expression, int cursor) {
        return fetch(builder -> builder.path("/api/objects/Task/filter-completion")
                .queryParam("expression", expression)
                .queryParam("cursor", cursor)
                .build());
    }

    private JsonNode fetch(Function<UriBuilder, URI> uri) {
        byte[] body = restTestClient
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return read(body);
    }

    private JsonNode problem(String expression) {
        byte[] body = restTestClient
                .get()
                .uri(builder -> builder.path("/api/objects/Task")
                        .queryParam("filter", expression)
                        .build())
                .exchange()
                .expectStatus()
                .isBadRequest()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return read(body);
    }

    private JsonNode read(byte[] body) {
        try {
            return objectMapper.readTree(body);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static Set<String> idsOf(JsonNode result) {
        Set<String> ids = new HashSet<>();
        for (JsonNode item : result.get("items")) {
            ids.add(item.get("id").asText());
        }
        return ids;
    }
}
