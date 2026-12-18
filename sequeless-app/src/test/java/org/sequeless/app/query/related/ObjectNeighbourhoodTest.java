package org.sequeless.app.query.related;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ObjectNotFoundException;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.api.OntologyReport;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.Audit;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.spi.object.TypeRef;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.api.TypeDescription;
import org.sequeless.store.spi.Violation;

/**
 * Proves the neighbourhood rules of {@link ObjectNeighbourhood} against a fake query service and a fixed schema.
 * It covers outgoing groups, incoming totals and scans, supertype ranges, one entry per relationship, refused
 * browses, the limit cap and the depth check.
 */
class ObjectNeighbourhoodTest {

    private static final String NS = "https://sequeless.org/ns/bo#";
    private static final String WORK_ITEM_IRI = NS + "WorkItem";
    private static final String TASK_IRI = NS + "Task";
    private static final String PROJECT_IRI = NS + "Project";
    private static final String SPECIAL_PROJECT_IRI = NS + "SpecialProject";
    private static final String PERSON_IRI = NS + "Person";
    private static final String REVIEW_IRI = NS + "Review";
    private static final String TITLE_IRI = NS + "title";
    private static final String NAME_IRI = NS + "name";
    private static final String ASSIGNED_TO_IRI = NS + "assignedTo";
    private static final String BELONGS_TO_PROJECT_IRI = NS + "belongsToProject";
    private static final String HAS_TASK_IRI = NS + "hasTask";
    private static final String REVIEWS_IRI = NS + "reviews";
    private static final Instant NOW = Instant.parse("2026-12-01T00:00:00Z");
    private static final Scope SCOPE = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);

    private static final AttributeDefinition TITLE = new AttributeDefinition(
            TITLE_IRI,
            "Title",
            Cardinality.range(1, 1),
            false,
            false,
            false,
            false,
            true,
            DisplayHints.none(),
            Datatype.STRING);
    private static final AttributeDefinition NAME = new AttributeDefinition(
            NAME_IRI,
            "Name",
            Cardinality.range(1, 1),
            false,
            false,
            false,
            false,
            true,
            DisplayHints.none(),
            Datatype.STRING);

    private static final RelationshipDefinition ASSIGNED_TO =
            relationship(ASSIGNED_TO_IRI, "Assigned To", Cardinality.atMost(1), PERSON_IRI);
    private static final RelationshipDefinition BELONGS_TO_PROJECT =
            relationship(BELONGS_TO_PROJECT_IRI, "Belongs To Project", Cardinality.atMost(1), PROJECT_IRI);
    private static final RelationshipDefinition HAS_TASK =
            relationship(HAS_TASK_IRI, "Has Task", new Cardinality(0, OptionalInt.empty()), TASK_IRI);
    private static final RelationshipDefinition REVIEWS =
            relationship(REVIEWS_IRI, "Reviews", Cardinality.atMost(1), WORK_ITEM_IRI);

    private static final TypeDefinition WORK_ITEM =
            new TypeDefinition(WORK_ITEM_IRI, "WorkItem", List.of(), List.of(), DisplayHints.none(), true);
    private static final TypeDefinition TASK = new TypeDefinition(
            TASK_IRI,
            "Task",
            List.of(WORK_ITEM_IRI),
            List.of(TITLE, ASSIGNED_TO, BELONGS_TO_PROJECT),
            DisplayHints.none(),
            false);
    private static final TypeDefinition PROJECT = new TypeDefinition(
            PROJECT_IRI, "Project", List.of(WORK_ITEM_IRI), List.of(TITLE, HAS_TASK), DisplayHints.none(), false);
    private static final TypeDefinition SPECIAL_PROJECT = new TypeDefinition(
            SPECIAL_PROJECT_IRI, "SpecialProject", List.of(PROJECT_IRI), List.of(HAS_TASK), DisplayHints.none(), false);
    private static final TypeDefinition PERSON =
            new TypeDefinition(PERSON_IRI, "Person", List.of(), List.of(NAME), DisplayHints.none(), false);
    private static final TypeDefinition REVIEW =
            new TypeDefinition(REVIEW_IRI, "Review", List.of(), List.of(REVIEWS), DisplayHints.none(), false);

    private static final Schema SCHEMA = new Schema(
            new OntologyVersion(1),
            NS.substring(0, NS.length() - 1),
            Optional.empty(),
            Map.of(),
            List.of(WORK_ITEM, TASK, PROJECT, SPECIAL_PROJECT, PERSON, REVIEW));

    @Test
    void outgoingListsEveryRelationshipEvenWhenEmpty() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of(TITLE_IRI, text("Write spec")));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(task);

        ObjectNeighbourhood.Neighbourhood result = neighbourhood(objects, TASK_IRI, task.id(), 12);

        assertThat(result.outgoing())
                .extracting(ObjectNeighbourhood.Outgoing::relationship)
                .containsExactlyInAnyOrder("assignedTo", "belongsToProject");
        assertThat(result.outgoing()).allSatisfy(group -> {
            assertThat(group.total()).isZero();
            assertThat(group.items()).isEmpty();
        });
    }

    @Test
    void outgoingTotalCountsStoredIdsButItemsAreReadable() {
        ObjectView first = view(TASK_IRI, ObjectId.random(), Map.of());
        ObjectView third = view(TASK_IRI, ObjectId.random(), Map.of());
        ObjectId deleted = ObjectId.random();
        ObjectView project = view(
                PROJECT_IRI,
                ObjectId.random(),
                Map.of(
                        HAS_TASK_IRI,
                        Value.list(List.of(Value.ref(first.id()), Value.ref(deleted), Value.ref(third.id())))));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(first);
        objects.add(third);
        objects.add(project);

        ObjectNeighbourhood.Outgoing hasTask =
                outgoingNamed(neighbourhood(objects, PROJECT_IRI, project.id(), 2), "hasTask");

        assertThat(hasTask.total()).isEqualTo(3);
        assertThat(hasTask.maxCardinality()).isNull();
        assertThat(hasTask.items()).extracting(item -> item.id()).containsExactly(first.id(), third.id());
    }

    @Test
    void incomingSingleValuedUsesBrowseTotal() {
        ObjectView person = view(PERSON_IRI, ObjectId.random(), Map.of(NAME_IRI, text("Ada")));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(person);
        for (int i = 0; i < 3; i++) {
            objects.add(view(TASK_IRI, ObjectId.random(), Map.of(ASSIGNED_TO_IRI, Value.ref(person.id()))));
        }

        ObjectNeighbourhood.Incoming assigned =
                incomingNamed(neighbourhood(objects, PERSON_IRI, person.id(), 2), "assignedTo");

        assertThat(assigned.sourceType()).isEqualTo("Task");
        assertThat(assigned.total()).isEqualTo(3);
        assertThat(assigned.complete()).isTrue();
        assertThat(assigned.items()).hasSize(2);
        assertThat(objects.browses).anySatisfy(query -> {
            assertThat(query.filters()).hasSize(1);
            assertThat(query.page().size()).isEqualTo(2);
        });
    }

    @Test
    void incomingMultiValuedScansTwoHundredAndCountsMatches() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of());
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(task);
        objects.add(view(
                PROJECT_IRI, ObjectId.random(), Map.of(HAS_TASK_IRI, Value.list(List.of(Value.ref(task.id()))))));
        objects.add(view(PROJECT_IRI, ObjectId.random(), Map.of()));

        ObjectNeighbourhood.Incoming hasTask =
                incomingNamed(neighbourhood(objects, TASK_IRI, task.id(), 12), "hasTask");

        assertThat(hasTask.sourceType()).isEqualTo("Project");
        assertThat(hasTask.total()).isEqualTo(1);
        assertThat(hasTask.complete()).isTrue();
        assertThat(objects.browses).anySatisfy(query -> {
            assertThat(query.filters()).isEmpty();
            assertThat(query.page().size()).isEqualTo(200);
        });
    }

    @Test
    void incompleteScanIsFlagged() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of());
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(task);
        objects.add(view(
                PROJECT_IRI, ObjectId.random(), Map.of(HAS_TASK_IRI, Value.list(List.of(Value.ref(task.id()))))));
        for (int i = 0; i < 249; i++) {
            objects.add(view(PROJECT_IRI, ObjectId.random(), Map.of()));
        }

        ObjectNeighbourhood.Incoming hasTask =
                incomingNamed(neighbourhood(objects, TASK_IRI, task.id(), 12), "hasTask");

        assertThat(hasTask.total()).isEqualTo(1);
        assertThat(hasTask.complete()).isFalse();
    }

    @Test
    void incomingIncludesRelationshipsToSupertypes() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of());
        ObjectView review = view(REVIEW_IRI, ObjectId.random(), Map.of(REVIEWS_IRI, Value.ref(task.id())));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(task);
        objects.add(review);

        ObjectNeighbourhood.Incoming reviews =
                incomingNamed(neighbourhood(objects, TASK_IRI, task.id(), 12), "reviews");

        assertThat(reviews.sourceType()).isEqualTo("Review");
        assertThat(reviews.total()).isEqualTo(1);
    }

    @Test
    void relationshipDeclaredOnSupertypeAppearsOnce() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of());
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(task);
        objects.add(view(
                SPECIAL_PROJECT_IRI,
                ObjectId.random(),
                Map.of(HAS_TASK_IRI, Value.list(List.of(Value.ref(task.id()))))));

        List<ObjectNeighbourhood.Incoming> groups =
                incomingAll(neighbourhood(objects, TASK_IRI, task.id(), 12), "hasTask");

        assertThat(groups).hasSize(1);
        assertThat(groups.get(0).sourceType()).isEqualTo("Project");
        assertThat(groups.get(0).total()).isEqualTo(1);
    }

    @Test
    void emptyIncomingIsOmittedWhenComplete() {
        ObjectView person = view(PERSON_IRI, ObjectId.random(), Map.of(NAME_IRI, text("Ada")));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(person);

        ObjectNeighbourhood.Neighbourhood result = neighbourhood(objects, PERSON_IRI, person.id(), 12);

        assertThat(result.incoming()).isEmpty();
    }

    @Test
    void refusedRelationshipIsSkipped() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of());
        ObjectView review = view(REVIEW_IRI, ObjectId.random(), Map.of(REVIEWS_IRI, Value.ref(task.id())));
        ObjectView project =
                view(PROJECT_IRI, ObjectId.random(), Map.of(HAS_TASK_IRI, Value.list(List.of(Value.ref(task.id())))));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of(REVIEWS_IRI));
        objects.add(task);
        objects.add(review);
        objects.add(project);

        ObjectNeighbourhood.Neighbourhood result = neighbourhood(objects, TASK_IRI, task.id(), 12);

        assertThat(result.incoming())
                .extracting(ObjectNeighbourhood.Incoming::relationship)
                .containsExactly("hasTask");
    }

    @Test
    void limitIsCapped() {
        ObjectView person = view(PERSON_IRI, ObjectId.random(), Map.of(NAME_IRI, text("Ada")));
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(person);
        for (int i = 0; i < 60; i++) {
            objects.add(view(TASK_IRI, ObjectId.random(), Map.of(ASSIGNED_TO_IRI, Value.ref(person.id()))));
        }

        ObjectNeighbourhood.Incoming assigned =
                incomingNamed(neighbourhood(objects, PERSON_IRI, person.id(), 500), "assignedTo");

        assertThat(assigned.total()).isEqualTo(60);
        assertThat(assigned.items()).hasSize(50);
        assertThat(objects.browses)
                .anySatisfy(query -> assertThat(query.page().size()).isEqualTo(50));
    }

    @Test
    void depthTwoIsInvalid() {
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of());
        FakeObjectQueryService objects = new FakeObjectQueryService(Set.of());
        objects.add(task);
        ObjectNeighbourhood service = new ObjectNeighbourhood(objects, new FakeMetaModelService());

        assertThatThrownBy(() -> service.of(SCOPE, TASK_IRI, task.id(), 12, 2))
                .isInstanceOfSatisfying(
                        InvalidQueryException.class,
                        exception -> assertThat(exception.violations())
                                .extracting(Violation::path)
                                .containsExactly("depth"));
    }

    private static ObjectNeighbourhood.Neighbourhood neighbourhood(
            FakeObjectQueryService objects, String type, ObjectId id, int limit) {
        return new ObjectNeighbourhood(objects, new FakeMetaModelService()).of(SCOPE, type, id, limit, 1);
    }

    private static ObjectNeighbourhood.Outgoing outgoingNamed(ObjectNeighbourhood.Neighbourhood result, String name) {
        return result.outgoing().stream()
                .filter(group -> group.relationship().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static ObjectNeighbourhood.Incoming incomingNamed(ObjectNeighbourhood.Neighbourhood result, String name) {
        return result.incoming().stream()
                .filter(group -> group.relationship().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static List<ObjectNeighbourhood.Incoming> incomingAll(
            ObjectNeighbourhood.Neighbourhood result, String name) {
        return result.incoming().stream()
                .filter(group -> group.relationship().equals(name))
                .toList();
    }

    private static RelationshipDefinition relationship(
            String iri, String label, Cardinality cardinality, String target) {
        return new RelationshipDefinition(
                iri,
                label,
                cardinality,
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                target,
                Optional.empty(),
                false);
    }

    private static Value text(String value) {
        return Value.text(value);
    }

    private static ObjectView view(String typeIri, ObjectId id, Map<String, Value> properties) {
        Map<PropertyRef, Value> keyed = new LinkedHashMap<>();
        properties.forEach((iri, value) -> keyed.put(new PropertyRef(iri), value));
        return new ObjectView(
                id,
                new TypeRef(typeIri),
                TenantId.DEFAULT,
                1L,
                Optional.empty(),
                keyed,
                new Audit(NOW, "alice", NOW, "alice"),
                false);
    }

    /** Whether {@code typeIri} is {@code ancestorIri} or one of its transitive subtypes in the fixture schema. */
    private static boolean isA(String typeIri, String ancestorIri) {
        if (typeIri.equals(ancestorIri)) {
            return true;
        }
        return SCHEMA.type(typeIri)
                .map(type -> type.superTypes().stream().anyMatch(superIri -> isA(superIri, ancestorIri)))
                .orElse(false);
    }

    private static boolean holds(ObjectView view, BrowseQuery.Filter filter) {
        Value value = view.properties().get(new PropertyRef(filter.property()));
        return filter.operator().equals("eq")
                && value instanceof ReferenceValue reference
                && reference
                        .target()
                        .value()
                        .toString()
                        .equals(filter.rawValue().orElseThrow());
    }

    /**
     * Serves the views it holds. A browse answers with the held views of the type or a subtype that match its
     * equality filters. It returns one page at a time and the total of all matches. A refused filter property throws,
     * as the released query adapter does for a property the ontology does not allow.
     */
    private static final class FakeObjectQueryService implements ObjectQueryService {

        private final Map<ObjectId, ObjectView> objects = new LinkedHashMap<>();
        private final Set<String> refusedFilters;
        private final List<BrowseQuery> browses = new ArrayList<>();

        FakeObjectQueryService(Set<String> refusedFilters) {
            this.refusedFilters = refusedFilters;
        }

        void add(ObjectView view) {
            objects.put(view.id(), view);
        }

        @Override
        public QueryResult browse(Scope scope, String type, BrowseQuery query) {
            browses.add(query);
            for (BrowseQuery.Filter filter : query.filters()) {
                if (refusedFilters.contains(filter.property())) {
                    throw new InvalidQueryException(List.of(new Violation(filter.property(), "not filterable")));
                }
            }
            List<ObjectView> matches = objects.values().stream()
                    .filter(view -> isA(view.type().iri(), type))
                    .filter(view -> query.filters().stream().allMatch(filter -> holds(view, filter)))
                    .toList();
            Page page = query.page();
            List<ObjectView> items = matches.stream()
                    .skip((long) page.number() * page.size())
                    .limit(page.size())
                    .toList();
            return new QueryResult(items, matches.size(), Map.of());
        }

        @Override
        public ObjectView read(Scope scope, String type, ObjectId id) {
            ObjectView view = objects.get(id);
            if (view == null || !isA(view.type().iri(), type)) {
                throw new ObjectNotFoundException(id);
            }
            return view;
        }
    }

    /** Describes the fixture schema and nothing else. */
    private static final class FakeMetaModelService implements MetaModelService {

        @Override
        public Schema schema(Scope scope) {
            return SCHEMA;
        }

        @Override
        public Schema browsableSchema(Scope scope) {
            throw new UnsupportedOperationException("not used by these tests");
        }

        @Override
        public Behaviour behaviour(Scope scope) {
            throw new UnsupportedOperationException("not used by these tests");
        }

        @Override
        public TypeDescription describeType(Scope scope, String nameOrIri) {
            throw new UnsupportedOperationException("not used by these tests");
        }

        @Override
        public OntologyReport reload(Scope scope) {
            throw new UnsupportedOperationException("not used by these tests");
        }
    }
}
