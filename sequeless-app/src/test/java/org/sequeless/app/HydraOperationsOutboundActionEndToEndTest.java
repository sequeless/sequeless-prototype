package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.sequeless.app.support.DiscoveryDocuments.DOC_PATH;
import static org.sequeless.app.support.DiscoveryDocuments.ENTRY_PATH;
import static org.sequeless.app.support.DiscoveryDocuments.assertRequestClassHasProperty;
import static org.sequeless.app.support.DiscoveryDocuments.documentedMethod;
import static org.sequeless.app.support.DiscoveryDocuments.expand;
import static org.sequeless.app.support.DiscoveryDocuments.operationOf;
import static org.sequeless.app.support.DiscoveryDocuments.templateOf;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.DiscoveryDocuments;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.sequeless.app.support.WebhookStandInActionExecutor;
import org.sequeless.app.support.WebhookStandInActionExecutor.ReceivedRequest;
import org.sequeless.app.support.WebhookStandInConfiguration;
import org.sequeless.automation.api.ActionExecutor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Proves a transition with an outbound action end to end, through the same discovery documents as
 * {@link HydraOperationsEndToEndTest}. The transition is {@code activate}, whose webhook would leave the process. Its
 * URL is redirected to an in-process stand-in by {@link WebhookStandInConfiguration}, so the test fires the transition
 * through the template of its fire link and then checks that the call reached the stand-in.
 *
 * <p>The caller reads the description before it fires, and the description must say that the transition calls out and
 * name the kind. This class keeps its own Spring context, because the stand-in needs the in-process automation adapter
 * to deliver the webhook.
 */
@SpringBootTest(
        webEnvironment = RANDOM_PORT,
        properties = {
            "spring.application.name=sequeless-app-hydra-outbound",
            "sequeless.automation.adapter=inprocess",
            "sequeless.automation.relay.poll-interval-ms=50"
        })
@Import(WebhookStandInConfiguration.class)
class HydraOperationsOutboundActionEndToEndTest extends PostgresTestcontainersSupport {

    private static final String ACTIVATE = "Project.fire.activate";
    private static final String HOOK_PATH = "/hook";

    @LocalServerPort
    private int port;

    @Autowired
    private ActionExecutor actionExecutor;

    private RestTestClient restTestClient;

    @BeforeEach
    void setUp() {
        restTestClient = RestTestClient.bindToServer()
                .baseUrl("http://localhost:" + port)
                .build();
    }

    @Test
    void activateFiredThroughItsDocumentedLinkReachesTheWebhookStandIn() throws Exception {
        JsonNode entry = fetchJson(ENTRY_PATH);
        JsonNode doc = fetchJson(DOC_PATH);
        String title = "Hydra outbound";
        BusinessObjectResponse project = createProject(title);
        BusinessObjectResponse owner = createPerson("Ada Lovelace");
        BusinessObjectResponse withOwner = assignOwner(project, title, owner);

        assertThat(operationOf(doc, ACTIVATE).get("hydra:description").asText())
                .contains("This transition has an outbound action of kind webhook.");
        assertThat(documentedMethod(doc, ACTIVATE)).isEqualTo("POST");
        assertRequestClassHasProperty(doc, "api:FireRequest", "expectedVersion");

        BusinessObjectResponse activated = restTestClient
                .post()
                .uri(expand(
                        templateOf(entry, ACTIVATE), Map.of("id", project.id().toString())))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expectedVersion", withOwner.version()))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
        assertThat(activated).isNotNull();
        assertThat(activated.state()).isEqualTo("Active");

        ReceivedRequest call = standIn()
                .awaitRequest(Duration.ofSeconds(10))
                .orElseThrow(() -> new AssertionError("the webhook never reached the in-process stand-in"));
        assertThat(call.method()).isEqualTo("POST");
        assertThat(call.path()).isEqualTo(HOOK_PATH);
        assertThat(call.body()).contains(title);
    }

    /** The stand-in that the context's action executor wraps, which fails the test if the wrapper is missing. */
    private WebhookStandInActionExecutor standIn() {
        assertThat(actionExecutor).isInstanceOf(WebhookStandInActionExecutor.class);
        return (WebhookStandInActionExecutor) actionExecutor;
    }

    /** Copied from {@code AutomationEndToEndTest.createProject}. */
    private BusinessObjectResponse createProject(String title) {
        return restTestClient
                .post()
                .uri("/api/objects/Project")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("title", List.of(title))))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    /** Copied from {@code AutomationEndToEndTest.createPerson}. */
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

    /**
     * Sets the owner that the activate guard requires. The edit is at version 1, so the answer is at version 2.
     *
     * @return the Project after the edit
     */
    private BusinessObjectResponse assignOwner(
            BusinessObjectResponse project, String title, BusinessObjectResponse owner) {
        return restTestClient
                .put()
                .uri("/api/objects/Project/" + project.id())
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "version",
                        1,
                        "properties",
                        Map.of(
                                "title", List.of(title),
                                "owner", owner.id().toString())))
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private JsonNode fetchJson(String path) throws Exception {
        return DiscoveryDocuments.fetch(restTestClient, path);
    }
}
