package org.sequeless.app.query;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.behaviour.spi.BehaviourSource;
import org.sequeless.ontology.schema.api.AggregateFunction;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.ontology.schema.spi.SchemaSource;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.query.BrowsePort;
import org.sequeless.spi.query.Query;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.api.AccessDecision;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.derivation.DerivationPlanner;
import org.sequeless.store.core.derivation.DerivationPluginRegistry;
import org.sequeless.store.spi.AggregateRequest;
import org.sequeless.store.spi.AggregateResult;
import org.sequeless.store.spi.AuthorizationPort;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.QueryPort;

/**
 * Unit tests for {@link PropertyOperators}, the single source of the operator rules. The parity
 * test drives {@link DefaultObjectQueryService#browse} through hand-written doubles (the originals
 * in {@code DefaultObjectQueryServiceTest} are private, so the small set needed here is copied),
 * so the descriptor and the Browse validation are checked against each other.
 */
class PropertyOperatorsTest {

    private static final String NS = "https://sequeless.dev/ns/probe#";
    private static final String PROBE_IRI = NS + "Probe";
    private static final String TASK_IRI = NS + "Task";
    private static final String BELONGS_TO_PROJECT_IRI = NS + "belongsToProject";
    private static final String PERSON_IRI = NS + "Person";

    private static final List<Operator> ALL_OPERATORS = List.of(
            Operator.EQ,
            Operator.NE,
            Operator.IN,
            Operator.LT,
            Operator.LTE,
            Operator.GT,
            Operator.GTE,
            Operator.CONTAINS,
            Operator.STARTS_WITH,
            Operator.IS_NULL,
            Operator.NOT_NULL);

    private static final List<String> ALL_TOKENS =
            List.of("eq", "ne", "in", "lt", "lte", "gt", "gte", "contains", "startswith", "isnull", "notnull");

    private static final List<Operator> COMMON_OPERATORS =
            List.of(Operator.EQ, Operator.NE, Operator.IN, Operator.IS_NULL, Operator.NOT_NULL);

    private static final Scope ALICE = new Scope(new TenantId("acme"), new Principal("alice", Set.of("member")));

    @Test
    void ordersOperatorsInTheFixedOrder() {
        AttributeDefinition integer = scalar(Datatype.INTEGER);

        assertThat(PropertyOperators.operators(integer, Optional.empty()))
                .containsExactly(
                        Operator.EQ,
                        Operator.NE,
                        Operator.IN,
                        Operator.LT,
                        Operator.LTE,
                        Operator.GT,
                        Operator.GTE,
                        Operator.IS_NULL,
                        Operator.NOT_NULL);
    }

    @Test
    void stringAttributeAcceptsContainsAndStartswithButNotOrder() {
        AttributeDefinition string = scalar(Datatype.STRING);

        assertThat(PropertyOperators.applicable(Operator.CONTAINS, string)).isTrue();
        assertThat(PropertyOperators.applicable(Operator.STARTS_WITH, string)).isTrue();
        assertThat(PropertyOperators.applicable(Operator.LT, string)).isFalse();
        assertThat(PropertyOperators.applicable(Operator.LTE, string)).isFalse();
        assertThat(PropertyOperators.applicable(Operator.GT, string)).isFalse();
        assertThat(PropertyOperators.applicable(Operator.GTE, string)).isFalse();
    }

    @Test
    void orderedDatatypesAcceptLtLteGtGte() {
        List<Operator> ordering = List.of(Operator.LT, Operator.LTE, Operator.GT, Operator.GTE);

        for (Datatype datatype : List.of(
                Datatype.INTEGER,
                Datatype.LONG,
                Datatype.DECIMAL,
                Datatype.DOUBLE,
                Datatype.DATE,
                Datatype.DATE_TIME)) {
            AttributeDefinition attribute = scalar(datatype);
            assertThat(ordering.stream().allMatch(operator -> PropertyOperators.applicable(operator, attribute)))
                    .as(datatype.name())
                    .isTrue();
        }
    }

    @Test
    void timeDurationAnyUriAndBooleanAcceptOnlyTheCommonOperators() {
        for (Datatype datatype : List.of(Datatype.TIME, Datatype.DURATION, Datatype.ANY_URI, Datatype.BOOLEAN)) {
            AttributeDefinition attribute = scalar(datatype);
            assertThat(PropertyOperators.operators(attribute, Optional.empty()))
                    .as(datatype.name())
                    .containsExactlyElementsOf(COMMON_OPERATORS);
            assertThat(PropertyOperators.applicable(Operator.CONTAINS, attribute))
                    .isFalse();
            assertThat(PropertyOperators.applicable(Operator.LT, attribute)).isFalse();
        }
    }

    @Test
    void relationshipAcceptsOnlyTheCommonOperators() {
        RelationshipDefinition assignedTo = new RelationshipDefinition(
                NS + "assignedTo",
                "assignedTo",
                Cardinality.atMost(1),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                PERSON_IRI,
                Optional.empty(),
                false);

        assertThat(PropertyOperators.filterable(assignedTo, Optional.empty())).isTrue();
        assertThat(PropertyOperators.operators(assignedTo, Optional.empty()))
                .containsExactlyElementsOf(COMMON_OPERATORS);
    }

    @Test
    void multiValuedPropertyIsNotFilterableNorSortable() {
        AttributeDefinition tags = new AttributeDefinition(
                NS + "tags",
                "tags",
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                Datatype.STRING);

        assertThat(PropertyOperators.filterable(tags, Optional.empty())).isFalse();
        assertThat(PropertyOperators.sortable(tags, Optional.empty())).isFalse();
        assertThat(PropertyOperators.operators(tags, Optional.empty())).isEmpty();
    }

    @Test
    void nonMaterialisedDerivedPropertyIsNotFilterable() {
        AttributeDefinition openTaskCount = scalar(Datatype.INTEGER);
        DerivationRule rule = rollup(false);

        assertThat(PropertyOperators.filterable(openTaskCount, Optional.of(rule)))
                .isFalse();
        assertThat(PropertyOperators.sortable(openTaskCount, Optional.of(rule))).isFalse();
        assertThat(PropertyOperators.operators(openTaskCount, Optional.of(rule)))
                .isEmpty();
    }

    @Test
    void materialisedDerivedPropertyIsFilterable() {
        AttributeDefinition openTaskCount = scalar(Datatype.INTEGER);
        DerivationRule rule = rollup(true);

        assertThat(PropertyOperators.filterable(openTaskCount, Optional.of(rule)))
                .isTrue();
        assertThat(PropertyOperators.sortable(openTaskCount, Optional.of(rule))).isTrue();
        assertThat(PropertyOperators.operators(openTaskCount, Optional.of(rule)))
                .containsExactly(
                        Operator.EQ,
                        Operator.NE,
                        Operator.IN,
                        Operator.LT,
                        Operator.LTE,
                        Operator.GT,
                        Operator.GTE,
                        Operator.IS_NULL,
                        Operator.NOT_NULL);
    }

    @Test
    void ontologyFlagsFalseTurnOffFilterableAndSortable() {
        AttributeDefinition notFilterable = new AttributeDefinition(
                NS + "hidden",
                "hidden",
                Cardinality.atMost(1),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                Datatype.STRING,
                false,
                true);
        AttributeDefinition notSortable = new AttributeDefinition(
                NS + "unsorted",
                "unsorted",
                Cardinality.atMost(1),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                Datatype.STRING,
                true,
                false);

        assertThat(PropertyOperators.filterable(notFilterable, Optional.empty()))
                .isFalse();
        assertThat(PropertyOperators.sortable(notFilterable, Optional.empty())).isTrue();
        assertThat(PropertyOperators.operators(notFilterable, Optional.empty())).isEmpty();

        assertThat(PropertyOperators.filterable(notSortable, Optional.empty())).isTrue();
        assertThat(PropertyOperators.sortable(notSortable, Optional.empty())).isFalse();
        assertThat(PropertyOperators.operators(notSortable, Optional.empty())).isNotEmpty();
    }

    @Test
    void tokenSpellsEveryOperatorAsTheRestFilterGrammarDoes() {
        List<String> tokens =
                ALL_OPERATORS.stream().map(PropertyOperators::token).toList();

        assertThat(tokens).containsExactlyElementsOf(ALL_TOKENS);
    }

    @Test
    void parityWithBrowseValidation() {
        List<AttributeDefinition> attributes = new ArrayList<>();
        for (Datatype datatype : Datatype.values()) {
            attributes.add(scalar(datatype));
        }
        TypeDefinition probe =
                new TypeDefinition(PROBE_IRI, "Probe", List.of(), List.copyOf(attributes), DisplayHints.none(), false);
        Schema schema = new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(probe));
        Behaviour behaviour = new Behaviour(new OntologyVersion(1), Map.of(), Map.of());
        FakeQueryPort queryPort = new FakeQueryPort();
        DefaultObjectQueryService service = new DefaultObjectQueryService(
                new FakeOntology(schema, behaviour),
                new FakeOntology(schema, behaviour),
                permitAll(),
                (scope, request) -> Optional.empty(),
                queryPort,
                new DerivationPlanner(queryPort, DerivationPluginRegistry.fromServiceLoader()));

        for (AttributeDefinition attribute : attributes) {
            List<String> advertised = PropertyOperators.operators(attribute, Optional.empty()).stream()
                    .map(PropertyOperators::token)
                    .toList();
            for (String token : ALL_TOKENS) {
                boolean rejectedAsNotApplicable = rejectedAsNotApplicable(service, attribute.iri(), token);
                assertThat(!rejectedAsNotApplicable)
                        .as("%s with %s", attribute.datatype(), token)
                        .isEqualTo(advertised.contains(token));
            }
        }
    }

    /**
     * Runs one filter with no value. The operator check runs before any value handling, so a
     * non-applicable operator is reported as such, and an applicable one is never coerced here.
     */
    private static boolean rejectedAsNotApplicable(
            DefaultObjectQueryService service, String propertyIri, String token) {
        BrowseQuery query = new BrowseQuery(
                List.of(new BrowseQuery.Filter(propertyIri, token, Optional.empty())),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());
        try {
            service.browse(ALICE, "Probe", query);
            return false;
        } catch (InvalidQueryException exception) {
            return exception.violations().stream()
                    .anyMatch(violation -> violation.message().contains("is not applicable"));
        }
    }

    private static AttributeDefinition scalar(Datatype datatype) {
        return new AttributeDefinition(
                NS + datatype.name(),
                datatype.name(),
                Cardinality.atMost(1),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                datatype);
    }

    private static DerivationRule rollup(boolean materialised) {
        return new RollupRule(
                TASK_IRI,
                BELONGS_TO_PROJECT_IRI,
                AggregateFunction.COUNT,
                Optional.empty(),
                Optional.empty(),
                materialised);
    }

    private static AuthorizationPort permitAll() {
        return (scope, operation, resource) -> AccessDecision.permit("ok");
    }

    /** Serves one schema and one behaviour, as {@code DefaultObjectQueryServiceTest.FakeOntology} does. */
    private static final class FakeOntology implements SchemaSource, BehaviourSource {

        private final Schema schema;
        private final Behaviour behaviour;

        FakeOntology(Schema schema, Behaviour behaviour) {
            this.schema = schema;
            this.behaviour = behaviour;
        }

        @Override
        public Schema schema(TenantId tenant) {
            Objects.requireNonNull(tenant, "tenant must not be null");
            return schema;
        }

        @Override
        public Behaviour behaviour(TenantId tenant) {
            Objects.requireNonNull(tenant, "tenant must not be null");
            return behaviour;
        }
    }

    /** Captures nothing and answers empty, which is all the parity check needs from the query port. */
    private static final class FakeQueryPort implements QueryPort, BrowsePort {

        @Override
        public QueryResult browse(Scope scope, Schema schema, Query query) {
            return new QueryResult(List.of(), 0, Map.of());
        }

        @Override
        public AggregateResult aggregate(Scope scope, Schema schema, AggregateRequest request) {
            return new AggregateResult(Map.of());
        }
    }
}
