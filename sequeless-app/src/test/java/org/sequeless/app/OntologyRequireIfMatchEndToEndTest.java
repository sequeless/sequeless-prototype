package org.sequeless.app;

import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Proves {@code sequeless.ontology.require-if-match=true} end to end: an import without an {@code If-Match} header is
 * refused with 428, while a dry run, which changes nothing, is still allowed without one.
 *
 * <p>Its own {@code @SpringBootTest} signature, distinct from {@link OntologyEndToEndTest}'s, so the flag reaches only this
 * context.
 */
@SpringBootTest(
        webEnvironment = RANDOM_PORT,
        properties = {
            "sequeless.ontology.require-if-match=true",
            "spring.application.name=sequeless-app-ontology-if-match"
        })
class OntologyRequireIfMatchEndToEndTest extends PostgresTestcontainersSupport {

    @LocalServerPort
    private int port;

    private RestTestClient restTestClient;

    @BeforeEach
    void setUp() {
        restTestClient = RestTestClient.bindToServer()
                .baseUrl("http://localhost:" + port)
                .build();
    }

    @Test
    void importWithoutIfMatchIs428() {
        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(exportOntology())
                .exchange()
                .expectStatus()
                .isEqualTo(428)
                .expectBody()
                .jsonPath("$.type")
                .isEqualTo("https://sequeless.dev/problems/precondition-required")
                .jsonPath("$.detail")
                .isEqualTo("An If-Match header with the current Ontology version is required.");
    }

    @Test
    void dryRunWithoutIfMatchIsAllowed() {
        restTestClient
                .post()
                .uri("/api/ontology?mode=dryRun")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(exportOntology())
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.dryRun")
                .isEqualTo(true);
    }

    private String exportOntology() {
        byte[] body = restTestClient
                .get()
                .uri("/api/ontology")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        return new String(body, StandardCharsets.UTF_8);
    }
}
