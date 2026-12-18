package org.sequeless.app.rest.jsonld;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * An IRI template of the API: the template string and one {@link Variable} per variable it names. Its one rendering,
 * {@link #toJsonLd()}, gives the {@code hydra:IriTemplate} value of an entry point key and the {@code hydra:search}
 * key of a collection, so the two cannot differ.
 *
 * <p>{@link #browse(String, JsonLdIris)} is the one builder of the Browse template. The entry point's {@code T.browse}
 * link and the {@code hydra:search} of every collection both call it, with the same type name and the same
 * {@link JsonLdIris}. Pure: no Spring, Jackson or Jena types.
 *
 * @param template the template, with the base IRI or the path prefix in front, for example {@code
 *     /api/objects/Task{?q,filter}}
 * @param variables the variables of the template, in the order the template names them
 */
public record IriTemplate(String template, List<Variable> variables) {

    /**
     * @param template the template, see the record
     * @param variables the variables, see the record; copied, so the template cannot change after it is built
     */
    public IriTemplate {
        variables = List.copyOf(variables);
    }

    /**
     * One variable of a template.
     *
     * @param name the variable name
     * @param required whether the caller must give the variable
     * @param comment the description of the variable, which a client reads as what the parameter asks for
     */
    public record Variable(String name, boolean required, String comment) {}

    /** The variables of the Browse template, in the order the template names them. */
    private static final List<Variable> BROWSE_VARIABLES = List.of(
            new Variable("q", false, "Optional. Text to search for."),
            new Variable("filter", false, "Optional. A filter expression."),
            new Variable("sort", false, "Optional. The sort order."),
            new Variable("page", false, "Optional. The page number."),
            new Variable("size", false, "Optional. The page size."),
            new Variable("expand", false, "Optional. Expand the listed relations."),
            new Variable(
                    "facets",
                    false,
                    "Optional. Comma-separated property names to count the objects of each value, for example state."));

    /** The query part of the Browse template, written from {@link #BROWSE_VARIABLES} so the two cannot differ. */
    private static final String BROWSE_QUERY =
            "{?" + BROWSE_VARIABLES.stream().map(Variable::name).collect(Collectors.joining(",")) + "}";

    /**
     * The Browse template of one type: {@code /objects/T{?q,filter,sort,page,size,expand,facets}}, with every variable
     * optional. The entry point and every collection build it with this method.
     *
     * @param type the type's short name, or its full IRI; the text after its last {@code #} or {@code /} is the short
     *     name the path carries, the same name the entry point uses, so a request by IRI gets the same template
     * @param iris the IRI builder of the request, which gives the template its base IRI or path prefix
     * @return the Browse template of the type
     */
    public static IriTemplate browse(String type, JsonLdIris iris) {
        String typeName = type.substring(Math.max(type.lastIndexOf('#'), type.lastIndexOf('/')) + 1);
        return new IriTemplate(iris.iri("/objects/" + typeName + BROWSE_QUERY), BROWSE_VARIABLES);
    }

    /**
     * Renders this template as the {@code hydra:IriTemplate} value of a JSON-LD body: the template, the basic
     * representation, and one {@code hydra:IriTemplateMapping} per variable in the order of {@link #variables()}. A
     * fresh map on every call.
     *
     * @return the JSON-LD map of this template
     */
    public Map<String, Object> toJsonLd() {
        Map<String, Object> rendered = new LinkedHashMap<>();
        rendered.put("@type", "hydra:IriTemplate");
        rendered.put("hydra:template", template);
        rendered.put("hydra:variableRepresentation", "hydra:BasicRepresentation");
        rendered.put(
                "hydra:mapping", variables.stream().map(IriTemplate::mapping).toList());
        return rendered;
    }

    private static Map<String, Object> mapping(Variable variable) {
        Map<String, Object> mapping = new LinkedHashMap<>();
        mapping.put("@type", "hydra:IriTemplateMapping");
        mapping.put("hydra:variable", variable.name());
        mapping.put("hydra:required", variable.required());
        mapping.put("rdfs:comment", variable.comment());
        return mapping;
    }
}
