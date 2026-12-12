package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
 * Proves the {@code state} field of a browse end to end against a real Postgres container and the shipped reference
 * ontology, whose {@code Project} has the lifecycle Draft, Active, OnHold and Closed: a filter by state short name in
 * the parameter and in the filter text, a state sort, the state facet with its labels, the row's state as a short name,
 * the completion of state names, and the refusal of {@code state} on {@code Task}, which has no state machine.
 *
 * <p>Every project this class creates starts in {@code Draft}; no test activates one, because activation needs an owner
 * and fires a webhook. Tests assert on id membership, never on totals, because the Postgres container is shared by
 * every test class in the module.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-state-query")
class StateQueryEndToEndTest extends PostgresTestcontainersSupport {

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
    void filterStateEqDraftReturnsNewProjects() {
        UUID draft = createDraftProject("eq draft").id();

        JsonNode result = fetchAsJson("/api/objects/Project?filter[state][eq]=Draft&size=200");

        assertThat(idsOf(result)).contains(draft.toString());
    }

    @Test
    void filterStateNeExcludesDraft() {
        UUID draft = createDraftProject("ne draft").id();

        JsonNode result = fetchAsJson("/api/objects/Project?filter[state][ne]=Draft&size=200");

        assertThat(idsOf(result)).doesNotContain(draft.toString());
    }

    @Test
    void filterStateInTwoNames() {
        UUID draft = createDraftProject("in draft").id();

        JsonNode result = fetchAsJson("/api/objects/Project?filter[state][in]=Draft,Closed&size=200");

        assertThat(idsOf(result)).contains(draft.toString());
    }

    @Test
    void unknownStateIs400() {
        JsonNode problem = fetchProblemAsJson("/api/objects/Project?filter[state][eq]=Archived");

        assertThat(problem.get("type").asText()).isEqualTo("https://sequeless.org/problems/invalid-query");
        assertThat(hasViolation(problem, "state", "Unknown state 'Archived'")).isTrue();
    }

    @Test
    void unknownStateInFilterTextIsInvalidFilter() {
        JsonNode problem = fetchProblemAsJson("/api/objects/Project?filter={filter}", "state is 'Archived'");

        assertThat(problem.get("type").asText()).isEqualTo("https://sequeless.org/problems/invalid-filter");
        assertThat(problem.get("errors").toString()).contains("Unknown state 'Archived'");
    }

    @Test
    void sortByStateIsAccepted() {
        restTestClient
                .get()
                .uri("/api/objects/Project?sort=state&size=5")
                .exchange()
                .expectStatus()
                .isOk();
    }

    @Test
    void facetStateHasDraftBucketWithLabel() {
        createDraftProject("facet draft");

        JsonNode result = fetchAsJson("/api/objects/Project?facets=state&size=20");

        JsonNode draftBucket = bucket(result, "state", "Draft");
        assertThat(draftBucket).isNotNull();
        assertThat(draftBucket.get("label").asText()).isEqualTo("Draft");
        assertThat(draftBucket.get("count").asLong()).isPositive();
    }

    @Test
    void rowStateStaysTheShortName() {
        UUID draft = createDraftProject("row draft").id();

        JsonNode result = fetchAsJson("/api/objects/Project?filter[state][eq]=Draft&size=200");

        assertThat(itemOf(result, draft.toString()).get("state").asText()).isEqualTo("Draft");
    }

    @Test
    void taskStillRejectsStateFilter() {
        JsonNode problem = fetchProblemAsJson("/api/objects/Task?filter[state][eq]=Draft");

        assertThat(hasViolation(problem, "state", "Unknown property 'state'")).isTrue();
    }

    @Test
    void dslStateIsDraft() {
        UUID draft = createDraftProject("dsl draft").id();
        JsonNode result = fetchAsJson("/api/objects/Project?filter={filter}&size=200", "state is 'Draft'");

        assertThat(idsOf(result)).contains(draft.toString());
    }

    @Test
    void completionOffersStateNames() {
        String expression = "state is ";
        JsonNode completion = fetchAsJson(
                "/api/objects/Project/filter-completion?expression={expression}&cursor={cursor}",
                expression,
                expression.length());

        List<String> values = new ArrayList<>();
        for (JsonNode suggestion : completion.get("suggestions")) {
            if ("value".equals(suggestion.get("kind").asText())) {
                values.add(suggestion.get("text").asText());
            }
        }
        assertThat(values).contains("Draft", "Active", "OnHold", "Closed");
    }

    private BusinessObjectResponse createDraftProject(String tag) {
        Map<String, Object> body = Map.of("properties", Map.of("title", List.of(tag + " " + UUID.randomUUID())));
        return restTestClient
                .post()
                .uri("/api/objects/Project")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private JsonNode fetchAsJson(String uri, Object... variables) {
        byte[] responseBody = restTestClient
                .get()
                .uri(uri, variables)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return parse(responseBody);
    }

    private JsonNode fetchProblemAsJson(String uri, Object... variables) {
        byte[] responseBody = restTestClient
                .get()
                .uri(uri, variables)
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

    private static JsonNode itemOf(JsonNode result, String id) {
        for (JsonNode item : result.get("items")) {
            if (id.equals(item.get("id").asText())) {
                return item;
            }
        }
        throw new AssertionError("no item " + id + " in the result");
    }

    private static JsonNode bucket(JsonNode result, String facet, String value) {
        for (JsonNode bucket : result.get("facets").get(facet)) {
            if (value.equals(bucket.get("value").asText())) {
                return bucket;
            }
        }
        return null;
    }

    private static boolean hasViolation(JsonNode problem, String property, String message) {
        for (JsonNode violation : problem.get("violations")) {
            if (property.equals(violation.get("property").asText())
                    && message.equals(violation.get("message").asText())) {
                return true;
            }
        }
        return false;
    }
}
