package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.AutomationSummaryResponse;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.rest.RunPageResponse;
import org.sequeless.app.rest.RunResponse;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.store.spi.AutomationFailure;
import org.sequeless.store.spi.AutomationFailureRecorder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * End-to-end coverage of the automation run history: the runs listing and the summary, read through the REST adapter
 * against a real Postgres Testcontainer. Each test scopes its assertions to the objects it creates, because the
 * methods share one database.
 *
 * <p>No automation adapter is configured. A transition fired through the transition endpoint writes its run row in the
 * commit, so the history does not need the relay.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-runs")
class AutomationRunsEndToEndTest extends PostgresTestcontainersSupport {

    @LocalServerPort
    private int port;

    @Autowired
    private AutomationFailureRecorder failureRecorder;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private RestTestClient restTestClient() {
        return RestTestClient.bindToServer().baseUrl("http://localhost:" + port).build();
    }

    @Test
    void firedTransitionAppearsAsFiredRun() {
        RestTestClient client = restTestClient();
        BusinessObjectResponse project = activatedProject(client, "Launch rocket");

        RunPageResponse page = getRuns(client, "?objectId=" + project.id());

        assertThat(page.totalItems()).isEqualTo(1);
        RunResponse run = page.items().get(0);
        assertThat(run.id()).startsWith("fired:");
        assertThat(run.outcome()).isEqualTo("FIRED");
        assertThat(run.transition()).isEqualTo("activate");
        assertThat(run.transitionLabel()).isEqualTo("Activate");
        assertThat(run.trigger()).isEqualTo("USER_ACTION");
        assertThat(run.objectId()).isEqualTo(project.id().toString());
        assertThat(run.objectLabel()).isNull();
        assertThat(run.fromState()).isEqualTo("Draft");
        assertThat(run.toState()).isEqualTo("Active");
        assertThat(run.cause()).isNull();
    }

    @Test
    void runsFilterByOutcomeAndTransition() {
        RestTestClient client = restTestClient();
        BusinessObjectResponse project = activatedProject(client, "Filtered rocket");
        String scoped = "objectId=" + project.id();

        assertThat(getRuns(client, "?" + scoped + "&outcome=FIRED&transition=activate")
                        .totalItems())
                .isEqualTo(1);
        assertThat(getRuns(client, "?" + scoped + "&outcome=FAILED").totalItems())
                .isZero();
        assertThat(getRuns(client, "?" + scoped + "&transition=expireHold").totalItems())
                .isZero();
    }

    @Test
    void failedRunAppearsWithCause() throws Exception {
        RestTestClient client = restTestClient();
        JsonNode project = typeDetail(client, "Project");
        String machineIri = project.at("/stateMachine/iri").asText();
        String draftIri = stateIri(project, "Draft");
        String cause = "recorded by the run history test " + UUID.randomUUID();
        failureRecorder.record(new AutomationFailure(
                new Scope(TenantId.DEFAULT, Principal.ANONYMOUS),
                "runs-e2e-" + UUID.randomUUID(),
                "TransitionFiredWorkflow",
                new TransitionRef(machineIri, draftIri, "activate"),
                cause));

        RunPageResponse page = getRuns(client, "?outcome=FAILED&size=100");

        RunResponse failure = page.items().stream()
                .filter(run -> cause.equals(run.cause()))
                .findFirst()
                .orElseThrow();
        assertThat(failure.id()).startsWith("failed:");
        assertThat(failure.outcome()).isEqualTo("FAILED");
        assertThat(failure.transition()).isEqualTo("activate");
        assertThat(failure.transitionLabel()).isEqualTo("Activate");
        assertThat(failure.trigger()).isEqualTo("USER_ACTION");
        assertThat(failure.objectId()).isNull();
    }

    @Test
    void summaryCountsTheFiredTransition() {
        RestTestClient client = restTestClient();
        AutomationSummaryResponse before = getSummary(client, "?days=30");
        long firedBefore = transitionCount(before, "activate").fired();
        long activeBefore = stateCount(before, "Active").objects();

        activatedProject(client, "Summarised rocket");

        AutomationSummaryResponse after = getSummary(client, "?days=30");
        assertThat(transitionCount(after, "activate").fired()).isEqualTo(firedBefore + 1);
        assertThat(stateCount(after, "Active").objects()).isEqualTo(activeBefore + 1);
        assertThat(transitionCount(after, "activate").trigger()).isEqualTo("USER_ACTION");
        assertThat(after.waitingDerived()).isTrue();
    }

    @Test
    void summaryRunningIsFalseWithoutAnAdapter() {
        AutomationSummaryResponse summary = getSummary(restTestClient(), "");

        assertThat(summary.running()).isFalse();
    }

    @Test
    void unknownTypeIs404() {
        RestTestClient client = restTestClient();

        client.get()
                .uri("/api/automation/NoSuchType/runs")
                .exchange()
                .expectStatus()
                .isNotFound();
        client.get()
                .uri("/api/automation/NoSuchType/summary")
                .exchange()
                .expectStatus()
                .isNotFound();
    }

    @Test
    void invalidOutcomeIs400() throws Exception {
        JsonNode problem = badRequest("/api/automation/Project/runs?outcome=BOGUS");

        assertThat(problem.get("type").asText()).endsWith("invalid-query");
        assertThat(problem.get("violations").size()).isPositive();
    }

    @Test
    void malformedObjectIdIs400() throws Exception {
        JsonNode problem = badRequest("/api/automation/Project/runs?objectId=not-a-uuid");

        assertThat(problem.get("type").asText()).endsWith("invalid-query");
        assertThat(problem.get("violations").get(0).get("property").asText()).isEqualTo("objectId");
    }

    @Test
    void daysOutsideOneTo365Is400() throws Exception {
        assertThat(badRequest("/api/automation/Project/summary?days=0")
                        .get("type")
                        .asText())
                .endsWith("invalid-query");
        assertThat(badRequest("/api/automation/Project/summary?days=366")
                        .get("type")
                        .asText())
                .endsWith("invalid-query");
    }

    @Test
    void pageSizeIsCappedAt100() {
        RunPageResponse page = getRuns(restTestClient(), "?size=500");

        assertThat(page.size()).isEqualTo(100);
        assertThat(page.facets()).isEmpty();
    }

    /** Creates a project, gives it an owner, and fires its activate transition. */
    private BusinessObjectResponse activatedProject(RestTestClient client, String title) {
        BusinessObjectResponse project = client.post()
                .uri("/api/objects/Project")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("title", List.of(title))))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
        BusinessObjectResponse owner = client.post()
                .uri("/api/objects/Person")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("properties", Map.of("name", "Ada Lovelace")))
                .exchange()
                .expectStatus()
                .isCreated()
                .expectBody(BusinessObjectResponse.class)
                .returnResult()
                .getResponseBody();
        client.put()
                .uri("/api/objects/Project/" + project.id())
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "version",
                        1,
                        "properties",
                        Map.of("title", List.of(title), "owner", owner.id().toString())))
                .exchange()
                .expectStatus()
                .isOk();
        client.post()
                .uri("/api/objects/Project/" + project.id() + "/transitions/activate")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expectedVersion", 2))
                .exchange()
                .expectStatus()
                .isOk();
        return project;
    }

    private JsonNode typeDetail(RestTestClient client, String name) throws Exception {
        String body = client.get()
                .uri("/api/types/" + name)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        return objectMapper.readTree(body);
    }

    private static String stateIri(JsonNode type, String shortName) {
        for (JsonNode state : type.at("/stateMachine/states")) {
            if (state.get("name").asText().equals(shortName)) {
                return state.get("iri").asText();
            }
        }
        throw new IllegalStateException("no state named " + shortName);
    }

    private RunPageResponse getRuns(RestTestClient client, String query) {
        return client.get()
                .uri("/api/automation/Project/runs" + query)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(RunPageResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private AutomationSummaryResponse getSummary(RestTestClient client, String query) {
        return client.get()
                .uri("/api/automation/Project/summary" + query)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(AutomationSummaryResponse.class)
                .returnResult()
                .getResponseBody();
    }

    private JsonNode badRequest(String uri) throws Exception {
        String body = restTestClient()
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isBadRequest()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        return objectMapper.readTree(body);
    }

    private static AutomationSummaryResponse.TransitionCount transitionCount(
            AutomationSummaryResponse summary, String name) {
        return summary.transitions().stream()
                .filter(transition -> transition.name().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static AutomationSummaryResponse.StateCount stateCount(AutomationSummaryResponse summary, String name) {
        return summary.states().stream()
                .filter(state -> state.state().equals(name))
                .findFirst()
                .orElseThrow();
    }
}
