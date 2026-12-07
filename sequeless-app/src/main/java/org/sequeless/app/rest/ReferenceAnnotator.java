package org.sequeless.app.rest;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ReferenceLabelResolver;
import org.sequeless.app.query.ReferenceLabelResolver.Resolved;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.springframework.stereotype.Component;

/**
 * Builds {@link BusinessObjectResponse#references()} for objects: for each relationship value the object carries, the
 * target's id, short type name and display label. The targets of a list are read in one {@link
 * ReferenceLabelResolver#resolve} call, so a target that several objects share is read once.
 *
 * <p>Relationship values are read from {@link BusinessObjectResponse#properties()}, where a single-valued relationship
 * is a bare id and a repeatable one is a list of bare ids. The object's type comes from the schema, which is read once
 * per call under the same scope the controller uses.
 */
@Component
final class ReferenceAnnotator {

    private final MetaModelService metaModelService;
    private final ReferenceLabelResolver resolver;

    /**
     * @param metaModelService the source of the schema the object types are read from; must not be {@code null}
     * @param resolver the reader of relationship targets; must not be {@code null}
     */
    ReferenceAnnotator(MetaModelService metaModelService, ReferenceLabelResolver resolver) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.resolver = Objects.requireNonNull(resolver, "resolver must not be null");
    }

    /**
     * @param response the object to annotate; must not be {@code null}
     * @return the same object, with its {@code references} filled
     */
    BusinessObjectResponse annotate(BusinessObjectResponse response) {
        return annotateAll(List.of(response)).get(0);
    }

    /**
     * @param responses the objects to annotate; must not be {@code null}
     * @return the same objects, in order, each with its {@code references} filled; every distinct target is read once
     */
    List<BusinessObjectResponse> annotateAll(List<BusinessObjectResponse> responses) {
        Scope scope = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
        Schema schema = metaModelService.schema(scope);

        List<List<Relationship>> relationshipsByResponse = new ArrayList<>();
        Set<ObjectId> targets = new LinkedHashSet<>();
        for (BusinessObjectResponse response : responses) {
            List<Relationship> relationships = relationshipsOf(response, schema);
            relationships.forEach(relationship -> relationship.ids().forEach(id -> targets.add(new ObjectId(id))));
            relationshipsByResponse.add(relationships);
        }
        Map<ObjectId, Resolved> resolved = targets.isEmpty() ? Map.of() : resolver.resolve(scope, schema, targets);

        List<BusinessObjectResponse> result = new ArrayList<>(responses.size());
        for (int i = 0; i < responses.size(); i++) {
            result.add(responses.get(i).withReferences(references(relationshipsByResponse.get(i), resolved)));
        }
        return List.copyOf(result);
    }

    /** One relationship value an object carries: its short name, the declared range, and the target ids. */
    private record Relationship(String name, String rangeName, boolean repeatable, List<UUID> ids) {}

    private static List<Relationship> relationshipsOf(BusinessObjectResponse response, Schema schema) {
        Optional<TypeDefinition> type = schema.typeByName(response.type());
        if (type.isEmpty()) {
            return List.of();
        }
        Map<String, Relationship> byName = new LinkedHashMap<>();
        for (PropertyDefinition property : propertiesWithInherited(schema, type.get())) {
            if (!(property instanceof RelationshipDefinition relationship)) {
                continue;
            }
            String name = shortName(relationship.iri());
            Object value = response.properties().get(name);
            String rangeName = shortName(relationship.targetTypeIri());
            if (value instanceof UUID id) {
                byName.putIfAbsent(name, new Relationship(name, rangeName, false, List.of(id)));
            } else if (value instanceof List<?> values) {
                List<UUID> ids = values.stream()
                        .filter(UUID.class::isInstance)
                        .map(UUID.class::cast)
                        .toList();
                if (!ids.isEmpty()) {
                    byName.putIfAbsent(name, new Relationship(name, rangeName, true, ids));
                }
            }
        }
        return List.copyOf(byName.values());
    }

    /** The type's own properties, then its supertypes', so a relationship declared on a supertype is found too. */
    private static List<PropertyDefinition> propertiesWithInherited(Schema schema, TypeDefinition type) {
        List<PropertyDefinition> properties = new ArrayList<>(type.properties());
        for (String superTypeIri : type.superTypes()) {
            schema.type(superTypeIri)
                    .ifPresent(superType -> properties.addAll(propertiesWithInherited(schema, superType)));
        }
        return properties;
    }

    private static Map<String, Object> references(List<Relationship> relationships, Map<ObjectId, Resolved> resolved) {
        Map<String, Object> references = new LinkedHashMap<>();
        for (Relationship relationship : relationships) {
            if (relationship.repeatable()) {
                references.put(
                        relationship.name(),
                        relationship.ids().stream()
                                .map(id -> reference(id, relationship.rangeName(), resolved))
                                .toList());
            } else {
                references.put(
                        relationship.name(), reference(relationship.ids().get(0), relationship.rangeName(), resolved));
            }
        }
        return references;
    }

    /**
     * An unreadable target keeps its id and takes the relationship's declared range as its type, and has no label. The
     * response never fails for it.
     */
    private static ReferenceResponse reference(UUID id, String rangeName, Map<ObjectId, Resolved> resolved) {
        Resolved target = resolved.get(new ObjectId(id));
        if (target == null) {
            return new ReferenceResponse(id, rangeName, null);
        }
        return new ReferenceResponse(
                id, target.typeName().orElse(rangeName), target.label().orElse(null));
    }

    /** Duplicates {@code Schema}'s own short-name rule, as the object mappers do. */
    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
