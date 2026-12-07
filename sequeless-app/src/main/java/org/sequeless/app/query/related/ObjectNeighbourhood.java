package org.sequeless.app.query.related;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.stream.Collectors;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.app.query.ReferenceLabelResolver;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ObjectNotFoundException;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.api.TypeNotFoundException;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.Violation;

/**
 * Describes the neighbourhood of one object. It lists every relationship the object holds and every relationship
 * that points at it, with a total and a few items for each.
 *
 * <p>Outgoing groups read the object's own values, so the total is the number of stored ids and the items are the
 * first readable targets. Incoming groups find the objects that hold the object as a value. A single-valued
 * relationship is answered by one filtered browse, so its total is the browse total. A repeatable one is answered by
 * a scan of up to 200 source objects. Its total counts only the matches, and it is flagged incomplete when the scan
 * is truncated.
 *
 * <p>Every read goes through {@link ObjectQueryService}, so type resolution, authorization and browse validation stay
 * in one place.
 */
public final class ObjectNeighbourhood {

    /** The largest number of items one request returns for each group. */
    static final int MAX_LIMIT = 50;

    /** The number of source objects one scan of a repeatable relationship reads. */
    static final int SCAN_SIZE = 200;

    private final ObjectQueryService objects;
    private final MetaModelService metaModel;

    /**
     * @param objects the query use case every read and browse runs through; must not be {@code null}
     * @param metaModel the use case that supplies the schema the relationships are read from; must not be {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public ObjectNeighbourhood(ObjectQueryService objects, MetaModelService metaModel) {
        this.objects = Objects.requireNonNull(objects, "objects must not be null");
        this.metaModel = Objects.requireNonNull(metaModel, "metaModel must not be null");
    }

    /**
     * Describes the neighbourhood of one object.
     *
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param type the type's short name or full IRI; must not be {@code null}
     * @param id the object's id; must not be {@code null}
     * @param limit the most items per group; values below 1 act as 1, and values above 50 act as 50
     * @param depth the neighbourhood depth; only 1 is supported
     * @return the object, its outgoing groups and its incoming groups
     * @throws InvalidQueryException if {@code depth} is not 1
     * @throws TypeNotFoundException if no type matches {@code type}
     * @throws ObjectNotFoundException if no object of {@code type} has {@code id}
     */
    public Neighbourhood of(Scope scope, String type, ObjectId id, int limit, int depth) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(id, "id must not be null");
        if (depth != 1) {
            throw new InvalidQueryException(List.of(new Violation("depth", "depth must be 1")));
        }
        int cap = Math.clamp(limit, 1, MAX_LIMIT);
        ObjectView object = objects.read(scope, type, id);
        Schema schema = metaModel.schema(scope);
        TypeDefinition objectType = schema.type(object.type().iri())
                .orElseThrow(() -> new TypeNotFoundException(object.type().iri()));
        return new Neighbourhood(
                node(schema, object),
                outgoing(scope, schema, objectType, object, cap),
                incoming(scope, schema, objectType, id, cap));
    }

    private List<Outgoing> outgoing(Scope scope, Schema schema, TypeDefinition type, ObjectView object, int cap) {
        List<Outgoing> groups = new ArrayList<>();
        for (RelationshipDefinition relationship : relationshipsOf(schema, type)) {
            List<ObjectId> targets = RelatedObjects.targetIds(object, relationship.iri());
            List<Node> items = new ArrayList<>();
            for (ObjectId target : targets) {
                if (items.size() >= cap) {
                    break;
                }
                readOrEmpty(scope, relationship.targetTypeIri(), target)
                        .map(view -> node(schema, view))
                        .ifPresent(items::add);
            }
            groups.add(new Outgoing(
                    RelatedObjects.shortName(relationship.iri()),
                    relationship.iri(),
                    relationship.label(),
                    RelatedObjects.shortName(relationship.targetTypeIri()),
                    maxOf(relationship),
                    targets.size(),
                    List.copyOf(items)));
        }
        return List.copyOf(groups);
    }

    private List<Incoming> incoming(Scope scope, Schema schema, TypeDefinition type, ObjectId id, int cap) {
        Set<String> ranges = rangesOf(schema, type);
        Map<String, List<Declaration>> declarations = new LinkedHashMap<>();
        for (TypeDefinition declaring : schema.types()) {
            for (PropertyDefinition property : declaring.properties()) {
                if (property instanceof RelationshipDefinition relationship
                        && ranges.contains(relationship.targetTypeIri())) {
                    declarations
                            .computeIfAbsent(relationship.iri(), iri -> new ArrayList<>())
                            .add(new Declaration(declaring, relationship));
                }
            }
        }
        List<Incoming> groups = new ArrayList<>();
        for (List<Declaration> group : declarations.values()) {
            Set<String> declaringIris =
                    group.stream().map(declaration -> declaration.type().iri()).collect(Collectors.toSet());
            boolean singleValued = group.stream()
                    .allMatch(declaration ->
                            declaration.relationship().cardinality().maxIsExactlyOne());
            for (Declaration source : group) {
                if (hasDeclaringSuperType(schema, source.type(), declaringIris)) {
                    continue;
                }
                incomingGroup(scope, schema, source, singleValued, id, cap).ifPresent(groups::add);
            }
        }
        return List.copyOf(groups);
    }

    /**
     * @return the group of one relationship from one source type, or empty when the browse refuses the relationship or
     *     when the group has no match and its scan is complete
     */
    private Optional<Incoming> incomingGroup(
            Scope scope, Schema schema, Declaration source, boolean singleValued, ObjectId id, int cap) {
        RelationshipDefinition relationship = source.relationship();
        String sourceIri = source.type().iri();
        if (singleValued) {
            BrowseQuery query = new BrowseQuery(
                    List.of(new BrowseQuery.Filter(
                            relationship.iri(),
                            PropertyOperators.token(Operator.EQ),
                            Optional.of(id.value().toString()))),
                    Optional.empty(),
                    List.of(),
                    new Page(0, cap),
                    List.of());
            QueryResult result;
            try {
                result = objects.browse(scope, sourceIri, query);
            } catch (InvalidQueryException _) {
                return Optional.empty();
            }
            return incomingEntry(schema, source, relationship, result.total(), true, result.items(), cap);
        }
        BrowseQuery scan = new BrowseQuery(List.of(), Optional.empty(), List.of(), new Page(0, SCAN_SIZE), List.of());
        QueryResult result = objects.browse(scope, sourceIri, scan);
        List<ObjectView> matches = result.items().stream()
                .filter(view ->
                        RelatedObjects.targetIds(view, relationship.iri()).contains(id))
                .toList();
        boolean complete = result.total() <= SCAN_SIZE;
        return incomingEntry(schema, source, relationship, matches.size(), complete, matches, cap);
    }

    private static Optional<Incoming> incomingEntry(
            Schema schema,
            Declaration source,
            RelationshipDefinition relationship,
            long total,
            boolean complete,
            List<ObjectView> items,
            int cap) {
        if (total == 0 && complete) {
            return Optional.empty();
        }
        List<Node> nodes =
                items.stream().limit(cap).map(view -> node(schema, view)).toList();
        return Optional.of(new Incoming(
                RelatedObjects.shortName(relationship.iri()),
                relationship.iri(),
                relationship.label(),
                RelatedObjects.shortName(source.type().iri()),
                total,
                complete,
                nodes));
    }

    private Optional<ObjectView> readOrEmpty(Scope scope, String targetTypeIri, ObjectId target) {
        try {
            return Optional.of(objects.read(scope, targetTypeIri, target));
        } catch (ObjectNotFoundException _) {
            return Optional.empty();
        }
    }

    /**
     * @return the relationship properties of {@code type} and of its supertypes, each IRI once, the subtype's
     *     declaration winning
     */
    private static List<RelationshipDefinition> relationshipsOf(Schema schema, TypeDefinition type) {
        Map<String, RelationshipDefinition> byIri = new LinkedHashMap<>();
        addRelationships(schema, type, byIri);
        return List.copyOf(byIri.values());
    }

    private static void addRelationships(
            Schema schema, TypeDefinition type, Map<String, RelationshipDefinition> byIri) {
        for (PropertyDefinition property : type.properties()) {
            if (property instanceof RelationshipDefinition relationship) {
                byIri.putIfAbsent(relationship.iri(), relationship);
            }
        }
        for (String superIri : type.superTypes()) {
            schema.type(superIri).ifPresent(superType -> addRelationships(schema, superType, byIri));
        }
    }

    /**
     * @return the IRI of {@code type} and of every supertype reachable from it, so a relationship whose range is any of
     *     them points at objects of {@code type}
     */
    private static Set<String> rangesOf(Schema schema, TypeDefinition type) {
        Set<String> iris = new HashSet<>();
        iris.add(type.iri());
        for (String superIri : type.superTypes()) {
            schema.type(superIri)
                    .ifPresentOrElse(superType -> iris.addAll(rangesOf(schema, superType)), () -> iris.add(superIri));
        }
        return iris;
    }

    /**
     * @return whether a supertype of {@code type}, reached transitively, is one of {@code declaringIris}
     */
    private static boolean hasDeclaringSuperType(Schema schema, TypeDefinition type, Set<String> declaringIris) {
        for (String superIri : type.superTypes()) {
            if (declaringIris.contains(superIri)) {
                return true;
            }
            Optional<TypeDefinition> superType = schema.type(superIri);
            if (superType.isPresent() && hasDeclaringSuperType(schema, superType.get(), declaringIris)) {
                return true;
            }
        }
        return false;
    }

    private static Integer maxOf(RelationshipDefinition relationship) {
        OptionalInt max = relationship.cardinality().max();
        return max.isPresent() ? max.getAsInt() : null;
    }

    private static Node node(Schema schema, ObjectView view) {
        String label = ReferenceLabelResolver.displayLabelIri(
                        schema, view.type().iri())
                .flatMap(labelIri -> Optional.ofNullable(view.properties().get(new PropertyRef(labelIri))))
                .flatMap(ReferenceLabelResolver::text)
                .orElse(null);
        String state = view.state().map(RelatedObjects::shortName).orElse(null);
        return new Node(view.id(), RelatedObjects.shortName(view.type().iri()), label, state);
    }

    /**
     * The whole neighbourhood of one object.
     *
     * @param object the object itself
     * @param outgoing one group per relationship the object's type declares, present even when empty
     * @param incoming one group per relationship that points at the object's type or a supertype, omitted when it has
     *     no match and its scan is complete
     */
    public record Neighbourhood(Node object, List<Outgoing> outgoing, List<Incoming> incoming) {}

    /**
     * One object as the neighbourhood shows it.
     *
     * @param id the object's id
     * @param type the short name of the object's type
     * @param label the object's display label as text, or {@code null}
     * @param state the short name of the object's state, or {@code null}
     */
    public record Node(ObjectId id, String type, String label, String state) {}

    /**
     * An outgoing relationship and the targets it holds.
     *
     * @param relationship the relationship's short name
     * @param relationshipIri the relationship's IRI
     * @param label the relationship's display label
     * @param targetType the short name of the range type
     * @param maxCardinality the integer maximum of the relationship, or {@code null} when it is unbounded
     * @param total the number of stored target ids
     * @param items the first readable targets, at most the limit
     */
    public record Outgoing(
            String relationship,
            String relationshipIri,
            String label,
            String targetType,
            Integer maxCardinality,
            long total,
            List<Node> items) {}

    /**
     * An incoming relationship and the source objects that hold the object.
     *
     * @param relationship the relationship's short name
     * @param relationshipIri the relationship's IRI
     * @param label the relationship's display label
     * @param sourceType the short name of the topmost type that declares the relationship
     * @param total the number of source objects that hold the object; for a repeatable relationship, of those scanned
     * @param complete whether {@code total} covers every source object
     * @param items the first matching sources, at most the limit
     */
    public record Incoming(
            String relationship,
            String relationshipIri,
            String label,
            String sourceType,
            long total,
            boolean complete,
            List<Node> items) {}

    /** One type's declaration of a relationship, whose range is the object's type or a supertype. */
    private record Declaration(TypeDefinition type, RelationshipDefinition relationship) {}
}
