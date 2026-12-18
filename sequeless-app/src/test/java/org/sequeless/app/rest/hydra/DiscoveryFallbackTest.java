package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.DefaultMetaModelService;
import org.sequeless.ontology.api.OntologyAdministration;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.spi.AutomationSource;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.spi.BehaviourSource;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.ontology.schema.spi.SchemaSource;
import org.sequeless.store.api.AccessDecision;
import org.sequeless.store.api.Operation;
import org.sequeless.store.spi.AuthorizationPort;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Serves the discovery documents through {@link DiscoveryController} over the real {@link DefaultMetaModelService},
 * so each fault is a real failure of one collaborator: the schema source (the metamodel), the behaviour source (the
 * Behaviour) or the authorization port (the BROWSE check). The ports are hand-written, as in the admin tests.
 *
 * <p>The schema has a {@code Task} with a relationship to a {@code Project}. A caller who may browse only the
 * {@code Task} must not see the {@code Project} anywhere in either document, not even as a range.
 */
class DiscoveryFallbackTest {

    private static final String NS = "https://sequeless.org/vocab/sq";
    private static final String TASK_IRI = NS + "#Task";
    private static final String PROJECT_IRI = NS + "#Project";
    private static final String PARENT_IRI = NS + "#parent";
    private static final String JSON_LD = "application/ld+json";

    private static final RelationshipDefinition PARENT = new RelationshipDefinition(
            PARENT_IRI,
            "Parent",
            Cardinality.optional(),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            PROJECT_IRI,
            Optional.empty(),
            false);
    private static final TypeDefinition TASK =
            new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(PARENT), DisplayHints.none(), false);
    private static final TypeDefinition PROJECT =
            new TypeDefinition(PROJECT_IRI, "Project", List.of(), List.of(), DisplayHints.none(), false);
    private static final Schema SCHEMA =
            new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(TASK, PROJECT));
    private static final Behaviour BEHAVIOUR = new Behaviour(new OntologyVersion(1), Map.of(), Map.of());

    private final ObjectMapper mapper = new ObjectMapper();
    private final ListAppender<ILoggingEvent> warnings = new ListAppender<>();
    private Logger logger;

    @BeforeEach
    void setUp() {
        logger = (Logger) LoggerFactory.getLogger(DiscoveryController.class);
        warnings.start();
        logger.addAppender(warnings);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(warnings);
    }

    // --- faults: 200, the static document, no-store, one warning per request ---

    @Test
    void aFailingMetamodelReadServesTheStaticDocumentsAsAFault() throws Exception {
        assertServedAsFault(mvcFor(failingSchema(), behaviours(), permitAll()));
    }

    @Test
    void aFailingBehaviourReadServesTheStaticDocumentsAsAFault() throws Exception {
        assertServedAsFault(mvcFor(schemas(), failingBehaviour(), permitAll()));
    }

    @Test
    void aFailingBrowseCheckServesTheStaticDocumentsAsAFault() throws Exception {
        assertServedAsFault(mvcFor(schemas(), behaviours(), failingBrowseCheck()));
    }

    // --- authorisation: a caller with no BROWSE gets the static document, not a fault ---

    @Test
    void aCallerWithNoBrowseGetsTheStaticDocumentsWithoutTheFaultHeader() throws Exception {
        MockMvc mvc = mvcFor(schemas(), behaviours(), denyAll());

        assertServedAsStatic(mvc);
    }

    @Test
    void aCallerDeniedBrowseOnEveryTypeGetsTheStaticDocumentsWithoutTheFaultHeader() throws Exception {
        MockMvc mvc = mvcFor(schemas(), behaviours(), browseOnEverythingButNoType());

        assertServedAsStatic(mvc);
    }

    @Test
    void aCallerWithBrowseOnOneTypeSeesOnlyThatType() throws Exception {
        MockMvc mvc = mvcFor(schemas(), behaviours(), browseOnTaskOnly());

        MvcResult entryResult = fetch(mvc, "/entrypoint");
        MvcResult docResult = fetch(mvc, "/doc");
        Map<String, Object> entry = json(entryResult);
        Map<String, Object> document = json(docResult);

        assertThat(entry).containsKeys("api:Task.browse", "api:Task.read");
        assertThat(entry.keySet()).noneMatch(key -> key.startsWith("api:Project."));
        assertThat(classIds(document)).contains(TASK_IRI, "api:Task.Properties");
        assertThat(classIds(document)).doesNotContain(PROJECT_IRI, "api:Project.Properties");
        assertThat(entryResult.getResponse().getContentAsString()).doesNotContain("Project");
        assertThat(docResult.getResponse().getContentAsString()).doesNotContain("Project");
        assertThat(entryResult.getResponse().getHeader(HttpHeaders.CACHE_CONTROL))
                .isEqualTo("private");
        assertThat(warnings.list).isEmpty();
    }

    @Test
    void aCallerWhoMayBrowseEveryTypeSeesBothTypes() throws Exception {
        MockMvc mvc = mvcFor(schemas(), behaviours(), permitAll());

        MvcResult entryResult = fetch(mvc, "/entrypoint");
        MvcResult docResult = fetch(mvc, "/doc");

        assertThat(json(entryResult)).containsKeys("api:Project.browse");
        assertThat(classIds(json(docResult))).contains(TASK_IRI, PROJECT_IRI);
        assertThat(entryResult.getResponse().getContentAsString()).contains("Project");
    }

    // --- helpers ---

    /** Serves both documents through a fault, and checks that each is the static document with one warning. */
    private void assertServedAsFault(MockMvc mvc) throws Exception {
        assertStaticEntryPoint(json(faultFetch(mvc, "/entrypoint")));
        assertStaticApiDocumentation(json(faultFetch(mvc, "/doc")));
    }

    /** Serves both documents for a caller with no browsable type: the static document, with no warning. */
    private void assertServedAsStatic(MockMvc mvc) throws Exception {
        MvcResult entry = fetch(mvc, "/entrypoint");
        MvcResult doc = fetch(mvc, "/doc");

        assertStaticEntryPoint(json(entry));
        assertStaticApiDocumentation(json(doc));
        assertThat(entry.getResponse().getHeader(HttpHeaders.CACHE_CONTROL)).isEqualTo("private");
        assertThat(entry.getResponse().getHeader(HttpHeaders.VARY)).isEqualTo("Authorization");
        assertThat(doc.getResponse().getHeader(HttpHeaders.CACHE_CONTROL)).isEqualTo("private");
        assertThat(warnings.list).isEmpty();
    }

    /** Fetches one document that is expected to be a fault: no ETag, {@code no-store}, and exactly one warning. */
    private MvcResult faultFetch(MockMvc mvc, String path) throws Exception {
        warnings.list.clear();
        MvcResult result = fetch(mvc, path);

        assertThat(result.getResponse().getHeader(HttpHeaders.CACHE_CONTROL)).isEqualTo("no-store");
        assertThat(result.getResponse().getHeader(HttpHeaders.ETAG)).isNull();
        assertThat(warnings.list).hasSize(1).allMatch(event -> event.getLevel() == Level.WARN);
        return result;
    }

    private static void assertStaticEntryPoint(Map<String, Object> entry) {
        assertThat(entry.keySet()).containsExactly("@context", "@id", "@type", "hydra:title", "hydra:apiDocumentation");
    }

    private static void assertStaticApiDocumentation(Map<String, Object> document) {
        assertThat(document.keySet())
                .containsExactly("@context", "@id", "@type", "hydra:title", "hydra:entrypoint", "hydra:supportedClass");
        assertThat(document.get("hydra:supportedClass")).isEqualTo(List.of());
    }

    private MvcResult fetch(MockMvc mvc, String path) throws Exception {
        return mvc.perform(get(path).accept(JSON_LD)).andExpect(status().isOk()).andReturn();
    }

    private Map<String, Object> json(MvcResult result) throws Exception {
        return mapper.readValue(result.getResponse().getContentAsString(), new TypeReference<>() {});
    }

    @SuppressWarnings("unchecked")
    private static List<String> classIds(Map<String, Object> document) {
        return ((List<Map<String, Object>>) document.get("hydra:supportedClass"))
                .stream().map(cls -> (String) cls.get("@id")).toList();
    }

    private static MockMvc mvcFor(SchemaSource schemas, BehaviourSource behaviours, AuthorizationPort port) {
        DefaultMetaModelService metaModel =
                new DefaultMetaModelService(schemas, behaviours, mock(OntologyAdministration.class), port);
        return MockMvcBuilders.standaloneSetup(new DiscoveryController(metaModel, noSideEffects(), "", "/api"))
                .build();
    }

    /** An automation with no Side effects, so no fire link describes an outbound action. */
    private static AutomationSource noSideEffects() {
        return tenant -> new Automation(new OntologyVersion(1), Map.of());
    }

    private static SchemaSource schemas() {
        return tenant -> SCHEMA;
    }

    private static SchemaSource failingSchema() {
        return tenant -> {
            throw new IllegalStateException("The schema cannot be read.");
        };
    }

    private static BehaviourSource behaviours() {
        return tenant -> BEHAVIOUR;
    }

    private static BehaviourSource failingBehaviour() {
        return tenant -> {
            throw new IllegalStateException("The state machines cannot be read.");
        };
    }

    private static AuthorizationPort permitAll() {
        return (scope, operation, resource) -> AccessDecision.permit("ok");
    }

    private static AuthorizationPort denyAll() {
        return (scope, operation, resource) -> AccessDecision.deny("nope");
    }

    /** Permits BROWSE on the schema as a whole, and denies it on every type. */
    private static AuthorizationPort browseOnEverythingButNoType() {
        return (scope, operation, resource) ->
                operation == Operation.BROWSE && resource.equals(AuthorizationPort.EVERYTHING)
                        ? AccessDecision.permit("ok")
                        : AccessDecision.deny("nope");
    }

    /** Permits BROWSE on the schema and on {@code Task}, and denies it on {@code Project}. */
    private static AuthorizationPort browseOnTaskOnly() {
        return (scope, operation, resource) -> operation == Operation.BROWSE
                        && (resource.equals(AuthorizationPort.EVERYTHING) || resource.equals(TASK_IRI))
                ? AccessDecision.permit("ok")
                : AccessDecision.deny("nope");
    }

    /** Permits BROWSE on the schema as a whole, and fails on every type's BROWSE check. */
    private static AuthorizationPort failingBrowseCheck() {
        return (scope, operation, resource) -> {
            if (resource.equals(AuthorizationPort.EVERYTHING)) {
                return AccessDecision.permit("ok");
            }
            throw new IllegalStateException("The BROWSE check cannot be made.");
        };
    }
}
