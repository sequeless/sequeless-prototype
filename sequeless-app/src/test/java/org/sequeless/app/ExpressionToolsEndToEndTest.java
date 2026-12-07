package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Proves the dry-run and expression validation endpoints over HTTP, against a real Postgres container and the reference
 * ontology. The Project type's {@code activate} transition has the guard {@code self.owner != null} and two Side
 * effects: a kickoff Task and a Webhook.
 *
 * <p>A dry run describes a made-up object, so its properties come from the request and not from any stored object. The
 * tests here store Persons and Tasks only to check that a dry run stores nothing.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-expression-tools")
class ExpressionToolsEndToEndTest extends PostgresTestcontainersSupport {

    private static final String GUARD_MESSAGE = "Project must have an owner before it can be activated";
    private static final String DRY_RUN_ACTIVATE = "/api/types/Project/transitions/activate/dry-run";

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
    void dryRunOfActivateWithoutOwnerIsUnavailableWithMessage() {
        JsonNode body = dryRun(DRY_RUN_ACTIVATE, Map.of());

        assertThat(body.get("transition").asText()).isEqualTo("activate");
        assertThat(body.get("label").asText()).isEqualTo("Activate");
        assertThat(body.get("trigger").asText()).isEqualTo("USER_ACTION");
        assertThat(body.get("fromState").asText()).isEqualTo("Draft");
        assertThat(body.get("toState").asText()).isEqualTo("Active");
        assertThat(body.get("available").asBoolean()).isFalse();
        assertThat(body.get("reason").asText()).isEqualTo(GUARD_MESSAGE);
        assertThat(body.get("guard").get("expression").asText()).isEqualTo("self.owner != null");
        assertThat(body.get("guard").get("result").asBoolean()).isFalse();
        assertThat(body.get("guard").get("error").isNull()).isTrue();
    }

    @Test
    void dryRunOfActivateWithOwnerIsAvailableAndListsTwoActions() {
        BusinessObjectResponse owner = createPerson("Ada Lovelace");

        JsonNode body = dryRun(
                DRY_RUN_ACTIVATE,
                Map.of("properties", Map.of("owner", owner.id().toString())));

        assertThat(body.get("available").asBoolean()).isTrue();
        assertThat(body.get("reason").isNull()).isTrue();
        assertThat(body.get("guard").get("result").asBoolean()).isTrue();
        JsonNode actions = body.get("actions");
        assertThat(actions).hasSize(2);
        assertThat(List.of(
                        actions.get(0).get("kind").asText(),
                        actions.get(1).get("kind").asText()))
                .containsExactlyInAnyOrder("CREATE_OBJECT", "WEBHOOK");
    }

    @Test
    void dryRunStoresNothing() {
        long tasksBefore = countOf("Task");
        BusinessObjectResponse owner = createPerson("Grace Hopper");

        dryRun(DRY_RUN_ACTIVATE, Map.of("properties", Map.of("owner", owner.id().toString())));

        assertThat(countOf("Task")).isEqualTo(tasksBefore);
    }

    @Test
    void dryRunOfUnknownTransitionIs404() {
        restTestClient
                .post()
                .uri("/api/types/Project/transitions/launch/dry-run")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of())
                .exchange()
                .expectStatus()
                .isEqualTo(HttpStatus.NOT_FOUND)
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.type")
                .value(type -> assertThat(type.toString()).endsWith("transition-not-found"));
    }

    @Test
    void dryRunWithAGuardErrorIs200NotA422() {
        JsonNode body = dryRun(DRY_RUN_ACTIVATE, Map.of("guard", "1 / 0"));

        assertThat(body.get("available").asBoolean()).isFalse();
        JsonNode error = body.get("guard").get("error");
        assertThat(error.get("message").asText()).isNotBlank();
        assertThat(error.get("line").isNull()).isTrue();
        assertThat(error.get("column").isNull()).isTrue();
        assertThat(body.get("guard").get("result").isNull()).isTrue();
        assertThat(body.get("reason").asText()).startsWith("Guard could not be evaluated: ");
    }

    @Test
    void validateReportsSyntaxErrorAndUnknownProperty() {
        JsonNode body = validate("self.foo >");

        assertThat(body.get("valid").asBoolean()).isFalse();
        JsonNode diagnostic = body.get("diagnostics").get(0);
        assertThat(diagnostic.get("severity").asText()).isEqualTo("ERROR");
        assertThat(diagnostic.get("line").asInt()).isEqualTo(1);
        assertThat(diagnostic.get("column").asInt()).isPositive();
        assertThat(body.get("unknownProperties")).hasSize(1);
        assertThat(body.get("unknownProperties").get(0).asText()).isEqualTo("foo");
    }

    @Test
    void validateRejectsBlank() {
        restTestClient
                .post()
                .uri("/api/types/Project/expressions/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expression", "   "))
                .exchange()
                .expectStatus()
                .isBadRequest()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.type")
                .value(type -> assertThat(type.toString()).endsWith("bad-request"));
    }

    private JsonNode dryRun(String uri, Map<String, Object> body) {
        return postForJson(uri, body);
    }

    private JsonNode validate(String expression) {
        return postForJson("/api/types/Project/expressions/validate", Map.of("expression", expression));
    }

    private JsonNode postForJson(String uri, Map<String, Object> body) {
        byte[] responseBody = restTestClient
                .post()
                .uri(uri)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return readTree(responseBody);
    }

    private long countOf(String type) {
        byte[] responseBody = restTestClient
                .get()
                .uri("/api/objects/" + type)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return readTree(responseBody).get("totalItems").asLong();
    }

    private JsonNode readTree(byte[] responseBody) {
        try {
            return objectMapper.readTree(responseBody);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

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
}
