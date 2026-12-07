package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.EntityExchangeResult;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the application with {@code sequeless.api.json-ld.enabled=false}. It proves that no body has an {@code @} key,
 * that the type context endpoint is absent, and that Turtle is refused.
 *
 * <p>Extends {@link PostgresTestcontainersSupport}. The distinct {@code spring.application.name} and the flag keep this
 * context apart from the enabled one.
 */
@SpringBootTest(
        webEnvironment = RANDOM_PORT,
        properties = {"spring.application.name=sequeless-app-jsonld-disabled", "sequeless.api.json-ld.enabled=false"})
class JsonLdDisabledEndToEndTest extends PostgresTestcontainersSupport {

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
    void bodiesHaveNoAtKeys() throws Exception {
        BusinessObjectResponse person = createObject("Person", Map.of("name", "Ann " + UUID.randomUUID()));
        BusinessObjectResponse project = createObject(
                "Project",
                Map.of(
                        "title",
                        List.of("Alpha " + UUID.randomUUID()),
                        "owner",
                        person.id().toString()));

        EntityExchangeResult<byte[]> result = restTestClient
                .get()
                .uri("/api/objects/Project/" + project.id())
                .exchange()
                .expectBody()
                .returnResult();

        JsonNode body = objectMapper.readTree(result.getResponseBodyContent());
        assertThat(keysOf(body)).noneMatch(key -> key.startsWith("@"));
        assertThat(body.get("id").asText()).isEqualTo(project.id().toString());
        assertThat(body.at("/references/owner/type").asText()).isEqualTo("Person");
    }

    @Test
    void contextEndpointIs404() {
        restTestClient
                .get()
                .uri("/api/types/Project/context")
                .exchange()
                .expectStatus()
                .isNotFound();
    }

    @Test
    void turtleAcceptIs406() {
        restTestClient
                .get()
                .uri("/api/types/Project")
                .header(HttpHeaders.ACCEPT, "text/turtle")
                .exchange()
                .expectStatus()
                .isEqualTo(406);
    }

    private BusinessObjectResponse createObject(String type, Map<String, Object> properties) {
        return restTestClient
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
    }

    private static List<String> keysOf(JsonNode node) {
        List<String> keys = new ArrayList<>();
        node.fieldNames().forEachRemaining(keys::add);
        return keys;
    }
}
