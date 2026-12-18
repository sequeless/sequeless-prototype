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
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the real application on a random port with {@code sequeless.api.base-iri} set, and proves that the Hydra
 * discovery documents follow it: the {@code @id} of both documents, {@code hydra:entrypoint},
 * {@code hydra:apiDocumentation}, every operation template and the {@code Link} header target are absolute, as object
 * {@code @id} values are. The unit tests build the controller and the interceptor by hand; this test proves that the
 * Spring wiring reads the property.
 *
 * <p>Extends {@link PostgresTestcontainersSupport}, as the other end-to-end classes do. The distinct
 * {@code spring.application.name} keeps this class's context from being shared with them.
 */
@SpringBootTest(
        webEnvironment = RANDOM_PORT,
        properties = {
            "spring.application.name=sequeless-app-hydra-base-iri",
            "sequeless.api.base-iri=https://api.example.org"
        })
class DiscoveryBaseIriEndToEndTest extends PostgresTestcontainersSupport {

    private static final String BASE = "https://api.example.org";
    private static final String ENTRY_PATH = "/api/entrypoint";
    private static final String DOC_PATH = "/api/doc";
    private static final String LINK =
            "<" + BASE + DOC_PATH + ">; rel=\"http://www.w3.org/ns/hydra/core#apiDocumentation\"";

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
    void theIdsAndLinksOfBothDocumentsAreAbsolute() throws Exception {
        JsonNode entry = fetchJson(ENTRY_PATH);
        JsonNode doc = fetchJson(DOC_PATH);

        assertThat(entry.get("@id").asText()).isEqualTo(BASE + ENTRY_PATH);
        assertThat(entry.get("hydra:apiDocumentation").get("@id").asText()).isEqualTo(BASE + DOC_PATH);
        assertThat(doc.get("@id").asText()).isEqualTo(BASE + DOC_PATH);
        assertThat(doc.get("hydra:entrypoint").get("@id").asText()).isEqualTo(BASE + ENTRY_PATH);
    }

    @Test
    void everyOperationTemplateIsAbsolute() throws Exception {
        List<String> templates = new ArrayList<>();
        fetchJson(ENTRY_PATH).fields().forEachRemaining(field -> {
            if (field.getKey().startsWith("api:")) {
                templates.add(field.getValue().get("hydra:template").asText());
            }
        });

        assertThat(templates).isNotEmpty().allMatch(template -> template.startsWith(BASE + "/api/objects/"));
    }

    @Test
    void theLinkHeaderTargetIsAbsolute() {
        restTestClient
                .get()
                .uri("/api/types")
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .valueEquals(HttpHeaders.LINK, LINK);
    }

    private JsonNode fetchJson(String path) throws Exception {
        String body = restTestClient
                .get()
                .uri(path)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        assertThat(body).isNotNull();
        return objectMapper.readTree(body);
    }
}
