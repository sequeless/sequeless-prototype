package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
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
 * Boots the real application on a random port against a real Postgres container.
 * It proves the value suggestion and range endpoints end to end.
 * It covers exact facet counts, approximate scans, IRI addressing, the invalid-query refusals, the unknown-type 404 and
 * the range bounds.
 *
 * <p>The property {@code spring.application.name} gives this class its own cached application context, so it does not
 * reuse the context of another {@code @SpringBootTest} class, as {@code QueryEndToEndTest} explains.
 *
 * <p>Every test builds its own fixture with random values.
 * It asserts on those values or on bounds, because every test in this module shares one Postgres container and tenant.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-suggest")
class ObjectSuggestionsEndToEndTest extends PostgresTestcontainersSupport {

    private static final String REF_NS = "https://sequeless.org/ns/ref#";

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

    private void createTask(Map<String, Object> properties) {
        Map<String, Object> withTitle = new HashMap<>(properties);
        withTitle.putIfAbsent("title", List.of("Suggestion fixture " + UUID.randomUUID()));
        createObject("Task", withTitle);
    }

    private void createPerson(String name) {
        createObject("Person", Map.of("name", name));
    }

    /**
     * Gets {@code uriTemplate} with {@code variables} expanded. The client encodes each variable, so an IRI passed as a
     * variable reaches the server encoded once.
     */
    private JsonNode getJson(String uriTemplate, int expectedStatus, Object... variables) {
        byte[] body = restTestClient
                .get()
                .uri(uriTemplate, variables)
                .exchange()
                .expectStatus()
                .isEqualTo(expectedStatus)
                .expectBody()
                .returnResult()
                .getResponseBody();
        try {
            return objectMapper.readTree(body);
        } catch (Exception exception) {
            throw new RuntimeException(exception);
        }
    }

    private static String randomToken() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    // --- acceptance criteria -----------------------------------------------------------------

    @Test
    void statusSuggestionsCarryExactCounts() {
        String token = "SUGG-" + randomToken();
        createTask(Map.of("status", token));
        createTask(Map.of("status", token));

        JsonNode result = getJson("/api/objects/Task/properties/status/suggestions?q={q}", 200, token);

        assertThat(result.get("property").asText()).isEqualTo("status");
        assertThat(result.get("approximate").asBoolean()).isFalse();
        JsonNode items = result.get("items");
        assertThat(items).hasSize(1);
        assertThat(items.get(0).get("value").asText()).isEqualTo(token);
        assertThat(items.get(0).get("count").asLong()).isEqualTo(2L);
    }

    /**
     * {@code Person.name} is a scalar string, so it is scanned. {@code Person.email} is multi-valued in the reference
     * ontology, so it is refused; see {@link #emailIsRefusedAs400()}.
     */
    @Test
    void nameSuggestionsOnPersonAreApproximate() {
        String name = "Ada" + randomToken();
        createPerson(name);

        JsonNode result = getJson("/api/objects/Person/properties/name/suggestions?q={q}", 200, name);

        assertThat(result.get("property").asText()).isEqualTo("name");
        assertThat(result.get("approximate").asBoolean()).isTrue();
        assertThat(result.get("items")).isNotEmpty();
        assertThat(result.get("items").get(0).get("value").asText()).isEqualTo(name);
    }

    @Test
    void emailIsRefusedAs400() {
        JsonNode problem = getJson("/api/objects/Person/properties/email/suggestions", 400);

        assertCoreInvalidQuery(problem, REF_NS + "email");
    }

    @Test
    void suggestionsByIriWork() {
        String token = "IRI-" + randomToken();
        createTask(Map.of("status", token));

        JsonNode result =
                getJson("/api/objects/Task/properties/{property}/suggestions?q={q}", 200, REF_NS + "status", token);

        assertThat(result.get("property").asText()).isEqualTo("status");
        assertThat(result.get("items").get(0).get("value").asText()).isEqualTo(token);
    }

    @Test
    void titleIsRefusedAs400() {
        JsonNode problem = getJson("/api/objects/Task/properties/title/suggestions", 400);

        assertCoreInvalidQuery(problem, REF_NS + "title");
    }

    @Test
    void assignedToIsRefusedAs400() {
        JsonNode problem = getJson("/api/objects/Task/properties/assignedTo/suggestions", 400);

        assertCoreInvalidQuery(problem, REF_NS + "assignedTo");
    }

    @Test
    void unknownTypeIs404() {
        getJson("/api/objects/NoSuchType/properties/status/suggestions", 404);
    }

    @Test
    void rangeOfEstimatedHours() {
        // The shape bounds estimatedHours to 0 through 1000, so both fixture values sit inside it.
        createTask(Map.of("estimatedHours", new BigDecimal("0.25")));
        createTask(Map.of("estimatedHours", new BigDecimal("999.5")));

        JsonNode result = getJson("/api/objects/Task/properties/estimatedHours/range", 200);

        assertThat(result.get("property").asText()).isEqualTo("estimatedHours");
        // Other tests share the tenant, so the bounds are checked against this test's own values.
        assertThat(new BigDecimal(result.get("min").asText())).isLessThanOrEqualTo(new BigDecimal("0.25"));
        assertThat(new BigDecimal(result.get("max").asText())).isGreaterThanOrEqualTo(new BigDecimal("999.5"));
    }

    @Test
    void rangeOfDueDate() {
        createTask(Map.of("dueDate", "2001-02-03"));
        createTask(Map.of("dueDate", "2099-11-22"));

        JsonNode result = getJson("/api/objects/Task/properties/dueDate/range", 200);

        assertThat(LocalDate.parse(result.get("min").asText())).isBeforeOrEqualTo(LocalDate.of(2001, 2, 3));
        assertThat(LocalDate.parse(result.get("max").asText())).isAfterOrEqualTo(LocalDate.of(2099, 11, 22));
    }

    @Test
    void rangeOfTextIs400() {
        JsonNode problem = getJson("/api/objects/Task/properties/status/range", 400);

        assertCoreInvalidQuery(problem, REF_NS + "status");
    }

    @Test
    void rangeCarriesApproximateFalse() {
        JsonNode result = getJson("/api/objects/Task/properties/priority/range", 200);

        assertThat(result.get("approximate").asBoolean()).isFalse();
    }

    @Test
    void scanItemsHaveNoCountMember() {
        String name = "Bea" + randomToken();
        createPerson(name);

        JsonNode result = getJson("/api/objects/Person/properties/name/suggestions?q={q}", 200, name);

        assertThat(result.get("items")).isNotEmpty();
        for (JsonNode item : result.get("items")) {
            assertThat(item.has("count")).isFalse();
        }
    }

    /**
     * The problem is the invalid-query type, and it has a violation whose {@code propertyIri} is {@code propertyIri}.
     */
    private static void assertCoreInvalidQuery(JsonNode problem, String propertyIri) {
        assertThat(problem.get("type").asText()).isEqualTo("https://sequeless.org/problems/invalid-query");
        assertThat(problem.get("violations").size()).as("exactly one violation").isEqualTo(1);
        boolean found = false;
        for (JsonNode violation : problem.get("violations")) {
            found |= propertyIri.equals(violation.path("propertyIri").asText());
        }
        assertThat(found).as("a violation for %s", propertyIri).isTrue();
    }
}
