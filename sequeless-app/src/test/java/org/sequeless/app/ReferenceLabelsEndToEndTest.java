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
 * Proves the A-LABELS wire contract end to end against a real Postgres container: a relationship value carries
 * {@code {id, type, label}} under {@code references} while {@code properties} keeps the bare id, a write still takes
 * bare ids, and a relationship facet bucket keeps the target id beside its label.
 *
 * <p>Copies the class header and fixture helpers of {@link QueryEndToEndTest}. The {@code properties} value differs
 * from that class so that Spring does not reuse its context, whose data source points at a Postgres container that
 * {@code @Testcontainers} has already stopped.
 *
 * <p>Every test uses random names so the shared container and tenant do not interfere; assertions are on deltas or on
 * id membership, never on absolute totals.
 */
@SpringBootTest(
        webEnvironment = RANDOM_PORT,
        properties = {"sequeless.ontology.reasoner=owl", "sequeless.persistence.adapter=postgres"})
class ReferenceLabelsEndToEndTest extends PostgresTestcontainersSupport {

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

    private BusinessObjectResponse createTask(Map<String, Object> listProperties) {
        return createTask(listProperties, null);
    }

    private BusinessObjectResponse createTask(Map<String, Object> listProperties, UUID assignedTo) {
        Map<String, Object> properties = new HashMap<>(listProperties);
        if (assignedTo != null) {
            properties.put("assignedTo", assignedTo.toString());
        }
        return createObject("Task", properties);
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

    /** Posts a Task with the given properties and returns the response body as JSON, so the wire shape is checked. */
    private JsonNode postTaskAsJson(Map<String, Object> properties) {
        byte[] responseBody = restTestClient
                .post()
                .uri("/api/objects/Task")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", properties))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return parse(responseBody);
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

    private JsonNode parse(byte[] json) {
        try {
            return objectMapper.readTree(json);
        } catch (Exception exception) {
            throw new RuntimeException(exception);
        }
    }

    private static List<String> keysOf(JsonNode node) {
        List<String> keys = new ArrayList<>();
        node.fieldNames().forEachRemaining(keys::add);
        return keys;
    }

    /** The facet buckets of {@code facetName} whose {@code value} is {@code value}, as JSON objects. */
    private static List<JsonNode> bucketsNamed(JsonNode result, String facetName, String value) {
        List<JsonNode> buckets = new ArrayList<>();
        for (JsonNode bucket : result.at("/facets/" + facetName)) {
            if (bucket.get("value").asText().equals(value)) {
                buckets.add(bucket);
            }
        }
        return buckets;
    }

    // --- acceptance criteria -----------------------------------------------------------------

    @Test
    void readCarriesReferencesForAssignedTo() {
        String name = "Ref read " + UUID.randomUUID();
        BusinessObjectResponse person = createPerson(name);
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Ref read task")), person.id());

        JsonNode json = fetchAsJson("/api/objects/Task/" + task.id());

        assertThat(json.at("/references/assignedTo/id").asText())
                .isEqualTo(person.id().toString());
        assertThat(json.at("/references/assignedTo/type").asText()).isEqualTo("Person");
        assertThat(json.at("/references/assignedTo/label").asText()).isEqualTo(name);
        assertThat(json.at("/properties/assignedTo").asText())
                .isEqualTo(person.id().toString());
    }

    @Test
    void createResponseCarriesReferences() {
        String name = "Ref create " + UUID.randomUUID();
        BusinessObjectResponse person = createPerson(name);

        JsonNode created = postTaskAsJson(Map.of(
                "title", List.of("Ref create task"),
                "assignedTo", person.id().toString()));

        assertThat(created.at("/references/assignedTo/label").asText()).isEqualTo(name);
        assertThat(created.at("/references/assignedTo/id").asText())
                .isEqualTo(person.id().toString());
    }

    @Test
    void browseItemsCarryReferences() {
        String name = "Ref browse " + UUID.randomUUID();
        BusinessObjectResponse person = createPerson(name);
        BusinessObjectResponse task = createTask(Map.of("title", List.of("Ref browse task")), person.id());

        JsonNode result = fetchAsJson("/api/objects/Task?filter[assignedTo][eq]=" + person.id() + "&size=200");

        JsonNode item = null;
        for (JsonNode candidate : result.get("items")) {
            if (candidate.get("id").asText().equals(task.id().toString())) {
                item = candidate;
            }
        }
        assertThat(item).isNotNull();
        assertThat(item.at("/references/assignedTo/label").asText()).isEqualTo(name);
        assertThat(item.at("/references/assignedTo/id").asText())
                .isEqualTo(person.id().toString());
    }

    @Test
    void twoPeopleWithOneNameGiveTwoBuckets() {
        String name = "Twin " + UUID.randomUUID();
        BusinessObjectResponse first = createPerson(name);
        BusinessObjectResponse second = createPerson(name);
        createTask(Map.of("title", List.of("Twin task A")), first.id());
        createTask(Map.of("title", List.of("Twin task B")), second.id());

        JsonNode result = fetchAsJson("/api/objects/Task?facets=assignedTo&size=1");

        List<JsonNode> buckets = bucketsNamed(result, "assignedTo", name);
        assertThat(buckets).hasSize(2);
        assertThat(buckets).allSatisfy(bucket -> {
            assertThat(bucket.get("count").asLong()).isEqualTo(1L);
            assertThat(bucket.get("label").asText()).isEqualTo(name);
        });
        assertThat(buckets)
                .extracting(bucket -> bucket.get("id").asText())
                .containsExactlyInAnyOrder(first.id().toString(), second.id().toString());
    }

    /**
     * A Person's name is required by the ontology (minimum cardinality 1), so no Person without a label can be created.
     * The unlabelled bucket is covered by {@code ReferenceFacetLabelsTest.keepsABucketWhoseLabelIsNull}. Here the
     * Project-to-Person owner reference is asserted instead.
     */
    @Test
    void unlabelledTargetStaysAsABucketWithTheIdAsValue() {
        String name = "Owner " + UUID.randomUUID();
        BusinessObjectResponse owner = createPerson(name);
        BusinessObjectResponse project = createObject(
                "Project",
                Map.of("title", List.of("Owned project"), "owner", owner.id().toString()));

        JsonNode json = fetchAsJson("/api/objects/Project/" + project.id());

        assertThat(json.at("/references/owner/id").asText())
                .isEqualTo(owner.id().toString());
        assertThat(json.at("/references/owner/type").asText()).isEqualTo("Person");
        assertThat(json.at("/references/owner/label").asText()).isEqualTo(name);
    }

    @Test
    void attributeFacetBucketHasOnlyValueAndCount() {
        createTask(Map.of("title", List.of("Attribute bucket fixture"), "status", "OPEN"));

        JsonNode result = fetchAsJson("/api/objects/Task?facets=status&size=1");

        JsonNode bucket = result.at("/facets/status/0");
        assertThat(bucket.isMissingNode()).isFalse();
        assertThat(keysOf(bucket)).containsExactlyInAnyOrder("value", "count");
    }

    @Test
    void writesStillTakeBareIds() {
        String name = "Write ids " + UUID.randomUUID();
        BusinessObjectResponse person = createPerson(name);

        JsonNode created = postTaskAsJson(Map.of(
                "title", List.of("Write ids task"),
                "assignedTo", person.id().toString()));

        assertThat(created.at("/properties/assignedTo").isTextual()).isTrue();
        assertThat(created.at("/properties/assignedTo").asText())
                .isEqualTo(person.id().toString());
    }
}
