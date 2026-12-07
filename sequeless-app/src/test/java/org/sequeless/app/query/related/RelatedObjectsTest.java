package org.sequeless.app.query.related;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import org.junit.jupiter.api.Test;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ObjectNotFoundException;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.Audit;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.spi.object.TypeRef;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;

/**
 * Proves the expansion rules of {@link RelatedObjects} against a fake query service. It covers the stored order,
 * skipped deleted targets, one read per distinct target, the refusals, and empty arrays.
 */
class RelatedObjectsTest {

    private static final String NS = "https://sequeless.dev/ns/bo#";
    private static final String TASK_IRI = NS + "Task";
    private static final String PROJECT_IRI = NS + "Project";
    private static final String PERSON_IRI = NS + "Person";
    private static final String ASSIGNED_TO_IRI = NS + "assignedTo";
    private static final String HAS_TASK_IRI = NS + "hasTask";
    private static final String OWNER_IRI = NS + "owner";
    private static final String SPONSOR_IRI = NS + "sponsor";
    private static final String REVIEWER_IRI = NS + "reviewer";
    private static final String TITLE_IRI = NS + "title";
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
            false,
            DisplayHints.none(),
            Datatype.STRING);

    private static final RelationshipDefinition ASSIGNED_TO =
            relationship(ASSIGNED_TO_IRI, "Assigned To", Cardinality.atMost(1), PERSON_IRI);
    private static final RelationshipDefinition HAS_TASK =
            relationship(HAS_TASK_IRI, "Has Task", new Cardinality(0, OptionalInt.empty()), TASK_IRI);
    private static final RelationshipDefinition OWNER =
            relationship(OWNER_IRI, "Owner", Cardinality.atMost(1), PERSON_IRI);
    private static final RelationshipDefinition SPONSOR =
            relationship(SPONSOR_IRI, "Sponsor", Cardinality.atMost(1), PERSON_IRI);
    private static final RelationshipDefinition REVIEWER =
            relationship(REVIEWER_IRI, "Reviewer", Cardinality.atMost(1), PERSON_IRI);

    private static final TypeDefinition TASK =
            new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(TITLE, ASSIGNED_TO), DisplayHints.none(), false);
    private static final TypeDefinition PROJECT = new TypeDefinition(
            PROJECT_IRI,
            "Project",
            List.of(),
            List.of(TITLE, HAS_TASK, OWNER, SPONSOR, REVIEWER),
            DisplayHints.none(),
            false);

    @Test
    void expandsASingleValuedRelationship() {
        ObjectId personId = ObjectId.random();
        ObjectView ada = view(PERSON_IRI, personId, Map.of());
        ObjectView task = view(TASK_IRI, ObjectId.random(), Map.of(ASSIGNED_TO_IRI, ref(personId)));
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of(ada)));

        Map<ObjectId, Map<String, List<ObjectView>>> result =
                related.expand(SCOPE, TASK, List.of(task), List.of("assignedTo"));

        assertThat(result.get(task.id()).get("assignedTo")).containsExactly(ada);
    }

    @Test
    void expandsARepeatableRelationshipInStoredOrder() {
        ObjectView first = taskView();
        ObjectView second = taskView();
        ObjectView third = taskView();
        ObjectId projectId = ObjectId.random();
        ObjectView project = view(
                PROJECT_IRI,
                projectId,
                Map.of(HAS_TASK_IRI, Value.list(List.of(ref(second.id()), ref(first.id()), ref(third.id())))));
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of(first, second, third)));

        Map<ObjectId, Map<String, List<ObjectView>>> result =
                related.expand(SCOPE, PROJECT, List.of(project), List.of("hasTask"));

        assertThat(result.get(projectId).get("hasTask")).containsExactly(second, first, third);
    }

    @Test
    void skipsDeletedTargets() {
        ObjectView first = taskView();
        ObjectView third = taskView();
        ObjectId deleted = ObjectId.random();
        ObjectView project = view(
                PROJECT_IRI,
                ObjectId.random(),
                Map.of(HAS_TASK_IRI, Value.list(List.of(ref(first.id()), ref(deleted), ref(third.id())))));
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of(first, third)));

        Map<ObjectId, Map<String, List<ObjectView>>> result =
                related.expand(SCOPE, PROJECT, List.of(project), List.of("hasTask"));

        assertThat(result.get(project.id()).get("hasTask")).containsExactly(first, third);
    }

    @Test
    void readsEachDistinctTargetOnce() {
        ObjectId personId = ObjectId.random();
        ObjectView ada = view(PERSON_IRI, personId, Map.of());
        ObjectView first = view(PROJECT_IRI, ObjectId.random(), Map.of(OWNER_IRI, ref(personId)));
        ObjectView second = view(PROJECT_IRI, ObjectId.random(), Map.of(OWNER_IRI, ref(personId)));
        FakeObjectQueryService objects = new FakeObjectQueryService(List.of(ada));
        RelatedObjects related = new RelatedObjects(objects);

        Map<ObjectId, Map<String, List<ObjectView>>> result =
                related.expand(SCOPE, PROJECT, List.of(first, second), List.of("owner"));

        assertThat(objects.readsOf(personId)).isEqualTo(1);
        assertThat(result.get(first.id()).get("owner")).containsExactly(ada);
        assertThat(result.get(second.id()).get("owner")).containsExactly(ada);
    }

    @Test
    void unknownNameIsInvalidQuery() {
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of()));
        ObjectView project = view(PROJECT_IRI, ObjectId.random(), Map.of());

        assertThatThrownBy(() -> related.expand(SCOPE, PROJECT, List.of(project), List.of("nope")))
                .isInstanceOfSatisfying(
                        InvalidQueryException.class,
                        exception -> assertThat(exception.violations())
                                .extracting(violation -> violation.message())
                                .containsExactly("Unknown relationship 'nope'"));
    }

    @Test
    void attributeNameIsInvalidQuery() {
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of()));
        ObjectView project = view(PROJECT_IRI, ObjectId.random(), Map.of());

        assertThatThrownBy(() -> related.expand(SCOPE, PROJECT, List.of(project), List.of("title")))
                .isInstanceOfSatisfying(
                        InvalidQueryException.class,
                        exception -> assertThat(exception.violations())
                                .extracting(violation -> violation.message())
                                .containsExactly("Unknown relationship 'title'"));
    }

    @Test
    void moreThanThreeNamesIsInvalidQuery() {
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of()));
        ObjectView project = view(PROJECT_IRI, ObjectId.random(), Map.of());

        assertThatThrownBy(() -> related.expand(
                        SCOPE, PROJECT, List.of(project), List.of("hasTask", "owner", "sponsor", "reviewer")))
                .isInstanceOfSatisfying(
                        InvalidQueryException.class,
                        exception -> assertThat(exception.violations())
                                .extracting(violation -> violation.message())
                                .containsExactly("expand accepts at most 3 relationships"));
    }

    @Test
    void moreThanTwoHundredTargetsIsInvalidQuery() {
        List<Value> targets = new ArrayList<>();
        for (int i = 0; i < 201; i++) {
            targets.add(ref(ObjectId.random()));
        }
        ObjectView project = view(PROJECT_IRI, ObjectId.random(), Map.of(HAS_TASK_IRI, Value.list(targets)));
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of()));

        assertThatThrownBy(() -> related.expand(SCOPE, PROJECT, List.of(project), List.of("hasTask")))
                .isInstanceOfSatisfying(
                        InvalidQueryException.class,
                        exception -> assertThat(exception.violations())
                                .extracting(violation -> violation.message())
                                .containsExactly("expand reaches more than 200 related objects"));
    }

    @Test
    void rowsWithoutValueGetAnEmptyArray() {
        ObjectView project = view(PROJECT_IRI, ObjectId.random(), Map.of());
        RelatedObjects related = new RelatedObjects(new FakeObjectQueryService(List.of()));

        Map<ObjectId, Map<String, List<ObjectView>>> result =
                related.expand(SCOPE, PROJECT, List.of(project), List.of("owner"));

        assertThat(result.get(project.id())).containsOnlyKeys("owner");
        assertThat(result.get(project.id()).get("owner")).isEmpty();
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

    private static ObjectView taskView() {
        return view(TASK_IRI, ObjectId.random(), Map.of());
    }

    private static ObjectView view(String typeIri, ObjectId id, Map<String, Value> properties) {
        Map<PropertyRef, Value> keyed = new HashMap<>();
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

    private static Value ref(ObjectId id) {
        return Value.ref(id);
    }

    /** Serves the views it holds by id; any other id reads as deleted. Counts the reads each id receives. */
    private static final class FakeObjectQueryService implements ObjectQueryService {

        private final Map<ObjectId, ObjectView> objects = new HashMap<>();
        private final Map<ObjectId, Integer> reads = new HashMap<>();

        FakeObjectQueryService(List<ObjectView> views) {
            views.forEach(view -> objects.put(view.id(), view));
        }

        @Override
        public QueryResult browse(Scope scope, String type, BrowseQuery query) {
            throw new UnsupportedOperationException("not used by these tests");
        }

        @Override
        public ObjectView read(Scope scope, String type, ObjectId id) {
            reads.merge(id, 1, Integer::sum);
            ObjectView view = objects.get(id);
            if (view == null) {
                throw new ObjectNotFoundException(id);
            }
            return view;
        }

        int readsOf(ObjectId id) {
            return reads.getOrDefault(id, 0);
        }
    }
}
