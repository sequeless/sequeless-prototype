package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Serves the two discovery documents through {@link DiscoveryController} in standalone MockMvc, with a
 * stubbed {@link MetaModelService}. The base IRI and the base path are given to the controller and to the Link
 * interceptor; the request paths are the controller's own, since no servlet prefix applies in standalone mode.
 */
class DiscoveryControllerTest {

    private static final String NS = "https://sequeless.org/vocab/sq";
    private static final String TASK_IRI = NS + "#Task";
    private static final String PROJECT_IRI = NS + "#Project";
    private static final String JSON_LD = "application/ld+json";
    private static final String BASE_IRI = "https://api.example.org";
    private static final String API_DOCUMENTATION_REL = "http://www.w3.org/ns/hydra/core#apiDocumentation";

    private static final Schema SCHEMA = new Schema(
            new OntologyVersion(1),
            NS,
            Optional.empty(),
            Map.of(),
            List.of(
                    new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(), DisplayHints.none(), false),
                    new TypeDefinition(PROJECT_IRI, "Project", List.of(), List.of(), DisplayHints.none(), false)));

    private final ObjectMapper json = new ObjectMapper();
    private final ListAppender<ILoggingEvent> warnings = new ListAppender<>();
    private MetaModelService metaModel;
    private MockMvc mvc;
    private Logger logger;

    @BeforeEach
    void setUp() {
        metaModel = mock(MetaModelService.class);
        when(metaModel.schema(any())).thenReturn(SCHEMA);
        when(metaModel.behaviour(any())).thenReturn(new Behaviour(new OntologyVersion(1), Map.of(), Map.of()));
        mvc = mvcFor("");
        logger = (Logger) LoggerFactory.getLogger(DiscoveryController.class);
        warnings.start();
        logger.addAppender(warnings);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(warnings);
    }

    @Test
    void theEntryPointCarriesOneIriTemplatePerOperationWhenTheMetamodelIsReadable() throws Exception {
        Map<String, Object> entry = getJson("/entrypoint");

        assertThat(entry.get("@id")).isEqualTo("/api/entrypoint");
        assertThat(entry.get("@type")).isEqualTo(List.of("hydra:Resource", "api:EntryPoint"));
        assertThat(entry).containsKeys("api:Task.browse", "api:Task.edit", "api:Project.read");
        assertThat(warnings.list).isEmpty();
    }

    @Test
    void theEntryPointFallsBackToTheStaticDocumentWithAWarningWhenBehaviourThrows() throws Exception {
        failingBehaviour();

        Map<String, Object> entry = getJson("/entrypoint");

        assertThat(entry.keySet()).containsExactly("@context", "@id", "@type", "hydra:title", "hydra:apiDocumentation");
        assertThat(warnings.list).anyMatch(event -> event.getLevel() == Level.WARN);
    }

    @Test
    void theApiDocumentationHasTheOperationClassesWhenTheMetamodelIsReadable() throws Exception {
        List<String> ids = classIds(getJson("/doc"));

        assertThat(ids).contains("api:EntryPoint", "api:FireRequest", "api:Task.EditRequest", "api:Task.Properties");
        assertThat(warnings.list).isEmpty();
    }

    @Test
    void theApiDocumentationHasNoOperationClassesWithAWarningWhenBehaviourThrows() throws Exception {
        failingBehaviour();

        Map<String, Object> document = getJson("/doc");

        assertThat(classIds(document)).containsExactly(TASK_IRI, PROJECT_IRI);
        assertThat(warnings.list).anyMatch(event -> event.getLevel() == Level.WARN);
    }

    @Test
    void theDocumentsAndTheirTemplatesAreRelativeWhenTheBaseIriIsUnset() throws Exception {
        Map<String, Object> entry = getJson("/entrypoint");
        Map<String, Object> document = getJson("/doc");

        assertThat(map(entry.get("hydra:apiDocumentation")).get("@id")).isEqualTo("/api/doc");
        assertThat(map(document.get("hydra:entrypoint")).get("@id")).isEqualTo("/api/entrypoint");
        assertThat(templates(entry)).isNotEmpty().allMatch(template -> template.startsWith("/api/objects/"));
    }

    @Test
    void theDocumentsAndTheirTemplatesAreAbsoluteWhenTheBaseIriIsSet() throws Exception {
        mvc = mvcFor(BASE_IRI);

        Map<String, Object> entry = getJson("/entrypoint");
        Map<String, Object> document = getJson("/doc");

        assertThat(entry.get("@id")).isEqualTo(BASE_IRI + "/api/entrypoint");
        assertThat(map(entry.get("hydra:apiDocumentation")).get("@id")).isEqualTo(BASE_IRI + "/api/doc");
        assertThat(document.get("@id")).isEqualTo(BASE_IRI + "/api/doc");
        assertThat(map(document.get("hydra:entrypoint")).get("@id")).isEqualTo(BASE_IRI + "/api/entrypoint");
        assertThat(templates(entry)).isNotEmpty().allMatch(template -> template.startsWith(BASE_IRI + "/api/objects/"));
    }

    @Test
    void noRelativeIriRemainsInEitherDocumentWhenTheBaseIriIsSet() throws Exception {
        mvc = mvcFor(BASE_IRI);

        List<String> values = new ArrayList<>();
        collectStrings(getJson("/entrypoint"), values);
        collectStrings(getJson("/doc"), values);

        assertThat(values).anyMatch(value -> value.startsWith(BASE_IRI)).noneMatch(value -> value.startsWith("/"));
    }

    @Test
    void theFallbackDocumentsStillCarryAbsoluteIrisWhenTheBaseIriIsSet() throws Exception {
        mvc = mvcFor(BASE_IRI);
        failingBehaviour();

        Map<String, Object> entry = getJson("/entrypoint");
        Map<String, Object> document = getJson("/doc");

        assertThat(entry.get("@id")).isEqualTo(BASE_IRI + "/api/entrypoint");
        assertThat(map(entry.get("hydra:apiDocumentation")).get("@id")).isEqualTo(BASE_IRI + "/api/doc");
        assertThat(document.get("@id")).isEqualTo(BASE_IRI + "/api/doc");
        assertThat(map(document.get("hydra:entrypoint")).get("@id")).isEqualTo(BASE_IRI + "/api/entrypoint");
    }

    @Test
    void theLinkHeaderTargetIsRelativeWhenTheBaseIriIsUnset() throws Exception {
        mvc.perform(get("/entrypoint").accept(JSON_LD))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.LINK, "</api/doc>; rel=\"" + API_DOCUMENTATION_REL + "\""));
    }

    @Test
    void theLinkHeaderTargetIsAbsoluteWhenTheBaseIriIsSet() throws Exception {
        mvc = mvcFor(BASE_IRI);

        mvc.perform(get("/entrypoint").accept(JSON_LD))
                .andExpect(status().isOk())
                .andExpect(header().string(
                                HttpHeaders.LINK, "<" + BASE_IRI + "/api/doc>; rel=\"" + API_DOCUMENTATION_REL + "\""));
    }

    private void failingBehaviour() {
        when(metaModel.behaviour(any())).thenThrow(new IllegalStateException("The state machines are unavailable."));
    }

    /** A MockMvc with the controller and the Link interceptor, given the same base IRI and the base path /api. */
    private MockMvc mvcFor(String baseIri) {
        return MockMvcBuilders.standaloneSetup(new DiscoveryController(metaModel, baseIri, "/api"))
                .addInterceptors(new ApiDocumentationLinkInterceptor(baseIri, "/api"))
                .build();
    }

    private Map<String, Object> getJson(String path) throws Exception {
        MvcResult result = mvc.perform(get(path).accept(JSON_LD))
                .andExpect(status().isOk())
                .andReturn();
        return json.readValue(result.getResponse().getContentAsString(), new TypeReference<>() {});
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return (Map<String, Object>) value;
    }

    /** The {@code hydra:template} of every operation link in an entry point. */
    private static List<String> templates(Map<String, Object> entry) {
        return entry.entrySet().stream()
                .filter(field -> field.getKey().startsWith("api:"))
                .map(field -> (String) map(field.getValue()).get("hydra:template"))
                .toList();
    }

    /** Collects every string value of a parsed JSON-LD tree, at any depth. Keys are not collected. */
    private static void collectStrings(Object node, List<String> into) {
        if (node instanceof String text) {
            into.add(text);
        } else if (node instanceof Map<?, ?> object) {
            object.values().forEach(value -> collectStrings(value, into));
        } else if (node instanceof List<?> array) {
            array.forEach(item -> collectStrings(item, into));
        }
    }

    @SuppressWarnings("unchecked")
    private static List<String> classIds(Map<String, Object> document) {
        return ((List<Map<String, Object>>) document.get("hydra:supportedClass"))
                .stream().map(cls -> (String) cls.get("@id")).toList();
    }
}
