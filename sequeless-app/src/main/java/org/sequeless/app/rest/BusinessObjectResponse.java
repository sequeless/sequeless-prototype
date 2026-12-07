package org.sequeless.app.rest;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * JSON response body for a single business object, rendered by {@code GET /objects/{type}/{id}},
 * {@code POST /objects/{type}}, {@code PUT /objects/{type}/{id}}, and as each element of
 * {@code PageResultResponse#items()}.
 *
 * <p>{@code properties} is keyed by property short name, not full IRI — {@link
 * ObjectPropertyMapper} does that translation, mirroring {@link TypeResponseMapper}'s
 * IRI-to-short-name rendering for types.
 *
 * @param id the object's id
 * @param type the short name of the object's own ontology type (which may be a subtype of the
 *     {@code type} path variable the request named, e.g. when browsing an abstract supertype)
 * @param typeIri the full IRI of the object's own ontology type
 * @param version the optimistic-locking version, also rendered as the response's {@code ETag}
 * @param state the short name of the object's current state-machine state, or {@code null} if the
 *     type has none
 * @param properties the object's property values, keyed by short name; a relationship value stays the bare target id
 * @param audit who created and last modified this object, and when
 * @param references each relationship's target, keyed by short name: one {@link ReferenceResponse} for a
 *     single-valued relationship, a list of them for a repeatable one, and no key for a relationship with no value;
 *     empty until {@link ReferenceResponseAdvice} fills it
 * @param related the related objects of each expanded relationship, keyed by short name, each an array.
 *     {@code null} when the request did not expand anything; then the member is omitted from JSON
 */
public record BusinessObjectResponse(
        UUID id,
        String type,
        String typeIri,
        long version,
        String state,
        Map<String, Object> properties,
        AuditResponse audit,
        Map<String, Object> references,
        @JsonInclude(JsonInclude.Include.NON_NULL) Map<String, List<BusinessObjectResponse>> related) {

    /**
     * A response with no references yet, as the object mappers build it before the advice adds them.
     *
     * @param id the object's id
     * @param type the short name of the object's own ontology type
     * @param typeIri the full IRI of the object's own ontology type
     * @param version the optimistic-locking version
     * @param state the short name of the object's current state, or {@code null}
     * @param properties the object's property values, keyed by short name
     * @param audit who created and last modified this object, and when
     */
    public BusinessObjectResponse(
            UUID id,
            String type,
            String typeIri,
            long version,
            String state,
            Map<String, Object> properties,
            AuditResponse audit) {
        this(id, type, typeIri, version, state, properties, audit, Map.of(), null);
    }

    /**
     * A response with references and no related objects, as the object mappers build it before the expansion adds them.
     *
     * @param id the object's id
     * @param type the short name of the object's own ontology type
     * @param typeIri the full IRI of the object's own ontology type
     * @param version the optimistic-locking version
     * @param state the short name of the object's current state, or {@code null}
     * @param properties the object's property values, keyed by short name
     * @param audit who created and last modified this object, and when
     * @param references each relationship's target, keyed by short name
     */
    public BusinessObjectResponse(
            UUID id,
            String type,
            String typeIri,
            long version,
            String state,
            Map<String, Object> properties,
            AuditResponse audit,
            Map<String, Object> references) {
        this(id, type, typeIri, version, state, properties, audit, references, null);
    }

    /**
     * Returns a copy with {@code references} replaced. Every other component is copied as it is. A component added to
     * this record later must also be copied here, or the copy loses it.
     *
     * @param references the relationship targets to carry instead; must not be {@code null}
     * @return the copy
     */
    public BusinessObjectResponse withReferences(Map<String, Object> references) {
        return new BusinessObjectResponse(id, type, typeIri, version, state, properties, audit, references, related);
    }

    /**
     * Returns a copy with {@code related} replaced. Every other component is copied as it is.
     *
     * @param related the expanded relationships to carry instead, keyed by short name; must not be {@code null}
     * @return the copy
     */
    public BusinessObjectResponse withRelated(Map<String, List<BusinessObjectResponse>> related) {
        return new BusinessObjectResponse(id, type, typeIri, version, state, properties, audit, references, related);
    }

    /**
     * @param createdAt when the object was created
     * @param createdBy the principal that created the object
     * @param updatedAt when the object was last modified
     * @param updatedBy the principal that last modified the object
     */
    public record AuditResponse(Instant createdAt, String createdBy, Instant updatedAt, String updatedBy) {}
}
