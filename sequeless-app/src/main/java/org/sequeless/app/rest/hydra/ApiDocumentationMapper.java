package org.sequeless.app.rest.hydra;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.sequeless.app.rest.hydra.EntryPointLinks.OperationLink;
import org.sequeless.app.rest.hydra.EntryPointLinks.Status;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Maps the browsable types and the operation links onto the two Hydra discovery documents,
 * as plain maps in the JSON-LD shape that the controller serialises. Pure: no Spring, Jackson or Jena
 * types.
 *
 * <p>The operation links are passed as an {@link Optional}. {@link Optional#empty()} is the static document:
 * it carries no operations (no {@code api:name}, no {@code api:EntryPoint}, no request classes) and no type
 * classes, whatever types are passed with it. The controller uses it when the caller may browse no type, and
 * when the metamodel cannot be read. {@link Optional#of} with an empty list is the normal document with zero
 * operations.
 *
 * <p>Each call builds fresh maps, so a caller may not share or mutate one document's state through
 * another's.
 */
final class ApiDocumentationMapper {

    private static final String TITLE = "Sequeless API";
    private static final String API_NS = "https://sequeless.dev/ns/api#";
    private static final String API_ENTRY_POINT = "api:EntryPoint";
    private static final String FIRE_REQUEST = "api:FireRequest";

    private ApiDocumentationMapper() {}

    /**
     * @param types the types whose classes become the {@code hydra:supportedClass} entries, in the order given; the
     *     caller passes only the types the reader may browse; must not be {@code null}
     * @param docPath the {@code @id} of the ApiDocumentation document
     * @param entryPath the {@code hydra:entrypoint} the document links to
     * @param operations the operation links, or {@link Optional#empty()} for the static document, which has no type
     *     classes whatever {@code types} holds
     * @return the ApiDocumentation document, keys in the order the discovery contract defines
     */
    static Map<String, Object> apiDocumentation(
            List<TypeDefinition> types, String docPath, String entryPath, Optional<List<OperationLink>> operations) {
        Map<String, Object> document = new LinkedHashMap<>();
        document.put("@context", context());
        document.put("@id", docPath);
        document.put("@type", "hydra:ApiDocumentation");
        document.put("hydra:title", TITLE);
        document.put("hydra:entrypoint", reference(entryPath));
        document.put("hydra:supportedClass", supportedClasses(types, operations));
        return document;
    }

    /**
     * @param entryPath the {@code @id} of the entrypoint document
     * @param docPath the ApiDocumentation the entrypoint links to
     * @param operations the operation links, one {@code hydra:IriTemplate} key each, or
     *     {@link Optional#empty()} for the static fallback with no links
     * @return the entrypoint document, keys in the order the discovery contract defines
     */
    static Map<String, Object> entryPoint(String entryPath, String docPath, Optional<List<OperationLink>> operations) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("@context", context());
        entry.put("@id", entryPath);
        entry.put("@type", List.of("hydra:Resource", API_ENTRY_POINT));
        entry.put("hydra:title", TITLE);
        entry.put("hydra:apiDocumentation", reference(docPath));
        operations.ifPresent(links -> links.forEach(
                link -> entry.put("api:" + link.name(), link.iriTemplate().toJsonLd())));
        return entry;
    }

    /** The JSON-LD prefix map shared by both documents, with {@code api} last. A fresh map on every call. */
    private static Map<String, Object> context() {
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("hydra", "http://www.w3.org/ns/hydra/core#");
        context.put("rdf", "http://www.w3.org/1999/02/22-rdf-syntax-ns#");
        context.put("rdfs", "http://www.w3.org/2000/01/rdf-schema#");
        context.put("xsd", "http://www.w3.org/2001/XMLSchema#");
        context.put("api", API_NS);
        return context;
    }

    private static List<Map<String, Object>> supportedClasses(
            List<TypeDefinition> types, Optional<List<OperationLink>> operations) {
        if (operations.isEmpty()) {
            return List.of();
        }
        List<Map<String, Object>> classes = new ArrayList<>();
        for (TypeDefinition type : types) {
            classes.add(toClass(type));
        }
        classes.add(entryPointClass(operations.get()));
        for (TypeDefinition type : types) {
            String name = EntryPointLinks.localName(type.iri());
            if (!EntryPointLinks.isWireName(name)) {
                continue;
            }
            if (!type.isAbstract()) {
                classes.add(addRequest(name));
            }
            classes.add(editRequest(name));
            classes.add(propertiesClass(type, name));
        }
        classes.add(fireRequest());
        return classes;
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
        String name = EntryPointLinks.localName(property.iri());
        if (EntryPointLinks.isWireName(name)) {
            supported.put("api:name", name);
        }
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

    /** The entry point's class: one templated link per operation, with its operation inside. */
    private static Map<String, Object> entryPointClass(List<OperationLink> links) {
        Map<String, Object> cls = new LinkedHashMap<>();
        cls.put("@id", API_ENTRY_POINT);
        cls.put("@type", "hydra:Class");
        cls.put("hydra:title", "Sequeless API entry point");
        cls.put(
                "hydra:supportedProperty",
                links.stream().map(ApiDocumentationMapper::linkProperty).toList());
        return cls;
    }

    private static Map<String, Object> linkProperty(OperationLink link) {
        Map<String, Object> templated = new LinkedHashMap<>();
        templated.put("@id", "api:" + link.name());
        templated.put("@type", "hydra:TemplatedLink");
        templated.put("hydra:supportedOperation", List.of(operation(link)));

        Map<String, Object> supported = new LinkedHashMap<>();
        supported.put("@type", "hydra:SupportedProperty");
        supported.put("hydra:title", link.title());
        supported.put("hydra:readable", true);
        supported.put("hydra:writable", false);
        supported.put("hydra:property", templated);
        return supported;
    }

    private static Map<String, Object> operation(OperationLink link) {
        Map<String, Object> operation = new LinkedHashMap<>();
        operation.put("@type", "hydra:Operation");
        operation.put("api:name", link.name());
        operation.put("hydra:title", link.title());
        operation.put("hydra:description", link.description());
        operation.put("hydra:method", link.method());
        if (link.expects() != null) {
            operation.put("hydra:expects", reference(link.expects()));
        }
        if (link.returns() != null) {
            operation.put("hydra:returns", reference(link.returns()));
        }
        operation.put(
                "hydra:possibleStatus",
                link.possibleStatus().stream()
                        .map(ApiDocumentationMapper::status)
                        .toList());
        return operation;
    }

    private static Map<String, Object> status(Status status) {
        Map<String, Object> rendered = new LinkedHashMap<>();
        rendered.put("@type", "hydra:Status");
        rendered.put("hydra:statusCode", status.code());
        rendered.put("hydra:title", status.title());
        return rendered;
    }

    /**
     * {@code api:<T>.Properties}: the properties a client may send. A read-only property, and so a derived
     * one, is left out, so the class never lists a key the client cannot send.
     */
    private static Map<String, Object> propertiesClass(TypeDefinition type, String name) {
        List<Map<String, Object>> properties = type.properties().stream()
                .filter(property -> !property.readOnly())
                .map(ApiDocumentationMapper::requestProperty)
                .toList();
        return requestClass(name + ".Properties", name + " properties", properties);
    }

    /**
     * One supported property of {@code api:<T>.Properties}. It is writable, as every key of a request class
     * is, and not readable, because a request class describes what a client sends. {@code api:multiple} tells
     * the client the form of the value: {@code true} for a list, {@code false} for a bare scalar. A property is
     * single-valued when {@code Cardinality.maxIsExactlyOne()} holds, the same test the query code uses.
     */
    private static Map<String, Object> requestProperty(PropertyDefinition property) {
        Map<String, Object> supported = toSupportedProperty(property);
        supported.put("hydra:readable", false);
        supported.put("api:multiple", !property.cardinality().maxIsExactlyOne());
        return supported;
    }

    /** {@code api:<T>.AddRequest}: the wire envelope of the add operation. */
    private static Map<String, Object> addRequest(String name) {
        return requestClass(
                name + ".AddRequest",
                name + " add request",
                List.of(envelopeProperty(
                        name + ".AddRequest", "properties", "Properties", "api:" + name + ".Properties")));
    }

    /** {@code api:<T>.EditRequest}: the wire envelope of the edit operation. */
    private static Map<String, Object> editRequest(String name) {
        return requestClass(
                name + ".EditRequest",
                name + " edit request",
                List.of(
                        envelopeProperty(name + ".EditRequest", "version", "Version", "xsd:long"),
                        envelopeProperty(
                                name + ".EditRequest", "properties", "Properties", "api:" + name + ".Properties")));
    }

    /** {@code api:FireRequest}: one class for every fire operation, emitted once per document. */
    private static Map<String, Object> fireRequest() {
        return requestClass(
                "FireRequest",
                "Fire request",
                List.of(envelopeProperty("FireRequest", "expectedVersion", "Expected version", "xsd:long")));
    }

    private static Map<String, Object> requestClass(
            String localId, String title, List<Map<String, Object>> properties) {
        Map<String, Object> cls = new LinkedHashMap<>();
        cls.put("@id", "api:" + localId);
        cls.put("@type", "hydra:Class");
        cls.put("hydra:title", title);
        cls.put("hydra:supportedProperty", properties);
        return cls;
    }

    /**
     * One envelope property of a request class: required, not readable and writable, with an
     * {@code rdf:Property} whose range is either an XSD type or a class of the document. {@code rangeIri}
     * is compact, so a bare name such as {@code xsd:long} or {@code api:Task.Properties} is used as written.
     */
    private static Map<String, Object> envelopeProperty(
            String classLocalId, String apiName, String title, String rangeIri) {
        Map<String, Object> property = new LinkedHashMap<>();
        property.put("@id", "api:" + classLocalId + "." + apiName);
        property.put("@type", "rdf:Property");
        property.put("rdfs:range", reference(rangeIri));

        Map<String, Object> supported = new LinkedHashMap<>();
        supported.put("@type", "hydra:SupportedProperty");
        supported.put("hydra:title", title);
        supported.put("hydra:property", property);
        supported.put("hydra:required", true);
        supported.put("hydra:readable", false);
        supported.put("hydra:writable", true);
        supported.put("api:name", apiName);
        return supported;
    }

    private static Map<String, Object> reference(String iri) {
        return Map.of("@id", iri);
    }
}
