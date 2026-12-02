package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.EntityExchangeResult;
import org.springframework.test.web.servlet.client.ExchangeResult;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the real application on a random port against a real Postgres container and proves the
 * Hydra discovery {@code Link} header end to end. Every REST controller response carries {@code
 * Link: </api/doc>; rel="http://www.w3.org/ns/hydra/core#apiDocumentation"}, including error
 * responses, and the Actuator and springdoc endpoints do not.
 *
 * <p>Extends {@link PostgresTestcontainersSupport} for the same reason {@code ObjectsEndToEndTest}
 * does. The distinct {@code spring.application.name} keeps this class's context from being shared
 * with the other end-to-end classes that use the bare annotation.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-hydra-link")
class LinkHeaderEndToEndTest extends PostgresTestcontainersSupport {

    private static final String LINK = "</api/doc>; rel=\"http://www.w3.org/ns/hydra/core#apiDocumentation\"";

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
    void successfulControllerResponsesCarryTheLinkHeader() {
        restTestClient
                .get()
                .uri("/api/types")
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .valueEquals(HttpHeaders.LINK, LINK);

        restTestClient
                .get()
                .uri("/api/objects/Task")
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .valueEquals(HttpHeaders.LINK, LINK);
    }

    @Test
    void errorResponseFromAControllerCarriesTheLinkHeader() {
        restTestClient
                .get()
                .uri("/api/objects/Unknown")
                .exchange()
                .expectStatus()
                .isNotFound()
                .expectHeader()
                .valueEquals(HttpHeaders.LINK, LINK);
    }

    @Test
    void createAndDeleteCarryTheLinkHeader() {
        EntityExchangeResult<BusinessObjectResponse> created = restTestClient
                .post()
                .uri("/api/objects/Task")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("title", List.of("Link test"))))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectHeader()
                .valueEquals(HttpHeaders.LINK, LINK)
                .expectBody(BusinessObjectResponse.class)
                .returnResult();

        String etag = created.getResponseHeaders().getETag();
        assertThat(etag).as("ETag on create").isNotNull();
        assertThat(created.getResponseBody()).isNotNull();

        restTestClient
                .delete()
                .uri("/api/objects/Task/" + created.getResponseBody().id())
                .header(HttpHeaders.IF_MATCH, etag)
                .exchange()
                .expectStatus()
                .isNoContent()
                .expectHeader()
                .valueEquals(HttpHeaders.LINK, LINK);
    }

    @Test
    void actuatorHealthAndOpenApiDocsDoNotCarryTheLinkHeader() {
        ExchangeResult health =
                restTestClient.get().uri("/actuator/health").exchange().returnResult();
        assertThat(health.getResponseHeaders().containsHeader(HttpHeaders.LINK))
                .as("Link on /actuator/health (status %s)", health.getStatus())
                .isFalse();

        ExchangeResult apiDocs =
                restTestClient.get().uri("/v3/api-docs").exchange().returnResult();
        assertThat(apiDocs.getResponseHeaders().containsHeader(HttpHeaders.LINK))
                .as("Link on /v3/api-docs (status %s)", apiDocs.getStatus())
                .isFalse();
    }
}
