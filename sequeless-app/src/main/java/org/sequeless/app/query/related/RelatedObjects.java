package org.sequeless.app.query.related;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ObjectNotFoundException;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.spi.Violation;

/**
 * Reads the related objects that the {@code expand} request parameter names, for the objects of one response.
 *
 * <p>A name is the short name of a relationship property of the requested type. Each row maps every name to the
 * objects its relationship holds, in stored order. A target that cannot be read (deleted) is skipped. Each distinct
 * target is read once per type, however many rows and names share it.
 *
 * <p>A request names at most three relationships and reaches at most 200 distinct target objects. A violation of either
 * limit, or an unknown name, is refused as an {@link InvalidQueryException} before any target is read.
 */
public final class RelatedObjects {

    /** The most relationship names one request may expand. */
    static final int MAX_NAMES = 3;

    /** The most distinct target objects one request may reach. */
    static final int MAX_TARGETS = 200;

    private final ObjectQueryService objects;

    /**
     * @param objects the query use case every target is read through; must not be {@code null}
     * @throws NullPointerException if {@code objects} is {@code null}
     */
    public RelatedObjects(ObjectQueryService objects) {
        this.objects = Objects.requireNonNull(objects, "objects must not be null");
    }

    /**
     * Expands the named relationships of every row.
     *
     * @param scope the tenant and principal the reads run under; must not be {@code null}
     * @param requestType the resolved type of the rows; its relationship properties are the names a request may use;
     *     must not be {@code null}
     * @param rows the objects whose relationships are expanded; must not be {@code null}
     * @param names the relationship short names to expand; must not be {@code null}
     * @return for each row's id, every name mapped to its related objects in stored order; a name with no value maps to
     *     an empty list
     * @throws InvalidQueryException if a name is not a relationship of {@code requestType}, more than three distinct
     *     names are given, or the rows reach more than 200 distinct targets
     */
    public Map<ObjectId, Map<String, List<ObjectView>>> expand(
            Scope scope, TypeDefinition requestType, List<ObjectView> rows, List<String> names) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(requestType, "requestType must not be null");
        Objects.requireNonNull(rows, "rows must not be null");
        Objects.requireNonNull(names, "names must not be null");

        List<String> distinctNames = names.stream().distinct().toList();
        Map<String, RelationshipDefinition> relationships = relationshipsByName(requestType);
        List<Violation> violations = new ArrayList<>();
        for (String name : distinctNames) {
            if (!relationships.containsKey(name)) {
                violations.add(new Violation(name, "Unknown relationship '" + name + "'"));
            }
        }
        if (distinctNames.size() > MAX_NAMES) {
            violations.add(new Violation("expand", "expand accepts at most 3 relationships"));
        }
        if (!violations.isEmpty()) {
            throw new InvalidQueryException(violations);
        }

        Set<ObjectId> targets = new LinkedHashSet<>();
        for (ObjectView row : rows) {
            for (String name : distinctNames) {
                targets.addAll(targetIds(row, relationships.get(name).iri()));
            }
        }
        if (targets.size() > MAX_TARGETS) {
            throw new InvalidQueryException(
                    List.of(new Violation("expand", "expand reaches more than 200 related objects")));
        }

        Map<Target, Optional<ObjectView>> reads = new HashMap<>();
        Map<ObjectId, Map<String, List<ObjectView>>> result = new LinkedHashMap<>();
        for (ObjectView row : rows) {
            Map<String, List<ObjectView>> byName = new LinkedHashMap<>();
            for (String name : distinctNames) {
                RelationshipDefinition relationship = relationships.get(name);
                List<ObjectView> related = new ArrayList<>();
                for (ObjectId target : targetIds(row, relationship.iri())) {
                    readTarget(scope, relationship.targetTypeIri(), target, reads)
                            .ifPresent(related::add);
                }
                byName.put(name, List.copyOf(related));
            }
            result.put(row.id(), byName);
        }
        return result;
    }

    private Optional<ObjectView> readTarget(
            Scope scope, String targetTypeIri, ObjectId target, Map<Target, Optional<ObjectView>> reads) {
        Target key = new Target(targetTypeIri, target);
        if (reads.containsKey(key)) {
            return reads.get(key);
        }
        Optional<ObjectView> read;
        try {
            read = Optional.of(objects.read(scope, targetTypeIri, target));
        } catch (ObjectNotFoundException _) {
            read = Optional.empty();
        }
        reads.put(key, read);
        return read;
    }

    /**
     * @param requestType the type whose properties are searched; must not be {@code null}
     * @return the relationship properties of {@code requestType} by short name, first declaration winning; attributes
     *     are left out
     */
    private static Map<String, RelationshipDefinition> relationshipsByName(TypeDefinition requestType) {
        Map<String, RelationshipDefinition> byName = new LinkedHashMap<>();
        for (PropertyDefinition property : requestType.properties()) {
            if (property instanceof RelationshipDefinition relationship) {
                byName.putIfAbsent(shortName(relationship.iri()), relationship);
            }
        }
        return byName;
    }

    /**
     * @param view the object whose relationship is read; must not be {@code null}
     * @param relationshipIri the relationship property's IRI; must not be {@code null}
     * @return the target ids the relationship holds, in stored order; empty when the object has no value for it
     */
    static List<ObjectId> targetIds(ObjectView view, String relationshipIri) {
        Value value = view.properties().get(new PropertyRef(relationshipIri));
        if (value instanceof ReferenceValue reference) {
            return List.of(reference.target());
        }
        if (value instanceof ListValue list) {
            return list.values().stream()
                    .filter(ReferenceValue.class::isInstance)
                    .map(ReferenceValue.class::cast)
                    .map(ReferenceValue::target)
                    .toList();
        }
        return List.of();
    }

    /**
     * @param iri the IRI to shorten; must not be {@code null}
     * @return the local name after the last {@code #}, or after the last {@code /} if there is no {@code #}, or the IRI
     *     itself
     */
    static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }

    /** One target read: the type the relationship ranges over and the id. */
    private record Target(String typeIri, ObjectId id) {}
}
