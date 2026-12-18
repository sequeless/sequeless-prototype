package org.sequeless.app.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Reads the Hydra discovery documents the way a generic client does, for the end-to-end tests: the template and the
 * documented method of an operation, its request class and its description, and the expansion of a template into the
 * URL a client calls.
 *
 * <p>Each reader asserts what it finds, so a test that uses one fails when a document does not carry the operation.
 */
public final class DiscoveryDocuments {

    /** The path of the entry point document. */
    public static final String ENTRY_PATH = "/api/entrypoint";

    /** The path of the ApiDocumentation document. */
    public static final String DOC_PATH = "/api/doc";

    private static final String ENTRY_POINT = "api:EntryPoint";
    private static final ObjectMapper JSON = new ObjectMapper();

    private DiscoveryDocuments() {}

    /**
     * Fetches a discovery document and parses it.
     *
     * @param client the client bound to the running server
     * @param path the path of the document
     * @return the parsed document
     * @throws JsonProcessingException if the body is not JSON
     */
    public static JsonNode fetch(RestTestClient client, String path) throws JsonProcessingException {
        String body = client.get()
                .uri(path)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody(String.class)
                .returnResult()
                .getResponseBody();
        assertThat(body).isNotNull();
        return JSON.readTree(body);
    }

    /**
     * The template of an operation, as the entry point gives it.
     *
     * @param entry the entry point document
     * @param operation the api:name of the operation, for example {@code Project.fire.hold}
     * @return the {@code hydra:template} of the operation's link
     */
    public static String templateOf(JsonNode entry, String operation) {
        return entry.get("api:" + operation).get("hydra:template").asText();
    }

    /**
     * The method an operation documents in the ApiDocumentation.
     *
     * @param doc the ApiDocumentation document
     * @param operation the api:name of the operation
     * @return the {@code hydra:method}
     */
    public static String documentedMethod(JsonNode doc, String operation) {
        return operationOf(doc, operation).get("hydra:method").asText();
    }

    /**
     * The operation the ApiDocumentation documents for an api:name, which must be the name the operation carries.
     *
     * @param doc the ApiDocumentation document
     * @param operation the api:name of the operation
     * @return the documented operation, with its method, description and statuses
     */
    public static JsonNode operationOf(JsonNode doc, String operation) {
        for (JsonNode supported : classById(doc, ENTRY_POINT).get("hydra:supportedProperty")) {
            JsonNode property = supported.get("hydra:property");
            if (("api:" + operation).equals(property.get("@id").asText())) {
                JsonNode documented = property.get("hydra:supportedOperation").get(0);
                assertThat(documented.get("api:name").asText()).isEqualTo(operation);
                return documented;
            }
        }
        throw new AssertionError("No operation documented for api:" + operation);
    }

    /**
     * Asserts that a request class documents a property with the given api:name.
     *
     * @param doc the ApiDocumentation document
     * @param classId the compact id of the request class, for example {@code api:FireRequest}
     * @param apiName the api:name the class must carry
     */
    public static void assertRequestClassHasProperty(JsonNode doc, String classId, String apiName) {
        Set<String> names = new HashSet<>();
        for (JsonNode supported : classById(doc, classId).get("hydra:supportedProperty")) {
            names.add(supported.get("api:name").asText());
        }
        assertThat(names).as("api:name values of %s", classId).contains(apiName);
    }

    /**
     * Expands the template forms the operations use: simple {@code {name}} and form-style
     * {@code {?a,b}}. A variable with no value is left out of a query group. Fails if a placeholder
     * remains.
     *
     * @param template the template to expand
     * @param variables the value of each variable, which is URL-encoded
     * @return the expanded path
     */
    public static String expand(String template, Map<String, String> variables) {
        Matcher query = Pattern.compile("\\{\\?([A-Za-z0-9_,]+)\\}").matcher(template);
        StringBuilder expanded = new StringBuilder();
        while (query.find()) {
            List<String> pairs = new ArrayList<>();
            for (String name : query.group(1).split(",")) {
                if (variables.containsKey(name)) {
                    pairs.add(name + "=" + encode(variables.get(name)));
                }
            }
            String replacement = pairs.isEmpty() ? "" : "?" + String.join("&", pairs);
            query.appendReplacement(expanded, Matcher.quoteReplacement(replacement));
        }
        query.appendTail(expanded);
        String result = expanded.toString();
        for (Map.Entry<String, String> variable : variables.entrySet()) {
            result = result.replace("{" + variable.getKey() + "}", encode(variable.getValue()));
        }
        assertThat(result).as("expanded %s", template).doesNotContain("{");
        return result;
    }

    private static JsonNode classById(JsonNode doc, String id) {
        for (JsonNode cls : doc.get("hydra:supportedClass")) {
            if (id.equals(cls.get("@id").asText())) {
                return cls;
            }
        }
        throw new AssertionError("No supportedClass with @id " + id);
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
