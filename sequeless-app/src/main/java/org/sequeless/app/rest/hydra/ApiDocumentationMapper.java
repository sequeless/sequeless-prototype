package org.sequeless.app.rest.hydra;

import java.util.LinkedHashMap;
import java.util.Map;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Maps the released {@link Schema} onto the two Hydra discovery documents, as plain maps in the
 * JSON-LD shape that the controller serialises. Pure: no Spring, Jackson or Jena types.
 *
 * <p>Each call builds fresh maps, so a caller may not share or mutate one document's state through
 * another's.
 */
final class ApiDocumentationMapper {

    private static final String TITLE = "Sequeless API";

    private ApiDocumentationMapper() {}

    /**
     * @param schema the schema whose types become the {@code hydra:supportedClass} entries, in
     *     {@link Schema#types()} order; must not be {@code null}
     * @param docPath the {@code @id} of the ApiDocumentation document
     * @param entryPath the {@code hydra:entrypoint} the document links to
     * @return the ApiDocumentation document, keys in the order the discovery contract defines
     */
    static Map<String, Object> apiDocumentation(Schema schema, String docPath, String entryPath) {
        Map<String, Object> document = new LinkedHashMap<>();
        document.put("@context", context());
        document.put("@id", docPath);
        document.put("@type", "hydra:ApiDocumentation");
        document.put("hydra:title", TITLE);
        document.put("hydra:entrypoint", reference(entryPath));
        document.put(
                "hydra:supportedClass",
                schema.types().stream().map(ApiDocumentationMapper::toClass).toList());
        return document;
    }

    /**
     * @param entryPath the {@code @id} of the entrypoint document
     * @param docPath the ApiDocumentation the entrypoint links to
     * @return the entrypoint document, keys in the order the discovery contract defines
     */
    static Map<String, Object> entryPoint(String entryPath, String docPath) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("@context", context());
        entry.put("@id", entryPath);
        entry.put("@type", "hydra:Resource");
        entry.put("hydra:title", TITLE);
        entry.put("hydra:apiDocumentation", reference(docPath));
        return entry;
    }

    /** The JSON-LD prefix map shared by both documents. A fresh map on every call. */
    private static Map<String, Object> context() {
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("hydra", "http://www.w3.org/ns/hydra/core#");
        context.put("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        context.put("rdfs", "http://www.w3.org/2000/01/rdf-schema#");
        context.put("xsd", "http://www.w3.org/2001/XMLSchema#");
        return context;
    }

    private static Map<String, Object> toClass(TypeDefinition type) {
        Map<String, Object> cls = new LinkedHashMap<>();
        cls.put("@id", type.iri());
        cls.put("@type", "hydra:Class");
        cls.put("hydra:title", type.label());
        if (!type.superTypes().isEmpty()) {
            cls.put(
                    "rdfs:subClassOf",
                    type.superTypes().stream()
                            .map(ApiDocumentationMapper::reference)
                            .toList());
        }
        cls.put(
                "hydra:supportedProperty",
                type.properties().stream()
                        .map(ApiDocumentationMapper::toSupportedProperty)
                        .toList());
        return cls;
    }

    private static Map<String, Object> toSupportedProperty(PropertyDefinition property) {
        Map<String, Object> supported = new LinkedHashMap<>();
        supported.put("@type", "hydra:SupportedProperty");
        supported.put("hydra:title", property.label());
        supported.put("hydra:property", toProperty(property));
        if (property.cardinality().min() > 0) {
            supported.put("hydra:required", true);
        }
        supported.put("hydra:writable", !property.readOnly());
        return supported;
    }

    /**
     * Renders the {@code hydra:property} object for one property, an exhaustive {@code switch} over
     * the sealed {@link PropertyDefinition} hierarchy with no {@code default} branch, so a third
     * permitted kind would fail this compilation unit rather than fall through unmapped.
     */
    private static Map<String, Object> toProperty(PropertyDefinition property) {
        return switch (property) {
            case AttributeDefinition attribute -> attributeProperty(attribute);
            case RelationshipDefinition relationship -> relationshipProperty(relationship);
        };
    }

    private static Map<String, Object> attributeProperty(AttributeDefinition attribute) {
        Map<String, Object> property = new LinkedHashMap<>();
        property.put("@id", attribute.iri());
        property.put("@type", "rdf:Property");
        property.put("rdfs:range", reference(attribute.datatype().xsdIri()));
        return property;
    }

    private static Map<String, Object> relationshipProperty(RelationshipDefinition relationship) {
        Map<String, Object> property = new LinkedHashMap<>();
        property.put("@id", relationship.iri());
        property.put("@type", "hydra:Link");
        property.put("rdfs:range", reference(relationship.targetTypeIri()));
        return property;
    }

    private static Map<String, Object> reference(String iri) {
        return Map.of("@id", iri);
    }
}
