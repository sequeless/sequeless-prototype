package org.sequeless.app.query.suggest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.function.Function;
import org.junit.jupiter.api.Test;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.app.query.suggest.ValueSuggestions.RangeResult;
import org.sequeless.app.query.suggest.ValueSuggestions.SuggestionResult;
import org.sequeless.app.query.suggest.ValueSuggestions.SuggestionResult.Item;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.api.OntologyReport;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.schema.api.AggregateFunction;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.Audit;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.spi.object.TypeRef;
import org.sequeless.spi.query.FacetBucket;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.api.TypeDescription;
import org.sequeless.store.core.api.TypeNotFoundException;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.Violation;

/**
 * Exercises {@link ValueSuggestions} against a fake {@link ObjectQueryService} that records every {@link BrowseQuery}
 * and answers with canned results, and a fake {@link MetaModelService} that describes one small ontology.
 */
class ValueSuggestionsTest {

    private static final String NS = "https://sequeless.org/ns/bo#";
    private static final String TASK_IRI = NS + "Task";
    private static final String PERSON_IRI = NS + "Person";
    private static final String STATUS_IRI = NS + "status";
    private static final String PRIORITY_IRI = NS + "priority";
    private static final String HOURS_IRI = NS + "estimatedHours";
    private static final String DUE_IRI = NS + "dueDate";
    private static final String CREATED_IRI = NS + "createdAt";
    private static final String ACTIVE_IRI = NS + "active";
    private static final String NOTE_IRI = NS + "note";
    private static final String TITLE_IRI = NS + "title";
    private static final String ASSIGNED_TO_IRI = NS + "assignedTo";
    private static final String OPEN_TASK_COUNT_IRI = NS + "openTaskCount";
    private static final String EMAIL_IRI = NS + "email";

    private static final Scope SCOPE = new Scope(new TenantId("acme"), new Principal("alice", Set.of("member")));
    private static final Instant NOW = Instant.parse("2026-12-01T00:00:00Z");
    private static final Cardinality SCALAR = Cardinality.atMost(1);
    private static final Cardinality UNBOUNDED = new Cardinality(0, OptionalInt.empty());

    /** A rollup that is not materialised, so filtering and sorting it is refused. */
    private static final DerivationRule NOT_MATERIALISED = new RollupRule(
            TASK_IRI, NS + "belongsToProject", AggregateFunction.COUNT, Optional.empty(), Optional.empty(), false);

    private static final AttributeDefinition STATUS = attribute("status", Datatype.STRING, SCALAR, true, true);
    private static final AttributeDefinition PRIORITY = attribute("priority", Datatype.INTEGER, SCALAR, false, true);
    private static final AttributeDefinition HOURS = attribute("estimatedHours", Datatype.DECIMAL, SCALAR, false, true);
    private static final AttributeDefinition DUE = attribute("dueDate", Datatype.DATE, SCALAR, false, true);
    private static final AttributeDefinition CREATED = attribute("createdAt", Datatype.DATE_TIME, SCALAR, false, true);
    private static final AttributeDefinition ACTIVE = attribute("active", Datatype.BOOLEAN, SCALAR, false, true);
    private static final AttributeDefinition NOTE = attribute("note", Datatype.STRING, SCALAR, false, false);
    private static final AttributeDefinition TITLE = attribute("title", Datatype.STRING, UNBOUNDED, false, true);
    private static final AttributeDefinition OPEN_TASK_COUNT =
            attribute("openTaskCount", Datatype.INTEGER, SCALAR, false, true);
    private static final AttributeDefinition EMAIL = attribute("email", Datatype.STRING, SCALAR, false, true);
    private static final RelationshipDefinition ASSIGNED_TO = new RelationshipDefinition(
            ASSIGNED_TO_IRI,
            "assignedTo",
            SCALAR,
            true,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            PERSON_IRI,
            Optional.empty(),
            false);

    private static final TypeDefinition TASK = new TypeDefinition(
            TASK_IRI,
            "Task",
            List.of(),
            List.<PropertyDefinition>of(
                    STATUS, PRIORITY, HOURS, DUE, CREATED, ACTIVE, NOTE, TITLE, ASSIGNED_TO, OPEN_TASK_COUNT),
            DisplayHints.none(),
            false);
    private static final TypeDefinition PERSON =
            new TypeDefinition(PERSON_IRI, "Person", List.of(), List.of(EMAIL), DisplayHints.none(), false);
    private static final Schema SCHEMA = new Schema(
            new OntologyVersion(1),
            NS.substring(0, NS.length() - 1),
            Optional.empty(),
            Map.of(),
            List.of(TASK, PERSON));

    // --- suggestions on a facet property -----------------------------------------------------

    @Test
    void facetPropertyReturnsExactCounts() {
        FakeObjectQueryService objects =
                new FakeObjectQueryService(query -> facets(STATUS_IRI, bucket("OPEN", 3), bucket("CLOSED", 1)));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Task", "status", null, 10);

        assertThat(result.property()).isEqualTo("status");
        assertThat(result.approximate()).isFalse();
        assertThat(result.items()).containsExactly(new Item("OPEN", null, 3L), new Item("CLOSED", null, 1L));
        assertThat(objects.queries).hasSize(1);
        BrowseQuery query = objects.queries.getFirst();
        assertThat(query.filters()).isEmpty();
        assertThat(query.sorts()).isEmpty();
        assertThat(query.page()).isEqualTo(new Page(0, 1));
        assertThat(query.facets()).containsExactly(STATUS_IRI);
    }

    @Test
    void facetPrefixIsCaseInsensitive() {
        FakeObjectQueryService objects = new FakeObjectQueryService(
                query -> facets(STATUS_IRI, bucket("OPEN", 3), bucket("CLOSED", 1), bucket("ON_HOLD", 2)));
        ValueSuggestions suggestions = new ValueSuggestions(objects, new FakeMetaModelService());

        assertThat(suggestions.suggest(SCOPE, "Task", "status", "op", 10).items())
                .extracting(Item::value)
                .containsExactly("OPEN");
        assertThat(suggestions.suggest(SCOPE, "Task", "status", "ON", 10).items())
                .extracting(Item::value)
                .containsExactly("ON_HOLD");
        assertThat(suggestions.suggest(SCOPE, "Task", "status", "on_", 10).items())
                .extracting(Item::value)
                .containsExactly("ON_HOLD");
    }

    @Test
    void facetItemsAreCutAtLimit() {
        FakeObjectQueryService objects = new FakeObjectQueryService(
                query -> facets(STATUS_IRI, bucket("A", 5), bucket("B", 4), bucket("C", 3), bucket("D", 2)));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Task", "status", null, 2);

        assertThat(result.items()).containsExactly(new Item("A", null, 5L), new Item("B", null, 4L));
    }

    // --- suggestions by scanning ---------------------------------------------------------------

    @Test
    void stringScanUsesStartswithAndSortAscending() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items(
                object(EMAIL_IRI, Value.text("ada@example.test")), object(EMAIL_IRI, Value.text("alan@example.test"))));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Person", "email", "a", 10);

        assertThat(result.items()).extracting(Item::value).containsExactly("ada@example.test", "alan@example.test");
        BrowseQuery query = objects.queries.getFirst();
        assertThat(query.filters())
                .containsExactly(new BrowseQuery.Filter(
                        EMAIL_IRI, PropertyOperators.token(Operator.STARTS_WITH), Optional.of("a")));
        assertThat(query.sorts()).containsExactly(new BrowseQuery.SortKey(EMAIL_IRI, "asc"));
        assertThat(query.page()).isEqualTo(new Page(0, 200));
        assertThat(query.facets()).isEmpty();
    }

    @Test
    void stringScanDeduplicatesAndKeepsOrder() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items(
                object(EMAIL_IRI, Value.text("alan@example.test")),
                object(EMAIL_IRI, Value.text("ada@example.test")),
                object(EMAIL_IRI, Value.text("alan@example.test")),
                object(EMAIL_IRI, Value.text("bea@example.test"))));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Person", "email", null, 10);

        assertThat(result.items())
                .extracting(Item::value)
                .containsExactly("alan@example.test", "ada@example.test", "bea@example.test");
        assertThat(objects.queries.getFirst().filters()).isEmpty();
    }

    @Test
    void integerScanFiltersPrefixInTheApplication() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items(
                object(PRIORITY_IRI, Value.integer(10)),
                object(PRIORITY_IRI, Value.integer(2)),
                object(PRIORITY_IRI, Value.integer(11)),
                object(PRIORITY_IRI, Value.integer(3))));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Task", "priority", "1", 10);

        assertThat(result.items()).extracting(Item::value).containsExactly("10", "11");
        BrowseQuery query = objects.queries.getFirst();
        assertThat(query.filters()).isEmpty();
        assertThat(query.sorts()).containsExactly(new BrowseQuery.SortKey(PRIORITY_IRI, "asc"));
    }

    @Test
    void unsortablePropertyScansWithoutSort() {
        FakeObjectQueryService objects =
                new FakeObjectQueryService(query -> items(object(NOTE_IRI, Value.text("first note"))));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Task", "note", null, 10);

        assertThat(result.items()).extracting(Item::value).containsExactly("first note");
        assertThat(objects.queries.getFirst().sorts()).isEmpty();
    }

    @Test
    void scanIsFlaggedApproximate() {
        FakeObjectQueryService objects =
                new FakeObjectQueryService(query -> items(object(EMAIL_IRI, Value.text("ada@example.test"))));

        SuggestionResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).suggest(SCOPE, "Person", "email", null, 10);

        assertThat(result.approximate()).isTrue();
        assertThat(result.items()).allSatisfy(item -> assertThat(item.count()).isNull());
    }

    // --- refusals ------------------------------------------------------------------------------

    @Test
    void relationshipIsRefused() {
        assertRefused("Task", "assignedTo", ASSIGNED_TO_IRI);
    }

    @Test
    void multiValuedIsRefused() {
        assertRefused("Task", "title", TITLE_IRI);
    }

    @Test
    void unknownPropertyIsRefused() {
        assertRefused("Task", "nope", "nope");
    }

    @Test
    void notMaterialisedDerivedPropertyIsRefused() {
        assertRefused("Task", "openTaskCount", OPEN_TASK_COUNT_IRI);
    }

    @Test
    void limitIsCappedAtFifty() {
        List<FacetBucket> many = new ArrayList<>();
        for (int index = 0; index < 60; index++) {
            many.add(bucket("VALUE" + index, 60 - index));
        }
        FakeObjectQueryService objects =
                new FakeObjectQueryService(query -> facets(STATUS_IRI, many.toArray(FacetBucket[]::new)));
        ValueSuggestions suggestions = new ValueSuggestions(objects, new FakeMetaModelService());

        assertThat(suggestions.suggest(SCOPE, "Task", "status", null, 500).items())
                .hasSize(50);
        assertThat(suggestions.suggest(SCOPE, "Task", "status", null, 0).items())
                .hasSize(1);
    }

    // --- ranges --------------------------------------------------------------------------------

    @Test
    void rangeUsesNotNullAndBothDirections() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> {
            boolean ascending = query.sorts().getFirst().direction().equals("asc");
            BigDecimal hours = ascending ? new BigDecimal("0.5") : new BigDecimal("120");
            return items(object(HOURS_IRI, Value.decimal(hours)));
        });

        RangeResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).range(SCOPE, "Task", "estimatedHours");

        assertThat(result.property()).isEqualTo("estimatedHours");
        assertThat(result.min()).isEqualTo("0.5");
        assertThat(result.max()).isEqualTo("120");
        assertThat(result.approximate()).isFalse();
        assertThat(objects.queries).hasSize(2);
        BrowseQuery ascending = objects.queries.get(0);
        BrowseQuery descending = objects.queries.get(1);
        assertThat(ascending.sorts()).containsExactly(new BrowseQuery.SortKey(HOURS_IRI, "asc"));
        assertThat(descending.sorts()).containsExactly(new BrowseQuery.SortKey(HOURS_IRI, "desc"));
        for (BrowseQuery query : objects.queries) {
            assertThat(query.filters())
                    .containsExactly(new BrowseQuery.Filter(
                            HOURS_IRI, PropertyOperators.token(Operator.NOT_NULL), Optional.empty()));
            assertThat(query.page()).isEqualTo(new Page(0, 1));
        }
    }

    @Test
    void rangeOfEmptySetIsNull() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items());

        RangeResult result =
                new ValueSuggestions(objects, new FakeMetaModelService()).range(SCOPE, "Task", "estimatedHours");

        assertThat(result.min()).isNull();
        assertThat(result.max()).isNull();
        assertThat(result.approximate()).isFalse();
    }

    @Test
    void rangeRefusesStringAndBoolean() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items());
        ValueSuggestions suggestions = new ValueSuggestions(objects, new FakeMetaModelService());

        InvalidQueryException onString =
                catchThrowableOfType(() -> suggestions.range(SCOPE, "Task", "status"), InvalidQueryException.class);
        InvalidQueryException onBoolean =
                catchThrowableOfType(() -> suggestions.range(SCOPE, "Task", "active"), InvalidQueryException.class);

        assertThat(onString.violations()).extracting(Violation::path).containsExactly(STATUS_IRI);
        assertThat(onBoolean.violations()).extracting(Violation::path).containsExactly(ACTIVE_IRI);
        assertThat(objects.queries).isEmpty();
    }

    @Test
    void dateTimeTextIsIso() {
        FakeObjectQueryService objects = new FakeObjectQueryService(
                query -> items(object(CREATED_IRI, Value.dateTime(Instant.parse("2026-01-02T03:04:05Z")))));
        ValueSuggestions suggestions = new ValueSuggestions(objects, new FakeMetaModelService());

        assertThat(suggestions.range(SCOPE, "Task", "createdAt").min()).isEqualTo("2026-01-02T03:04:05Z");

        FakeObjectQueryService dates =
                new FakeObjectQueryService(query -> items(object(DUE_IRI, Value.date(LocalDate.of(2026, 6, 1)))));
        assertThat(new ValueSuggestions(dates, new FakeMetaModelService())
                        .range(SCOPE, "Task", "dueDate")
                        .max())
                .isEqualTo("2026-06-01");
    }

    // --- the filter bridge ---------------------------------------------------------------------

    @Test
    void filterValueSourceReturnsTheSuggestedValues() {
        FakeObjectQueryService objects =
                new FakeObjectQueryService(query -> facets(STATUS_IRI, bucket("OPEN", 3), bucket("CLOSED", 1)));
        SuggestionFilterValueSource source =
                new SuggestionFilterValueSource(new ValueSuggestions(objects, new FakeMetaModelService()));

        assertThat(source.values(SCOPE, TASK_IRI, "status", "o", 10)).containsExactly("OPEN");
    }

    @Test
    void filterValueSourceGivesNoCandidatesForARelationship() {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items());
        SuggestionFilterValueSource source =
                new SuggestionFilterValueSource(new ValueSuggestions(objects, new FakeMetaModelService()));

        assertThat(source.values(SCOPE, TASK_IRI, "assignedTo", "", 10)).isEmpty();
        assertThat(objects.queries).isEmpty();
    }

    // --- helpers -------------------------------------------------------------------------------

    private static void assertRefused(String type, String property, String expectedPath) {
        FakeObjectQueryService objects = new FakeObjectQueryService(query -> items());
        InvalidQueryException refusal = catchThrowableOfType(
                () -> new ValueSuggestions(objects, new FakeMetaModelService())
                        .suggest(SCOPE, type, property, null, 10),
                InvalidQueryException.class);

        assertThat(refusal).isNotNull();
        assertThat(refusal.violations()).hasSize(1);
        assertThat(refusal.violations().getFirst().path()).isEqualTo(expectedPath);
        assertThat(objects.queries).isEmpty();
    }

    private static AttributeDefinition attribute(
            String name, Datatype datatype, Cardinality cardinality, boolean facet, boolean sortable) {
        return new AttributeDefinition(
                NS + name,
                name,
                cardinality,
                facet,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                datatype,
                true,
                sortable);
    }

    private static FacetBucket bucket(String value, long count) {
        return new FacetBucket(value, count);
    }

    private static QueryResult facets(String propertyIri, FacetBucket... buckets) {
        return new QueryResult(List.of(), 0, Map.of(propertyIri, List.of(buckets)));
    }

    private static QueryResult items(ObjectView... views) {
        return new QueryResult(List.of(views), views.length, Map.of());
    }

    private static ObjectView object(String propertyIri, Value value) {
        return new ObjectView(
                ObjectId.random(),
                new TypeRef(TASK_IRI),
                new TenantId("acme"),
                1L,
                Optional.empty(),
                Map.of(new PropertyRef(propertyIri), value),
                new Audit(NOW, "alice", NOW, "alice"),
                false);
    }

    /** Answers every browse with the result {@code answers} returns, and records each query it receives. */
    private static final class FakeObjectQueryService implements ObjectQueryService {

        private final List<BrowseQuery> queries = new ArrayList<>();
        private final Function<BrowseQuery, QueryResult> answers;

        FakeObjectQueryService(Function<BrowseQuery, QueryResult> answers) {
            this.answers = answers;
        }

        @Override
        public QueryResult browse(Scope scope, String type, BrowseQuery query) {
            queries.add(query);
            return answers.apply(query);
        }

        @Override
        public ObjectView read(Scope scope, String type, ObjectId id) {
            throw new UnsupportedOperationException("not used by these tests");
        }
    }

    /** Describes the two fixture types, and nothing else. */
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
            TypeDefinition type = switch (nameOrIri) {
                case "Task", TASK_IRI -> TASK;
                case "Person", PERSON_IRI -> PERSON;
                default -> throw new TypeNotFoundException(nameOrIri);
            };
            Map<String, DerivationRule> derivations =
                    type == TASK ? Map.of(OPEN_TASK_COUNT_IRI, NOT_MATERIALISED) : Map.of();
            return new TypeDescription(type, Optional.empty(), derivations, SCHEMA);
        }

        @Override
        public OntologyReport reload(Scope scope) {
            throw new UnsupportedOperationException("not used by these tests");
        }
    }
}
