package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Characterization test that pins the current REST wire format, so a change that silently adds,
 * removes or renames a top-level key on an existing response breaks here rather than in a client.
 * It asserts exact key-set equality, not containment: adding a key on purpose must fail this test,
 * and the change that adds it must update the expected keys in the same commit.
 *
 * <p>Covered responses: {@code GET /api/objects/Task} (the browse envelope, {@code
 * QueryResultResponse}), {@code GET /api/objects/Task/{id}} ({@code BusinessObjectResponse}, with
 * its {@code ETag}), {@code GET /api/types/Task} ({@code TypeDetailResponse}), and the 404 error
 * body for an unknown type ({@code ErrorResponse}).
 *
 * <p>Null-valued keys count as present. Task has no state machine, so {@code state} on the object
 * and {@code stateMachine} on the type are JSON {@code null} keys, and the test expects them.
 *
 * <p>The bodies are read as {@link String} and parsed with a Jackson 2 {@link ObjectMapper}, the
 * same way the sibling end-to-end tests do.
 *
 * <p>Extends {@link PostgresTestcontainersSupport} because every {@code @SpringBootTest} in this
 * module does. The distinguishing {@code spring.application.name} property keeps this class's
 * context signature unique, so Spring's context cache never reuses another class's context and its
 * already-stopped Testcontainers container.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-wire-compat")
class WireCompatibilityTest extends PostgresTestcontainersSupport {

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
    void browseEnvelopeHasExactlyTheQueryResultKeys() throws Exception {
        String json = restTestClient
                .get()
                .uri("/api/objects/Task")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();

        assertThat(keysOf(parse(json)))
                .containsExactlyInAnyOrder(
                        "@context",
                        "@id",
                        "@type",
                        "items",
                        "page",
                        "size",
                        "totalItems",
                        "totalPages",
                        "facets",
                        "hydra:search");
    }

    @Test
    void readBusinessObjectHasExactlyTheObjectKeysAndAnEtag() throws Exception {
        String createdJson = restTestClient
                .post()
                .uri("/api/objects/Task")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("title", List.of("Wire test"))))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        String id = parse(createdJson).get("id").asText();

        String readJson = restTestClient
                .get()
                .uri("/api/objects/Task/" + id)
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .exists("ETag")
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();

        assertThat(keysOf(parse(readJson)))
                .containsExactlyInAnyOrder(
                        "@context",
                        "@id",
                        "@type",
                        "id",
                        "type",
                        "typeIri",
                        "version",
                        "state",
                        "properties",
                        "audit",
                        "references");
    }

    @Test
    void typeDetailHasExactlyTheTypeDetailKeys() throws Exception {
        String json = restTestClient
                .get()
                .uri("/api/types/Task")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();

        assertThat(keysOf(parse(json)))
                .containsExactlyInAnyOrder(
                        "@context",
                        "@type",
                        "iri",
                        "name",
                        "label",
                        "abstract",
                        "superTypes",
                        "group",
                        "hidden",
                        "properties",
                        "stateMachine");
    }

    @Test
    void unknownTypeErrorBodyHasExactlyTheMessageKey() throws Exception {
        String json = restTestClient
                .get()
                .uri("/api/objects/Unknown")
                .exchange()
                .expectStatus()
                .isNotFound()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();

        assertThat(keysOf(parse(json))).containsExactlyInAnyOrder("message");
    }

    private JsonNode parse(String json) throws Exception {
        return objectMapper.readTree(json);
    }

    private static List<String> keysOf(JsonNode node) {
        assertThat(node.isObject()).as("body is a JSON object").isTrue();
        List<String> keys = new ArrayList<>();
        node.fieldNames().forEachRemaining(keys::add);
        return keys;
    }
}
