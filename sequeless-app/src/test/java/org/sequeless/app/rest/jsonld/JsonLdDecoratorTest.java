package org.sequeless.app.rest.jsonld;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class JsonLdDecoratorTest {

    private static final String ID = "3f6b2c1e-5a47-4e0b-9c52-8d1f0e7a6b11";
    private static final String OWNER_ID = "9a0d7c34-1b2e-4f6a-8c55-02e4b7d1a933";
    private static final String PROJECT_IRI = "https://sequeless.org/ns/ref#Project";

    @Test
    void objectIdUsesBaseIriWhenSet() {
        JsonLdDecorator decorator = JsonLdDecorator.linked(new JsonLdIris("https://example.org/", "", "/api"));

        assertThat(decorator.object(project()).get("@id")).isEqualTo("https://example.org/api/objects/Project/" + ID);
    }

    @Test
    void objectIdIsRelativeWhenBaseIriUnset() {
        JsonLdDecorator decorator = JsonLdDecorator.linked(new JsonLdIris("", "", "/api"));

        assertThat(decorator.object(project()).get("@id")).isEqualTo("/api/objects/Project/" + ID);
    }

    @Test
    void contextPathIsIncludedInIds() {
        JsonLdDecorator decorator = JsonLdDecorator.linked(new JsonLdIris("https://example.org", "/sq", "/api"));

        assertThat(decorator.object(project()).get("@id"))
                .isEqualTo("https://example.org/sq/api/objects/Project/" + ID);
    }

    @Test
    void blankBasePathGivesRootRelativeIds() {
        JsonLdDecorator decorator = JsonLdDecorator.linked(new JsonLdIris(null, "", "  "));

        assertThat(decorator.object(project()).get("@id")).isEqualTo("/objects/Project/" + ID);
    }

    @Test
    void referencesEntriesGetAtId() {
        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).object(project());

        Map<String, Object> owner = asMap(asMap(decorated.get("references")).get("owner"));
        assertThat(owner.keySet()).startsWith("@id");
        assertThat(owner.get("@id")).isEqualTo("/api/objects/Person/" + OWNER_ID);
    }

    @Test
    void repeatableReferencesGetAtIdEach() {
        Map<String, Object> project = project();
        Map<String, Object> first = reference("Task", "11111111-0000-0000-0000-000000000001");
        Map<String, Object> second = reference("Task", "11111111-0000-0000-0000-000000000002");
        project.put("references", Map.of("hasTask", List.of(first, second)));

        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).object(project);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> tasks =
                (List<Map<String, Object>>) asMap(decorated.get("references")).get("hasTask");
        assertThat(tasks).hasSize(2);
        assertThat(tasks.get(0).get("@id")).isEqualTo("/api/objects/Task/11111111-0000-0000-0000-000000000001");
        assertThat(tasks.get(1).get("@id")).isEqualTo("/api/objects/Task/11111111-0000-0000-0000-000000000002");
    }

    @Test
    void pageGetsInlineContextAndCollectionType() {
        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).page(page(project()), "Project");

        assertThat(asMap(decorated.get("@context"))).containsKeys("hydra", "api", "items", "facets");
        assertThat(decorated.get("@id")).isEqualTo("/api/objects/Project");
        assertThat(decorated.get("@type")).isEqualTo("hydra:Collection");
        assertThat(decorated.keySet()).containsExactly("@context", "@id", "@type", "items", "page", "hydra:search");
    }

    @Test
    void pageItemsAreDecoratedAsObjects() {
        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).page(page(project()), "Project");

        Map<String, Object> item = asMap(asList(decorated.get("items")).get(0));
        assertThat(item.get("@id")).isEqualTo("/api/objects/Project/" + ID);
        assertThat(item.get("@type")).isEqualTo(PROJECT_IRI);
    }

    @Test
    void collectionCarriesTheBrowseTemplateAsHydraSearch() {
        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).page(page(project()), "Project");
        Map<String, Object> search = asMap(decorated.get("hydra:search"));

        assertThat(search.get("@type")).isEqualTo("hydra:IriTemplate");
        assertThat(search.get("hydra:template"))
                .isEqualTo("/api/objects/Project{?q,filter,sort,page,size,expand,facets}");
        assertThat(search.get("hydra:variableRepresentation")).isEqualTo("hydra:BasicRepresentation");
        List<Map<String, Object>> mappings = asList(search.get("hydra:mapping")).stream()
                .map(JsonLdDecoratorTest::asMap)
                .toList();
        assertThat(mappings)
                .extracting(mapping -> mapping.get("hydra:variable"))
                .containsExactly("q", "filter", "sort", "page", "size", "expand", "facets");
        assertThat(mappings.get(6).get("hydra:required")).isEqualTo(false);
        assertThat((String) mappings.get(6).get("rdfs:comment")).startsWith("Optional. Comma-separated");
        assertThat(asMap(decorated.get("@context"))).containsKey("rdfs");
    }

    @Test
    void collectionSearchOfAnIriRequestIsTheShortNameTemplate() {
        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).page(page(project()), PROJECT_IRI);

        assertThat(asMap(decorated.get("hydra:search")).get("hydra:template"))
                .isEqualTo("/api/objects/Project{?q,filter,sort,page,size,expand,facets}");
    }

    @Test
    void collectionSearchIsTheSharedBrowseTemplateWithTheBaseIri() {
        JsonLdIris iris = new JsonLdIris("https://example.org", "/sq", "/api");

        Map<String, Object> decorated = JsonLdDecorator.linked(iris).page(page(project()), "Project");

        assertThat(decorated.get("hydra:search"))
                .isEqualTo(IriTemplate.browse("Project", iris).toJsonLd());
    }

    @Test
    void typeDetailGetsInlineContextAndType() {
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("iri", PROJECT_IRI);
        detail.put("name", "Project");

        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).type(detail);

        assertThat(asMap(decorated.get("@context")).get("@vocab")).isEqualTo("https://sequeless.org/ns/api#");
        assertThat(asMap(decorated.get("@context")).get("iri")).isEqualTo("@id");
        assertThat(decorated.get("@type")).isEqualTo("api:Type");
        assertThat(decorated.get("iri")).isEqualTo(PROJECT_IRI);
    }

    @Test
    void inlineModeEmbedsTypeContextInsteadOfUrl() {
        Map<String, Object> typeContext = Map.of("@version", 1.1, "api", "https://sequeless.org/ns/api#");
        JsonLdDecorator decorator = JsonLdDecorator.inline(new JsonLdIris("", "", "/api"), name -> typeContext);

        Map<String, Object> decorated = decorator.object(project());

        assertThat(decorated.get("@context")).isEqualTo(typeContext);
    }

    @Test
    void noContextUrlSurvivesInlineMode() {
        JsonLdDecorator decorator =
                JsonLdDecorator.inline(new JsonLdIris("", "", "/api"), name -> Map.of("@version", 1.1));

        Map<String, Object> decorated = decorator.page(page(project()), "Project");

        assertThat(asMap(decorated.get("@context"))).containsKey("hydra");
        assertThat(asList(decorated.get("items")).stream()
                        .map(item -> asMap(item).get("@context")))
                .allSatisfy(context -> assertThat(context).isInstanceOf(Map.class));
        assertThat(JsonLdDecorator.inline(new JsonLdIris("", "", "/api"), name -> Map.of())
                        .object(project())
                        .get("@context"))
                .isNotInstanceOf(String.class);
    }

    @Test
    void existingKeysAndOrderAreKept() {
        Map<String, Object> project = project();
        List<String> before = List.copyOf(project.keySet());

        Map<String, Object> decorated =
                JsonLdDecorator.linked(new JsonLdIris("", "", "/api")).object(project);

        List<String> expected = new ArrayList<>(List.of("@context", "@id", "@type"));
        expected.addAll(before);
        assertThat(List.copyOf(decorated.keySet())).containsExactlyElementsOf(expected);
        assertThat(decorated.get("properties")).isEqualTo(project.get("properties"));
        assertThat(decorated.get("version")).isEqualTo(3L);
    }

    private static Map<String, Object> project() {
        Map<String, Object> project = new LinkedHashMap<>();
        project.put("id", ID);
        project.put("type", "Project");
        project.put("typeIri", PROJECT_IRI);
        project.put("version", 3L);
        project.put("state", "Active");
        project.put("properties", Map.of("title", "Alpha"));
        project.put("references", Map.of("owner", reference("Person", OWNER_ID)));
        project.put("audit", Map.of("createdBy", "anonymous"));
        return project;
    }

    private static Map<String, Object> reference(String type, String id) {
        Map<String, Object> reference = new LinkedHashMap<>();
        reference.put("id", id);
        reference.put("type", type);
        reference.put("label", "Ann");
        return reference;
    }

    private static Map<String, Object> page(Map<String, Object> item) {
        Map<String, Object> page = new LinkedHashMap<>();
        page.put("items", List.of(item));
        page.put("page", 0);
        return page;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }

    @SuppressWarnings("unchecked")
    private static List<Object> asList(Object value) {
        return (List<Object>) value;
    }
}
