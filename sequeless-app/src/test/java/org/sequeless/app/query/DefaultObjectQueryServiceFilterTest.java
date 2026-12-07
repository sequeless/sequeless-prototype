package org.sequeless.app.query;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.app.query.filter.FilterTestFixtures;
import org.sequeless.app.query.filter.InvalidFilterException;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.ontology.behaviour.spi.BehaviourSource;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.spi.SchemaSource;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.query.BrowsePort;
import org.sequeless.spi.query.CriterionTree;
import org.sequeless.spi.query.Query;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.spi.query.ReadPort;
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
 * Unit-tests {@link DefaultObjectQueryService}'s filter-language wiring against a schema of the filter fixtures: the tree
 * it hands the query port, the flat dotted form, the order of the two refusals, and the authorization of a target browse.
 */
class DefaultObjectQueryServiceFilterTest {

    private static final Scope SCOPE = FilterTestFixtures.SCOPE;
    private static final BrowseQuery NO_FLAT_FILTERS =
            new BrowseQuery(List.of(), Optional.empty(), List.of(), new Page(0, 20), List.of());

    private static final class Recorder {
        final List<Query> queries = new ArrayList<>();
        final List<String> events = new ArrayList<>();
    }

    private static DefaultObjectQueryService service(Recorder recorder) {
        SchemaSource schemas = tenant -> FilterTestFixtures.SCHEMA;
        BehaviourSource behaviours = tenant -> FilterTestFixtures.BEHAVIOUR;
        AuthorizationPort authorization = (scope, operation, resource) -> {
            recorder.events.add("authorize:" + resource);
            return AccessDecision.permit("ok");
        };
        ReadPort noReads = (scope, request) -> Optional.empty();
        BrowsePort browse = (scope, schema, query) -> {
            recorder.queries.add(query);
            recorder.events.add("browse:" + query.rootIri());
            return new QueryResult(List.of(), 0, Map.of());
        };
        QueryPort aggregates = new QueryPort() {
            @Override
            public AggregateResult aggregate(Scope scope, Schema schema, AggregateRequest request) {
                return new AggregateResult(Map.of());
            }
        };
        return new DefaultObjectQueryService(
                schemas,
                behaviours,
                authorization,
                noReads,
                browse,
                new DerivationPlanner(aggregates, DerivationPluginRegistry.fromServiceLoader()));
    }

    @Test
    void filterTextBecomesATreeOnTheQuery() {
        Recorder recorder = new Recorder();

        service(recorder)
                .browse(
                        SCOPE,
                        FilterTestFixtures.TASK_IRI,
                        NO_FLAT_FILTERS,
                        Optional.of("status is 'OPEN' or status is 'CLOSED'"));

        Query query = recorder.queries.get(0);
        assertThat(query.tree()).isPresent();
        assertThat(query.tree().get()).isInstanceOf(CriterionTree.Or.class);
        assertThat(((CriterionTree.Or) query.tree().get()).operands()).hasSize(2);
    }

    @Test
    void flatFiltersAndTextAreCombinedByAnd() {
        Recorder recorder = new Recorder();
        BrowseQuery flat = new BrowseQuery(
                List.of(new BrowseQuery.Filter("priority", "eq", Optional.of("3"))),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());

        service(recorder).browse(SCOPE, FilterTestFixtures.TASK_IRI, flat, Optional.of("status is 'OPEN'"));

        Query query = recorder.queries.get(0);
        assertThat(query.criteria()).hasSize(1);
        assertThat(query.criteria().get(0).operator()).isEqualTo(Operator.EQ);
        assertThat(query.tree()).isPresent();
    }

    @Test
    void dottedFlatFilterResolvesTargetIds() {
        Recorder recorder = new Recorder();
        BrowseQuery dotted = new BrowseQuery(
                List.of(new BrowseQuery.Filter("assignedTo.name", "eq", Optional.of("Ada"))),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());

        service(recorder).browse(SCOPE, FilterTestFixtures.TASK_IRI, dotted, Optional.empty());

        // The target browse runs first, over the target type, then the source browse filters on the relationship.
        assertThat(recorder.queries).hasSize(2);
        assertThat(recorder.queries.get(0).rootIri()).isEqualTo(FilterTestFixtures.PERSON_IRI);
        Query source = recorder.queries.get(1);
        assertThat(source.criteria())
                .extracting(criterion -> criterion.property())
                .containsOnly(FilterTestFixtures.ASSIGNED_TO_IRI);
    }

    @Test
    void dottedPathOnMultiValuedRelationshipIsUnknown() {
        Recorder recorder = new Recorder();
        BrowseQuery dotted = new BrowseQuery(
                List.of(new BrowseQuery.Filter("tags.value", "eq", Optional.of("x"))),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());

        assertThatThrownBy(() -> service(recorder).browse(SCOPE, FilterTestFixtures.TASK_IRI, dotted, Optional.empty()))
                .isInstanceOf(InvalidQueryException.class);
        assertThat(recorder.queries).isEmpty();
    }

    @Test
    void invalidFilterIsThrownBeforeInvalidQuery() {
        Recorder recorder = new Recorder();
        BrowseQuery unknownFlat = new BrowseQuery(
                List.of(new BrowseQuery.Filter("noSuchProperty", "eq", Optional.of("x"))),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());

        assertThatThrownBy(() -> service(recorder)
                        .browse(SCOPE, FilterTestFixtures.TASK_IRI, unknownFlat, Optional.of("foo is 1")))
                .isInstanceOf(InvalidFilterException.class);
    }

    @Test
    void authorizesBrowseOnTheTargetTypeBeforeTheTargetBrowse() {
        Recorder recorder = new Recorder();
        BrowseQuery dotted = new BrowseQuery(
                List.of(new BrowseQuery.Filter("assignedTo.name", "eq", Optional.of("Ada"))),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());

        service(recorder).browse(SCOPE, FilterTestFixtures.TASK_IRI, dotted, Optional.empty());

        assertThat(recorder.events).contains("authorize:" + FilterTestFixtures.TASK_IRI);
        int authorizedTarget = recorder.events.indexOf("authorize:" + FilterTestFixtures.PERSON_IRI);
        int targetBrowse = recorder.events.indexOf("browse:" + FilterTestFixtures.PERSON_IRI);
        assertThat(authorizedTarget).isNotNegative();
        assertThat(targetBrowse).isGreaterThan(authorizedTarget);
    }

    @Test
    void badFilterValueIsRefusedBeforeAnyTargetBrowse() {
        Recorder recorder = new Recorder();
        BrowseQuery dotted = new BrowseQuery(
                List.of(new BrowseQuery.Filter("assignedTo.name", "eq", Optional.of("Ada"))),
                Optional.empty(),
                List.of(),
                new Page(0, 20),
                List.of());

        assertThatThrownBy(() -> service(recorder)
                        .browse(SCOPE, FilterTestFixtures.TASK_IRI, dotted, Optional.of("priority is 'x'")))
                .isInstanceOf(InvalidFilterException.class);
        assertThat(recorder.queries).isEmpty();
        assertThat(recorder.events).noneMatch(event -> event.startsWith("browse:"));
    }

    @Test
    void completionIsRefusedForAnUnknownType() {
        Recorder recorder = new Recorder();

        assertThatThrownBy(() -> service(recorder).completeFilter(SCOPE, "NoSuchType", "", 0, 20))
                .isInstanceOf(org.sequeless.store.core.api.TypeNotFoundException.class);
    }
}
