package org.sequeless.app.rest.jsonld;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * Builds the JSON-LD context document of one ontology type: the envelope terms of an object, then one term per
 * property. The map is deterministic: the same type always gives the same map, in the same key order.
 *
 * <p>A property whose short name is an envelope term is left out, so the envelope term wins. {@code label} is the
 * exception: the property wins over the envelope term.
 */
public final class TypeContexts {

    private static final String API = "https://sequeless.dev/ns/api#";
    private static final String XSD = "http://www.w3.org/2001/XMLSchema#";

    /** Envelope terms a property may not shadow. {@code label} is not here: a property named {@code label} wins. */
    private static final Set<String> SHADOWED_ENVELOPE_TERMS =
            Set.of("id", "type", "typeIri", "version", "state", "audit", "properties", "references", "related");

    private TypeContexts() {}

    /**
     * @param type the live type, with its properties in display order; must not be {@code null}
     * @return the context document as a map, {@code @context} content, ready to serialise
     */
    public static Map<String, Object> of(TypeDefinition type) {
        Map<String, Object> context = new LinkedHashMap<>();
        context.put("@version", 1.1);
        context.put("xsd", XSD);
        context.put("api", API);
        context.put("id", "api:id");
        context.put("type", "api:type");
        context.put("typeIri", "api:typeIri");
        context.put("state", "api:state");
        context.put("label", "api:label");
        context.put("version", ordered("@id", "api:version", "@type", "xsd:long"));
        context.put("audit", ordered("@id", "api:audit", "@context", auditContext()));
        context.put("properties", "@nest");
        context.put("references", "@nest");
        context.put("related", ordered("@id", "api:related", "@type", "@json"));
        for (PropertyDefinition property : type.properties()) {
            String name = shortName(property.iri());
            if (SHADOWED_ENVELOPE_TERMS.contains(name)) {
                continue;
            }
            context.put(name, termOf(property));
        }
        return context;
    }

    private static Map<String, Object> auditContext() {
        return ordered(
                "createdAt",
                ordered("@id", "api:createdAt", "@type", "xsd:dateTime"),
                "createdBy",
                "api:createdBy",
                "updatedAt",
                ordered("@id", "api:updatedAt", "@type", "xsd:dateTime"),
                "updatedBy",
                "api:updatedBy");
    }

    /**
     * A relationship maps to its IRI alone, with no type coercion: its value in {@code properties} is a bare id, not an
     * IRI. The value in {@code references} is a node, so its {@code @id} carries the link.
     */
    private static Object termOf(PropertyDefinition property) {
        return switch (property) {
            case AttributeDefinition attribute -> attributeTerm(attribute);
            case RelationshipDefinition relationship -> relationship.iri();
        };
    }

    /** A string attribute maps to its IRI alone. Every other datatype coerces to its xsd type. */
    private static Object attributeTerm(AttributeDefinition attribute) {
        Datatype datatype = attribute.datatype();
        if (datatype == Datatype.STRING) {
            return attribute.iri();
        }
        return ordered("@id", attribute.iri(), "@type", "xsd:" + localName(datatype.xsdIri()));
    }

    private static String localName(String iri) {
        return iri.substring(iri.lastIndexOf('#') + 1);
    }

    private static Map<String, Object> ordered(Object... keysAndValues) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < keysAndValues.length; i += 2) {
            map.put((String) keysAndValues[i], keysAndValues[i + 1]);
        }
        return map;
    }

    /** Duplicates the short-name rule of the object mappers: the local name after the last {@code #}, or {@code /}. */
    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
