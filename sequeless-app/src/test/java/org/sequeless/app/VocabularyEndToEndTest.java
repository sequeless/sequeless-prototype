package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the real application on a random port, wired to its shipped {@code application.yaml}, and
 * checks the two read-only endpoints the vocabulary unit adds: {@code GET /api/vocabulary} and
 * {@code GET /api/settings}.
 *
 * <p>The {@code spring.application.name} property is distinct from every sibling end-to-end test so
 * that this class does not share a Spring test context with them. See {@link
 * ApiPathPrefixTest}'s javadoc for why two classes with the same {@code @SpringBootTest} signature
 * can reuse a context whose Testcontainers database is already gone.
 *
 * <p>Extends {@link PostgresTestcontainersSupport}, so Docker must be available to run it.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-vocabulary")
class VocabularyEndToEndTest extends PostgresTestcontainersSupport {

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
    void vocabularyHasTheSixTopLevelMembers() throws Exception {
        JsonNode vocabulary = fetchAsJson("/api/vocabulary");

        assertThat(fieldNames(vocabulary))
                .containsExactlyInAnyOrder(
                        "datatypes",
                        "propertyFlags",
                        "triggerKinds",
                        "actionKinds",
                        "derivations",
                        "criterionOperators");
    }

    @Test
    void datatypeNamesAreTheNamesPropertyResponsesUse() throws Exception {
        JsonNode vocabulary = fetchAsJson("/api/vocabulary");
        List<String> datatypeNames = new ArrayList<>();
        vocabulary
                .get("datatypes")
                .forEach(entry -> datatypeNames.add(entry.get("name").asText()));

        JsonNode task = fetchAsJson("/api/types/Task");
        List<String> usedDatatypes = new ArrayList<>();
        for (JsonNode property : task.get("properties")) {
            if ("attribute".equals(property.get("kind").asText())) {
                usedDatatypes.add(property.get("datatype").asText());
            }
        }

        assertThat(usedDatatypes).isNotEmpty();
        assertThat(datatypeNames).containsAll(usedDatatypes);
    }

    @Test
    void settingsHasExactlyTheWhitelistedKeys() throws Exception {
        JsonNode settings = fetchAsJson("/api/settings");

        assertThat(leafPaths(settings, ""))
                .containsExactlyInAnyOrder(
                        "apiBasePath",
                        "authorization.adapter",
                        "ontology.reasoner",
                        "validation.adapter",
                        "expression.adapter",
                        "persistence.adapter",
                        "automation.adapter",
                        "automation.running",
                        "jsonLd.enabled");
    }

    @Test
    void settingsReportsTheConfiguredValues() throws Exception {
        JsonNode settings = fetchAsJson("/api/settings");

        assertThat(settings.get("apiBasePath").asText()).isEqualTo("/api");
        assertThat(settings.get("authorization").get("adapter").asText()).isEqualTo("permit-all");
        assertThat(settings.get("ontology").get("reasoner").asText()).isEqualTo("owl");
        assertThat(settings.get("persistence").get("adapter").asText()).isEqualTo("postgres");
        assertThat(settings.get("jsonLd").get("enabled").asBoolean()).isTrue();
    }

    @Test
    void settingsDoesNotExposeCredentials() {
        String body = fetchAsString("/api/settings");

        assertThat(body).doesNotContain("sequeless.persistence.password");
        assertThat(body).doesNotContain(POSTGRES.getJdbcUrl());
    }

    @Test
    void settingsReportsAutomationNoneWhenUnset() throws Exception {
        JsonNode automation = fetchAsJson("/api/settings").get("automation");

        assertThat(automation.get("adapter").asText()).isEqualTo("none");
        assertThat(automation.get("running").asBoolean()).isFalse();
    }

    private JsonNode fetchAsJson(String uri) throws Exception {
        return objectMapper.readTree(fetchAsString(uri));
    }

    private String fetchAsString(String uri) {
        return restTestClient
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
    }

    private static List<String> fieldNames(JsonNode object) {
        List<String> names = new ArrayList<>();
        object.fieldNames().forEachRemaining(names::add);
        return names;
    }

    /** The dotted path of every leaf under {@code node}, for example {@code ontology.reasoner}. */
    private static List<String> leafPaths(JsonNode node, String prefix) {
        List<String> paths = new ArrayList<>();
        Iterator<String> names = node.fieldNames();
        while (names.hasNext()) {
            String name = names.next();
            String path = prefix.isEmpty() ? name : prefix + "." + name;
            JsonNode child = node.get(name);
            if (child.isObject()) {
                paths.addAll(leafPaths(child, path));
            } else {
                paths.add(path);
            }
        }
        return paths;
    }
}
