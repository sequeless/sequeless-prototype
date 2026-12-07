package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Wire test for the capability keys of {@code GET /api/types/{type}} against the reference
 * ontology: {@code filterable}, {@code sortable} and {@code operators} on every property. Setup
 * follows {@link TypesEndToEndTest}; it needs Docker for the Postgres container that
 * {@link PostgresTestcontainersSupport} starts.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT)
class PropertyCapabilitiesEndToEndTest extends PostgresTestcontainersSupport {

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
    void taskStatusIsFilterableWithStringOperators() throws Exception {
        JsonNode status = findProperty(fetchAsJson("/api/types/Task").get("properties"), "status");

        assertThat(status.get("kind").asText()).isEqualTo("attribute");
        assertThat(status.get("filterable").asBoolean()).isTrue();
        assertThat(status.get("sortable").asBoolean()).isTrue();
        assertThat(toList(status.get("operators")))
                .containsExactly("eq", "ne", "in", "contains", "startswith", "isnull", "notnull");
    }

    @Test
    void taskTitleIsMultiValuedSoNotFilterable() throws Exception {
        JsonNode title = findProperty(fetchAsJson("/api/types/Task").get("properties"), "title");

        assertThat(title.get("filterable").asBoolean()).isFalse();
        assertThat(title.get("sortable").asBoolean()).isFalse();
        assertThat(title.get("operators").isArray()).isTrue();
        assertThat(title.get("operators")).isEmpty();
    }

    @Test
    void taskAssignedToIsARelationshipWithCommonOperators() throws Exception {
        JsonNode assignedTo = findProperty(fetchAsJson("/api/types/Task").get("properties"), "assignedTo");

        assertThat(assignedTo.get("kind").asText()).isEqualTo("relationship");
        assertThat(assignedTo.get("filterable").asBoolean()).isTrue();
        assertThat(toList(assignedTo.get("operators"))).containsExactly("eq", "ne", "in", "isnull", "notnull");
    }

    @Test
    void everyPropertyOfEveryTypeHasThePropertiesCapabilityKeys() throws Exception {
        List<String> typeNames = new ArrayList<>();
        for (JsonNode type : fetchAsJson("/api/types")) {
            typeNames.add(type.get("name").asText());
        }
        assertThat(typeNames).isNotEmpty();

        for (String typeName : typeNames) {
            JsonNode properties = fetchAsJson("/api/types/" + typeName).get("properties");
            for (JsonNode property : properties) {
                String label = typeName + "." + property.get("name").asText();
                assertThat(property.get("filterable").isBoolean())
                        .as("%s filterable", label)
                        .isTrue();
                assertThat(property.get("sortable").isBoolean())
                        .as("%s sortable", label)
                        .isTrue();
                assertThat(property.get("operators").isArray())
                        .as("%s operators", label)
                        .isTrue();
                if (!property.get("filterable").asBoolean()) {
                    assertThat(property.get("operators"))
                            .as("%s operators", label)
                            .isEmpty();
                }
            }
        }
    }

    private JsonNode fetchAsJson(String uri) throws Exception {
        byte[] body = restTestClient
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return objectMapper.readTree(body);
    }

    private static JsonNode findProperty(JsonNode properties, String name) {
        for (JsonNode property : properties) {
            if (property.get("name").asText().equals(name)) {
                return property;
            }
        }
        throw new AssertionError("No property named '" + name + "' found");
    }

    private static List<String> toList(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(element -> values.add(element.asText()));
        return values;
    }
}
