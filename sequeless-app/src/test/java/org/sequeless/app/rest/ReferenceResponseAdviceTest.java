package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ReferenceLabelResolver;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.query.api.Audit;
import org.sequeless.query.api.ObjectView;
import org.sequeless.query.api.PropertyRef;
import org.sequeless.query.api.QueryService;
import org.sequeless.query.api.ReadRequest;
import org.sequeless.query.api.TypeRef;

class ReferenceResponseAdviceTest {

    private static final String NS = "https://sequeless.dev/ns/ref#";
    private static final String TASK_IRI = NS + "Task";
    private static final String PERSON_IRI = NS + "Person";
    private static final String ASSIGNED_TO_IRI = NS + "assignedTo";
    private static final String REVIEWERS_IRI = NS + "reviewers";
    private static final String NAME_IRI = NS + "name";
    private static final Instant NOW = Instant.parse("2026-12-07T08:00:00Z");

    private static final UUID TASK_ID = UUID.fromString("5a6b7c8d-0000-4000-8000-000000000001");
    private static final UUID OTHER_TASK_ID = UUID.fromString("5a6b7c8d-0000-4000-8000-000000000002");
    private static final UUID ADA_ID = UUID.fromString("0c1d2e3f-0000-4000-8000-000000000001");
    private static final UUID BEA_ID = UUID.fromString("0c1d2e3f-0000-4000-8000-000000000002");
    private static final UUID ABSENT_ID = UUID.fromString("0c1d2e3f-0000-4000-8000-000000000004");

    private final MetaModelService metaModelService = mock(MetaModelService.class);
    private final QueryService queryService = mock(QueryService.class);
    private final Map<ObjectId, ObjectView> views = new HashMap<>();
    private ReferenceResponseAdvice advice;

    @BeforeEach
    void setUp() {
        when(metaModelService.schema(any())).thenReturn(schema());
        when(queryService.read(any(), any()))
                .thenAnswer(
                        invocation -> Optional.ofNullable(views.get(((ReadRequest) invocation.getArgument(1)).id())));
        advice = new ReferenceResponseAdvice(
                new ReferenceAnnotator(metaModelService, new ReferenceLabelResolver(queryService)));
    }

    @Test
    void addsReferenceForASingleValuedRelationship() {
        views.put(id(ADA_ID), person(ADA_ID, "Ada Lovelace"));

        BusinessObjectResponse result = annotated(task(TASK_ID, Map.<String, Object>of("assignedTo", ADA_ID)));

        assertThat(result.properties()).containsEntry("assignedTo", ADA_ID);
        assertThat(result.references())
                .containsEntry("assignedTo", new ReferenceResponse(ADA_ID, "Person", "Ada Lovelace"));
    }

    @Test
    void addsArrayForARepeatableRelationship() {
        views.put(id(ADA_ID), person(ADA_ID, "Ada Lovelace"));
        views.put(id(BEA_ID), person(BEA_ID, null));

        BusinessObjectResponse result =
                annotated(task(TASK_ID, Map.<String, Object>of("reviewers", List.of(ADA_ID, BEA_ID))));

        assertThat(result.references())
                .containsEntry(
                        "reviewers",
                        List.of(
                                new ReferenceResponse(ADA_ID, "Person", "Ada Lovelace"),
                                new ReferenceResponse(BEA_ID, "Person", null)));
    }

    @Test
    void relationshipWithoutValueHasNoKey() {
        BusinessObjectResponse result = annotated(task(TASK_ID, Map.of()));

        assertThat(result.references()).isEmpty();
    }

    @Test
    void rewritesEveryItemOfABrowsePage() {
        views.put(id(ADA_ID), person(ADA_ID, "Ada Lovelace"));
        QueryResultResponse page = new QueryResultResponse(
                List.of(
                        task(TASK_ID, Map.<String, Object>of("assignedTo", ADA_ID)),
                        task(OTHER_TASK_ID, Map.<String, Object>of("assignedTo", ADA_ID))),
                0,
                20,
                2L,
                1,
                Map.of());

        QueryResultResponse result = (QueryResultResponse) advice.beforeBodyWrite(page, null, null, null, null, null);

        assertThat(result.items()).hasSize(2);
        assertThat(result.items())
                .allSatisfy(item -> assertThat(item.references())
                        .containsEntry("assignedTo", new ReferenceResponse(ADA_ID, "Person", "Ada Lovelace")));
        assertThat(result.totalItems()).isEqualTo(2L);
    }

    @Test
    void ignoresOtherBodies() {
        String text = "not an object";
        List<String> list = List.of("x");

        assertThat(advice.beforeBodyWrite(text, null, null, null, null, null)).isSameAs(text);
        assertThat(advice.beforeBodyWrite(list, null, null, null, null, null)).isSameAs(list);
        assertThat(advice.beforeBodyWrite(null, null, null, null, null, null)).isNull();
    }

    @Test
    void annotateAllResolvesDistinctIdsOnce() {
        views.put(id(ADA_ID), person(ADA_ID, "Ada Lovelace"));
        views.put(id(BEA_ID), person(BEA_ID, "Bea"));
        ReferenceAnnotator annotator =
                new ReferenceAnnotator(metaModelService, new ReferenceLabelResolver(queryService));

        List<BusinessObjectResponse> result = annotator.annotateAll(List.of(
                task(TASK_ID, Map.of("assignedTo", ADA_ID, "reviewers", List.of(ADA_ID, BEA_ID))),
                task(OTHER_TASK_ID, Map.of("assignedTo", ADA_ID, "reviewers", List.of(ADA_ID)))));

        assertThat(result).hasSize(2);
        verify(queryService, times(1)).read(any(), eq(new ReadRequest(id(ADA_ID))));
        verify(queryService, times(1)).read(any(), eq(new ReadRequest(id(BEA_ID))));
    }

    @Test
    void unreadableTargetKeepsIdAndDeclaredRangeType() {
        BusinessObjectResponse result = annotated(task(TASK_ID, Map.<String, Object>of("assignedTo", ABSENT_ID)));

        assertThat(result.references()).containsEntry("assignedTo", new ReferenceResponse(ABSENT_ID, "Person", null));
    }

    // --- fixtures --------------------------------------------------------------------------------

    private BusinessObjectResponse annotated(BusinessObjectResponse response) {
        return (BusinessObjectResponse) advice.beforeBodyWrite(response, null, null, null, null, null);
    }

    private static BusinessObjectResponse task(UUID id, Map<String, Object> properties) {
        return new BusinessObjectResponse(
                id,
                "Task",
                TASK_IRI,
                1L,
                null,
                properties,
                new BusinessObjectResponse.AuditResponse(NOW, "alice", NOW, "alice"));
    }

    private static ObjectView person(UUID id, String name) {
        Map<PropertyRef, Value> properties =
                name == null ? Map.of() : Map.of(new PropertyRef(NAME_IRI), Value.text(name));
        return new ObjectView(
                id(id),
                new TypeRef(PERSON_IRI),
                TenantId.DEFAULT,
                1L,
                Optional.empty(),
                properties,
                new Audit(NOW, "alice", NOW, "alice"),
                false);
    }

    private static ObjectId id(UUID value) {
        return new ObjectId(value);
    }

    private static Schema schema() {
        AttributeDefinition name = new AttributeDefinition(
                NAME_IRI,
                "Name",
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                true,
                DisplayHints.none(),
                Datatype.STRING);
        TypeDefinition person =
                new TypeDefinition(PERSON_IRI, "Person", List.of(), List.of(name), DisplayHints.none(), false);
        RelationshipDefinition assignedTo = new RelationshipDefinition(
                ASSIGNED_TO_IRI,
                "Assigned To",
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                PERSON_IRI,
                Optional.empty(),
                false);
        RelationshipDefinition reviewers = new RelationshipDefinition(
                REVIEWERS_IRI,
                "Reviewers",
                new Cardinality(0, OptionalInt.empty()),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                PERSON_IRI,
                Optional.empty(),
                false);
        TypeDefinition task = new TypeDefinition(
                TASK_IRI, "Task", List.of(), List.of(assignedTo, reviewers), DisplayHints.none(), false);
        return new Schema(
                new OntologyVersion(1),
                "https://sequeless.dev/ns/ref",
                Optional.empty(),
                Map.of(),
                List.of(person, task));
    }
}
