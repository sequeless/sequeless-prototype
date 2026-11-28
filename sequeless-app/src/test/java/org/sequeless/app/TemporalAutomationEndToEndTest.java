package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import io.temporal.client.WorkflowClient;
import io.temporal.client.WorkflowFailedException;
import io.temporal.client.WorkflowOptions;
import io.temporal.client.WorkflowStub;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.BusinessObjectResponse;
import org.sequeless.app.support.TemporalTestcontainersSupport;
import org.sequeless.automation.api.ActionExecutor;
import org.sequeless.automation.api.AutomationFailureRecorder;
import org.sequeless.automation.api.AutomationPort;
import org.sequeless.automation.api.ResolvedWebhookRequest;
import org.sequeless.automation.api.StoreEventRow;
import org.sequeless.automation.api.TransitionFiredEvent;
import org.sequeless.automation.temporal.TransitionActionWorkflow;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.api.CreateObjectAction;
import org.sequeless.ontology.automation.api.PropertyAssignment;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.automation.api.WebhookAction;
import org.sequeless.ontology.automation.spi.AutomationSource;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.spi.object.Audit;
import org.sequeless.spi.object.BusinessObject;
import org.sequeless.spi.object.ChangeSet;
import org.sequeless.spi.object.Mutation;
import org.sequeless.spi.object.Update;
import org.sequeless.spi.outbox.OutboxEntry;
import org.sequeless.store.spi.ObjectStorePort;
import org.sequeless.store.spi.OutboxPort;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.core.Ordered;
import org.springframework.core.PriorityOrdered;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the real Spring Boot application against a real Postgres <em>and</em> a real Temporal
 * server (both Testcontainers-managed, see {@link TemporalTestcontainersSupport}) with {@code
 * sequeless.automation.adapter=temporal}, proving two properties {@code
 * TransitionsEndToEndTest} cannot (that class runs the in-process adapter): that a webhook
 * activity genuinely retries through Temporal's own {@code RetryOptions} until it succeeds, and
 * that {@link org.sequeless.automation.temporal.TemporalAutomationPort}'s explicit {@code
 * WorkflowIdReusePolicy.REJECT_DUPLICATE} (finding F40 from T10) actually prevents a duplicate
 * side effect when the same {@link TransitionFiredEvent} is ingested twice — the realistic shape of "the
 * relay crashed between committing an outbox row and finishing its ingest, then re-ingested the
 * same row after restart."
 *
 * <p><b>Deliberately hand-builds its own {@code TransitionFired} {@link OutboxEntry} rows rather
 * than running a real transition of {@code reference.ttl}.</b> {@link OutboxEntry#id()} is
 * caller-assigned, {@link ChangeSet} accepts any caller-built {@link OutboxEntry} list alongside a
 * non-empty {@link Mutation} list, and {@link ObjectStorePort#commit} persists both atomically for
 * real — so this test attaches a hand-built {@code TransitionFired} row to a legitimate {@link
 * Update} mutation (bumping an already-created {@code Project}'s version) and commits through the
 * real {@link ObjectStorePort} bean. The row's transitions ({@code webhookRetries} and {@code
 * createIdempotent}) are not in {@code reference.ttl}, so their actions come from a test-only
 * {@code @Primary} {@link AutomationSource} ({@link AutomationSourceTestConfiguration}) that this
 * class's tests set per test. This exercises the production path (a real {@code OutboxRelay} tick
 * &rarr; the real {@link AutomationPort} bean &rarr; a real Temporal workflow/activity &rarr; the
 * real {@code ActionExecutor} &rarr; a real HTTP call for the webhook test) without touching {@code
 * reference.ttl} or any production class. The row's payload mirrors the keys {@code
 * DefaultTransitionService} writes on a {@code TransitionFired} row, field for field.
 *
 * <p>Retry properties are overridden to keep this test fast: 50ms initial interval, 1.0 backoff
 * coefficient (no exponential growth), 5 max attempts.
 */
@SpringBootTest(
        webEnvironment = RANDOM_PORT,
        properties = {
            "sequeless.persistence.adapter=postgres",
            "sequeless.automation.adapter=temporal",
            "sequeless.expression.adapter=jexl",
            "sequeless.automation.relay.poll-interval-ms=50",
            "sequeless.automation.temporal.retry.initial-interval=50ms",
            "sequeless.automation.temporal.retry.backoff-coefficient=1.0",
            "sequeless.automation.temporal.retry.maximum-attempts=5"
        })
class TemporalAutomationEndToEndTest extends TemporalTestcontainersSupport {

    private static final Scope SCOPE = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);

    /** The task queue the application's Temporal worker polls, the default of {@code sequeless.automation.temporal}. */
    private static final String TASK_QUEUE = "sequeless-actions";

    private static final String TASK_TYPE_IRI = "https://sequeless.dev/ns/ref#Task";
    private static final String TITLE_PROPERTY_IRI = "https://sequeless.dev/ns/ref#title";
    private static final int ONTOLOGY_VERSION = 1;
    private static final String MACHINE_IRI = "https://sequeless.dev/ns/test#TestLifecycle";
    private static final String FROM_STATE_IRI = "https://sequeless.dev/ns/test#Draft";
    private static final String TO_STATE_IRI = "https://sequeless.dev/ns/test#Active";

    /**
     * Registers the test-only {@code @Primary} {@link AutomationSource} this class's rows resolve their
     * actions from. The reference ontology declares neither {@code webhookRetries} nor {@code
     * createIdempotent}, so the Jena source the application would otherwise use serves no actions for
     * them. This is the same {@code @Primary} override shape {@code AutomationEndToEndTest} uses for its
     * {@link java.time.Clock}. Spring Boot picks up this single nested {@code @TestConfiguration}
     * automatically.
     */
    @TestConfiguration
    static class AutomationSourceTestConfiguration {

        @Bean
        @Primary
        ServedAutomationSource servedAutomationSource() {
            return new ServedAutomationSource();
        }
    }

    /**
     * An {@link AutomationSource} that serves whatever automation the test last handed to {@link
     * #serve(Automation)}. Every row this class commits is stamped with {@link #ONTOLOGY_VERSION}, so the
     * automation served must carry that version too.
     */
    static final class ServedAutomationSource implements AutomationSource {

        private final AtomicReference<Automation> served =
                new AtomicReference<>(new Automation(new OntologyVersion(ONTOLOGY_VERSION), Map.of()));

        void serve(Automation automation) {
            served.set(automation);
        }

        @Override
        public Automation automation(TenantId tenantId) {
            return served.get();
        }
    }

    /**
     * Makes {@code resolveWebhookAction} throw for the one webhook whose URL ends in {@code /resolve-broke}, and
     * delegates every other call. It is ordered ahead of the host's failure-recording post-processor, so the failing
     * executor sits inside the host wrapper, as {@code ChangeEventFailureRecordIT} arranges for {@code onChange}.
     */
    @TestConfiguration(proxyBeanMethods = false)
    static class ResolveFailureConfiguration {

        @Bean
        static ResolveFailingPostProcessor resolveFailingPostProcessor() {
            return new ResolveFailingPostProcessor();
        }

        static final class ResolveFailingPostProcessor implements BeanPostProcessor, PriorityOrdered {

            @Override
            public int getOrder() {
                return Ordered.HIGHEST_PRECEDENCE;
            }

            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                if (bean instanceof ActionExecutor executor) {
                    return new ResolveFailingActionExecutor(executor);
                }
                return bean;
            }
        }

        static final class ResolveFailingActionExecutor implements ActionExecutor {

            private final ActionExecutor delegate;

            ResolveFailingActionExecutor(ActionExecutor delegate) {
                this.delegate = delegate;
            }

            @Override
            public void applyAction(Scope scope, StoreEventRow transitionFired, Action action, int actionIndex) {
                delegate.applyAction(scope, transitionFired, action, actionIndex);
            }

            @Override
            public ResolvedWebhookRequest resolveWebhookAction(
                    Scope scope, StoreEventRow transitionFired, WebhookAction action, int actionIndex) {
                if (action.url().endsWith("/resolve-broke")) {
                    throw new IllegalStateException("resolve broke");
                }
                return delegate.resolveWebhookAction(scope, transitionFired, action, actionIndex);
            }
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectStorePort objectStorePort;

    @Autowired
    private OutboxPort outboxPort;

    @Autowired
    private AutomationPort automationPort;

    @Autowired
    private ServedAutomationSource servedAutomationSource;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private WorkflowClient workflowClient;

    @Autowired
    private ObjectProvider<AutomationFailureRecorder> failureRecorders;

    private RestTestClient restTestClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private HttpServer webhookServer;

    @BeforeEach
    void setUp() {
        restTestClient = RestTestClient.bindToServer()
                .baseUrl("http://localhost:" + port)
                .build();
    }

    @AfterEach
    void stopWebhookServer() {
        if (webhookServer != null) {
            webhookServer.stop(0);
        }
    }

    @Test
    void webhookRetriesThreeTimesThenSucceedsAndMarksOutboxRowProcessed() throws IOException {
        AtomicInteger requestCount = new AtomicInteger();
        webhookServer = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        webhookServer.createContext("/hook", exchange -> {
            int count = requestCount.incrementAndGet();
            exchange.getRequestBody().readAllBytes();
            int status = count < 4 ? 500 : 200;
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        webhookServer.start();
        String webhookUrl = "http://localhost:" + webhookServer.getAddress().getPort() + "/hook";
        servedAutomationSource.serve(
                automation("webhookRetries", new WebhookAction(webhookUrl, "POST", Optional.of("delivered"))));

        BusinessObjectResponse project = createProject("Webhook retry project");
        BusinessObject existing =
                objectStorePort.find(SCOPE, new ObjectId(project.id())).orElseThrow();

        Update touch = touch(existing);
        OutboxEntry transitionFired = transitionFiredEntry(UUID.randomUUID(), existing, "webhookRetries");

        objectStorePort.commit(SCOPE, new ChangeSet(List.<Mutation>of(touch), List.of(transitionFired)));

        awaitRequestCount(requestCount, 4);
        assertThat(requestCount.get()).as("total webhook requests observed").isEqualTo(4);

        awaitOutboxDrained();
    }

    @Test
    void ingestingSameActionTwiceCreatesOnlyOneTask() {
        String uniqueTitle = "Idempotency Task " + UUID.randomUUID();
        servedAutomationSource.serve(automation(
                "createIdempotent",
                new CreateObjectAction(
                        TASK_TYPE_IRI,
                        List.of(new PropertyAssignment(
                                TITLE_PROPERTY_IRI, Optional.of(Value.text(uniqueTitle)), Optional.empty())))));

        BusinessObjectResponse project = createProject("Idempotency project");
        BusinessObject existing =
                objectStorePort.find(SCOPE, new ObjectId(project.id())).orElseThrow();

        Update touch = touch(existing);
        UUID entryId = UUID.randomUUID();
        OutboxEntry transitionFired = transitionFiredEntry(entryId, existing, "createIdempotent");

        objectStorePort.commit(SCOPE, new ChangeSet(List.<Mutation>of(touch), List.of(transitionFired)));

        // Simulates "the relay crashed between committing this row and finishing its ingest,
        // then re-ingested the identical row after restart": call ingest() directly, twice,
        // bypassing OutboxPort's own claim mechanism (already covered by T8's contract tests).
        TransitionFiredEvent fired =
                new TransitionFiredEvent(transitionFired.id(), transitionFired.payload(), transitionFired.occurredAt());
        automationPort.ingest(SCOPE, fired);
        automationPort.ingest(SCOPE, fired);

        awaitExactlyOneTaskTitled(uniqueTitle);
    }

    /**
     * Spec 17, section 9, case 1: a {@code TransitionFired} row whose stamp the activity refuses. The relay checks the same
     * stamp at ingest and refuses such a row there, before any workflow starts, so the port never sees that path. This test
     * starts the transition-action workflow directly, as the port would for a row that got past ingest. The activity refuses
     * the row as a non-retryable failure before any action runs; the workflow records it through the released port once, and
     * then fails.
     */
    @Test
    void aStampRefusedInTheActivityIsRecordedOnceAndTheWorkflowFails() {
        servedAutomationSource.serve(automation(
                "stampRefused", new WebhookAction("http://localhost:9/never-called", "POST", Optional.empty())));
        BusinessObjectResponse project = createProject("Stamp mismatch project");
        BusinessObject existing =
                objectStorePort.find(SCOPE, new ObjectId(project.id())).orElseThrow();
        UUID rowId = UUID.randomUUID();
        OutboxEntry transitionFired = transitionFiredEntry(rowId, existing, "stampRefused", 99);
        StoreEventRow row = new StoreEventRow(
                rowId, StoreEventRow.KIND_TRANSITION_FIRED, transitionFired.payload(), transitionFired.occurredAt());

        String workflowId = rowId + ":0";
        TransitionActionWorkflow workflow = workflowClient.newWorkflowStub(
                TransitionActionWorkflow.class,
                WorkflowOptions.newBuilder()
                        .setWorkflowId(workflowId)
                        .setTaskQueue(TASK_QUEUE)
                        .build());
        WorkflowClient.start(workflow::execute, row, 0);

        List<FailureRow> rows = awaitFailureRows(workflowId);
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).workflowType()).isEqualTo("TransitionActionWorkflow");
        assertThat(rows.get(0).cause())
                .isEqualTo("TransitionFiredStampMismatch: Automation is at ontology version " + ONTOLOGY_VERSION
                        + " but TransitionFired row " + rowId + " was written at version 99");
        assertWorkflowFailed(workflowId);
    }

    /**
     * Spec 17, section 9, case 2: a webhook delivery that never succeeds. The activity is retried until its retries are
     * used up, and only the final failure is recorded, once, before the workflow fails.
     */
    @Test
    void aWebhookThatNeverDeliversIsRecordedOnceAfterItsRetriesAndTheWorkflowFails() throws IOException {
        AtomicInteger requestCount = new AtomicInteger();
        webhookServer = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        webhookServer.createContext("/hook", exchange -> {
            requestCount.incrementAndGet();
            exchange.getRequestBody().readAllBytes();
            exchange.sendResponseHeaders(500, -1);
            exchange.close();
        });
        webhookServer.start();
        String webhookUrl = "http://localhost:" + webhookServer.getAddress().getPort() + "/hook";
        servedAutomationSource.serve(
                automation("webhookNeverDelivers", new WebhookAction(webhookUrl, "POST", Optional.of("never"))));
        BusinessObjectResponse project = createProject("Webhook never delivers project");
        BusinessObject existing =
                objectStorePort.find(SCOPE, new ObjectId(project.id())).orElseThrow();
        UUID rowId = UUID.randomUUID();
        OutboxEntry transitionFired = transitionFiredEntry(rowId, existing, "webhookNeverDelivers");

        objectStorePort.commit(SCOPE, new ChangeSet(List.<Mutation>of(touch(existing)), List.of(transitionFired)));

        String workflowId = rowId + ":0";
        List<FailureRow> rows = awaitFailureRows(workflowId);
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).workflowType()).isEqualTo("TransitionActionWorkflow");
        assertThat(rows.get(0).cause())
                .isEqualTo("org.sequeless.automation.temporal.WebhookActivityException: Webhook delivery to "
                        + webhookUrl + " received non-2xx status 500");
        assertThat(requestCount.get())
                .as("the record is written only after the activity's five attempts")
                .isEqualTo(5);
        assertWorkflowFailed(workflowId);
        awaitOutboxDrained();
    }

    /**
     * Spec 17, section 9, case 3: a final failure of {@code resolveWebhookAction}. The released workflow records it
     * through the port, once, and then fails. The host wrapper no longer records it, so the stored row is the port's.
     */
    @Test
    void aFinalResolveWebhookFailureIsRecordedOnceAndTheWorkflowFails() {
        servedAutomationSource.serve(automation(
                "resolveBroken", new WebhookAction("http://localhost:9/resolve-broke", "POST", Optional.empty())));
        BusinessObjectResponse project = createProject("Resolve failure project");
        BusinessObject existing =
                objectStorePort.find(SCOPE, new ObjectId(project.id())).orElseThrow();
        UUID rowId = UUID.randomUUID();
        OutboxEntry transitionFired = transitionFiredEntry(rowId, existing, "resolveBroken");

        objectStorePort.commit(SCOPE, new ChangeSet(List.<Mutation>of(touch(existing)), List.of(transitionFired)));

        String workflowId = rowId + ":0";
        List<FailureRow> rows = awaitFailureRows(workflowId);
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).workflowType()).isEqualTo("TransitionActionWorkflow");
        assertThat(rows.get(0).cause()).isEqualTo("java.lang.IllegalStateException: resolve broke");
        assertWorkflowFailed(workflowId);
        awaitOutboxDrained();
    }

    /**
     * The adapter's dedupe, through the real store insert: a second record for the same workflow id leaves the first row
     * and writes nothing else.
     */
    @Test
    void aRepeatRecordForTheSameWorkflowIdKeepsTheFirstRow() {
        String workflowId = "dedupe-" + UUID.randomUUID() + ":0";
        AutomationFailureRecorder recorder = failureRecorders.getObject();

        recorder.record(new org.sequeless.automation.api.AutomationFailure(
                SCOPE, workflowId, "TransitionActionWorkflow", null, "first cause"));
        recorder.record(new org.sequeless.automation.api.AutomationFailure(
                SCOPE, workflowId, "TransitionActionWorkflow", null, "second cause"));

        List<FailureRow> rows = rowsFor(workflowId);
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).cause()).isEqualTo("first cause");
    }

    /** Polls, bounded, until the failure record for {@code workflowId} exists, and returns its rows. */
    private List<FailureRow> awaitFailureRows(String workflowId) {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(20));
        List<FailureRow> rows = rowsFor(workflowId);
        while (rows.isEmpty() && Instant.now().isBefore(deadline)) {
            sleep(Duration.ofMillis(100));
            rows = rowsFor(workflowId);
        }
        return rows;
    }

    /** The workflow ended with a failure, so the record was followed by the workflow's failure, not a normal end. */
    private void assertWorkflowFailed(String workflowId) {
        WorkflowStub stub = workflowClient.newUntypedWorkflowStub(workflowId);
        assertThatThrownBy(() -> stub.getResult(30, TimeUnit.SECONDS, Void.class))
                .isInstanceOf(WorkflowFailedException.class);
    }

    private List<FailureRow> rowsFor(String workflowId) {
        return jdbcClient
                .sql("SELECT workflow_type, cause FROM sq_automation_failure WHERE workflow_id = :id")
                .param("id", workflowId)
                .query((rs, rowNum) -> new FailureRow(rs.getString("workflow_type"), rs.getString("cause")))
                .list();
    }

    private record FailureRow(String workflowType, String cause) {}

    private Update touch(BusinessObject existing) {
        Instant now = Instant.now();
        Audit audit = new Audit(
                existing.audit().createdAt(),
                existing.audit().createdBy(),
                now,
                SCOPE.principal().id());
        BusinessObject candidate = new BusinessObject(
                existing.id(),
                existing.type(),
                existing.tenant(),
                existing.version() + 1,
                existing.state(),
                existing.properties(),
                audit,
                false);
        return new Update(candidate, existing.version());
    }

    /** Serves {@code action} as the only action of {@code transitionName} in this class's automation. */
    private static Automation automation(String transitionName, Action action) {
        TransitionRef transition = new TransitionRef(MACHINE_IRI, FROM_STATE_IRI, transitionName);
        return new Automation(new OntologyVersion(ONTOLOGY_VERSION), Map.of(transition, List.of(action)));
    }

    /** A {@code TransitionFired} row carrying the keys {@code DefaultTransitionService} writes on one. */
    private static OutboxEntry transitionFiredEntry(UUID id, BusinessObject existing, String transitionName) {
        return transitionFiredEntry(id, existing, transitionName, ONTOLOGY_VERSION);
    }

    /** As above, with the ontology-version stamp given, so a test can write a row the automation must refuse. */
    private static OutboxEntry transitionFiredEntry(
            UUID id, BusinessObject existing, String transitionName, int stamp) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("objectId", existing.id().value().toString());
        payload.put("tenantId", SCOPE.tenantId().value());
        payload.put("principalId", SCOPE.principal().id());
        payload.put("transitionName", transitionName);
        payload.put("fromState", FROM_STATE_IRI);
        payload.put("toState", TO_STATE_IRI);
        payload.put("ontologyVersion", stamp);
        payload.put("machineIri", MACHINE_IRI);
        payload.put("typeIri", existing.type().iri());
        payload.put("self", Map.of());
        return new OutboxEntry(id, OutboxEntry.KIND_TRANSITION_FIRED, payload, Instant.now());
    }

    private void awaitRequestCount(AtomicInteger requestCount, int expected) {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(15));
        while (requestCount.get() < expected && Instant.now().isBefore(deadline)) {
            sleep(Duration.ofMillis(100));
        }
    }

    private void awaitOutboxDrained() {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(10));
        Optional<Boolean> claimed;
        do {
            claimed =
                    outboxPort.claimNext(Set.of(OutboxEntry.KIND_TRANSITION_FIRED), (tenantId, entry) -> Boolean.TRUE);
            if (claimed.isPresent()) {
                sleep(Duration.ofMillis(100));
            }
        } while (claimed.isPresent() && Instant.now().isBefore(deadline));
        assertThat(claimed)
                .as("no unprocessed TransitionFired outbox rows remain")
                .isEmpty();
    }

    private void awaitExactlyOneTaskTitled(String expectedTitle) {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(15));
        int matches = 0;
        while (Instant.now().isBefore(deadline)) {
            matches = countTasksTitled(expectedTitle);
            if (matches >= 1) {
                break;
            }
            sleep(Duration.ofMillis(200));
        }
        assertThat(matches)
                .as("exactly one Task titled '%s' exists", expectedTitle)
                .isEqualTo(1);

        // Give any redundant (would-be duplicate) ingest a moment to land, then confirm the
        // count never rises above one.
        sleep(Duration.ofSeconds(2));
        assertThat(countTasksTitled(expectedTitle))
                .as("no duplicate Task titled '%s' appeared", expectedTitle)
                .isEqualTo(1);
    }

    private int countTasksTitled(String expectedTitle) {
        JsonNode page = fetchAsJson("/api/objects/Task?page=0&size=200");
        int count = 0;
        for (JsonNode item : page.get("items")) {
            JsonNode title = item.get("properties").get("title");
            if (title != null && titleMatches(title, expectedTitle)) {
                count++;
            }
        }
        return count;
    }

    private static boolean titleMatches(JsonNode title, String expectedTitle) {
        if (title.isArray()) {
            for (JsonNode element : title) {
                if (element.asText().equals(expectedTitle)) {
                    return true;
                }
            }
            return false;
        }
        return title.asText().equals(expectedTitle);
    }

    private static void sleep(Duration duration) {
        try {
            Thread.sleep(duration.toMillis());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }
    }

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

    private JsonNode fetchAsJson(String uri) {
        byte[] responseBody = restTestClient
                .get()
                .uri(uri)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult()
                .getResponseBody();
        try {
            return objectMapper.readTree(responseBody);
        } catch (Exception exception) {
            throw new RuntimeException(exception);
        }
    }
}
