package org.sequeless.app.query;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.spi.BehaviourSource;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.ontology.schema.spi.SchemaSource;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.query.BrowsePort;
import org.sequeless.spi.query.Direction;
import org.sequeless.spi.query.FacetBucket;
import org.sequeless.spi.query.Query;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.spi.query.ReadPort;
import org.sequeless.spi.query.Sort;
import org.sequeless.store.api.AccessDecision;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.derivation.DerivationPlanner;
import org.sequeless.store.core.derivation.DerivationPluginRegistry;
import org.sequeless.store.spi.AggregateRequest;
import org.sequeless.store.spi.AggregateResult;
import org.sequeless.store.spi.AuthorizationPort;
import org.sequeless.store.spi.Criterion;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.QueryPort;
import org.sequeless.store.spi.Violation;

/**
 * The {@code state} field of a browse: a type with a state machine filters, sorts and facets by state short name, label
 * or IRI; a type without one, or a type with a real property named {@code state}, keeps its answer.
 */
class DefaultObjectQueryServiceStateTest {

    private static final String NS = "https://sequeless.org/ns/lifecycle#";
    private static final String PROJECT_IRI = NS + "Project";
    private static final String TASK_IRI = NS + "Task";
    private static final String TICKET_IRI = NS + "Ticket";
    private static final String TITLE_IRI = NS + "title";
    private static final String TICKET_STATE_IRI = NS + "state";
    private static final String DRAFT_IRI = NS + "Draft";
    private static final String ACTIVE_IRI = NS + "Active";
    private static final String ON_HOLD_IRI = NS + "OnHold";

    private static final Scope SCOPE = new Scope(new TenantId("acme"), new Principal("alice", Set.of("member")));

    private static final AttributeDefinition TITLE = new AttributeDefinition(
            TITLE_IRI,
            "title",
            Cardinality.range(1, 1),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING);
    /** A real property named {@code state} on a type that also has a state machine. */
    private static final AttributeDefinition TICKET_STATE = new AttributeDefinition(
            TICKET_STATE_IRI,
            "state",
            Cardinality.atMost(1),
            true,
            true,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING);

    private static final TypeDefinition PROJECT =
            new TypeDefinition(PROJECT_IRI, "Project", List.of(), List.of(TITLE), DisplayHints.none(), false);
    private static final TypeDefinition TASK =
            new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(TITLE), DisplayHints.none(), false);
    private static final TypeDefinition TICKET =
            new TypeDefinition(TICKET_IRI, "Ticket", List.of(), List.of(TICKET_STATE), DisplayHints.none(), false);

    private static final Schema SCHEMA = new Schema(
            new OntologyVersion(1),
            NS.substring(0, NS.length() - 1),
            Optional.empty(),
            Map.of(),
            List.of(PROJECT, TASK, TICKET));

    private static final StateMachineDefinition MACHINE = new StateMachineDefinition(
            NS + "Lifecycle",
            List.of(
                    new State(DRAFT_IRI, "Draft", 1),
                    new State(ACTIVE_IRI, "Active", 2),
                    new State(ON_HOLD_IRI, "On Hold", 3)),
            new State(DRAFT_IRI, "Draft", 1),
            List.of());

    /** Projects and tickets have a machine; tasks do not. */
    private static final Behaviour BEHAVIOUR =
            new Behaviour(new OntologyVersion(1), Map.of(PROJECT_IRI, MACHINE, TICKET_IRI, MACHINE), Map.of());

    @Test
    void stateEqBecomesAnIriCriterionOnTheStateKey() {
        FakeQueryPort port = new FakeQueryPort();

        service(port).browse(SCOPE, "Project", query(new BrowseQuery.Filter("state", "eq", Optional.of("Draft"))));

        assertThat(port.lastQuery().criteria())
                .containsExactly(new Criterion(StateNames.STATE_KEY, Operator.EQ, Optional.of(Value.text(DRAFT_IRI))));
    }

    @Test
    void stateInBecomesAListCriterion() {
        FakeQueryPort port = new FakeQueryPort();

        service(port)
                .browse(SCOPE, "Project", query(new BrowseQuery.Filter("state", "in", Optional.of("Draft,Active"))));

        assertThat(port.lastQuery().criteria())
                .containsExactly(new Criterion(
                        StateNames.STATE_KEY,
                        Operator.IN,
                        Optional.of(Value.list(List.of(Value.text(DRAFT_IRI), Value.text(ACTIVE_IRI))))));
    }

    @Test
    void stateIsNullCarriesNoValue() {
        FakeQueryPort port = new FakeQueryPort();

        service(port).browse(SCOPE, "Project", query(new BrowseQuery.Filter("state", "isnull", Optional.empty())));

        assertThat(port.lastQuery().criteria())
                .containsExactly(new Criterion(StateNames.STATE_KEY, Operator.IS_NULL, Optional.empty()));
    }

    @Test
    void stateLabelWithSpaceMatches() {
        FakeQueryPort port = new FakeQueryPort();

        service(port).browse(SCOPE, "Project", query(new BrowseQuery.Filter("state", "eq", Optional.of("on hold"))));

        assertThat(port.lastQuery().criteria())
                .containsExactly(
                        new Criterion(StateNames.STATE_KEY, Operator.EQ, Optional.of(Value.text(ON_HOLD_IRI))));
    }

    @Test
    void unknownStateIsInvalidQueryOnPropertyState() {
        DefaultObjectQueryService service = service(new FakeQueryPort());

        assertThatExceptionOfType(InvalidQueryException.class)
                .isThrownBy(() -> service.browse(
                        SCOPE, "Project", query(new BrowseQuery.Filter("state", "eq", Optional.of("Archived")))))
                .satisfies(exception -> assertThat(exception.violations())
                        .containsExactly(new Violation("state", "Unknown state 'Archived'")));
    }

    @Test
    void operatorGtOnStateIsInvalidQuery() {
        DefaultObjectQueryService service = service(new FakeQueryPort());

        assertThatExceptionOfType(InvalidQueryException.class)
                .isThrownBy(() -> service.browse(
                        SCOPE, "Project", query(new BrowseQuery.Filter("state", "gt", Optional.of("Draft")))))
                .satisfies(exception -> assertThat(exception.violations())
                        .containsExactly(
                                new Violation("state", "Operator 'gt' is not applicable to property 'state'")));
    }

    @Test
    void stateSortUsesTheStateKey() {
        FakeQueryPort port = new FakeQueryPort();
        BrowseQuery query = new BrowseQuery(
                List.of(),
                Optional.empty(),
                List.of(new BrowseQuery.SortKey("state", "desc")),
                new Page(0, 20),
                List.of());

        service(port).browse(SCOPE, "Project", query);

        assertThat(port.lastQuery().sorts()).containsExactly(new Sort(StateNames.STATE_KEY, Direction.DESC));
    }

    @Test
    void stateFacetIsRequestedAndRekeyedToState() {
        FakeQueryPort port = new FakeQueryPort();
        port.response = new QueryResult(
                List.of(),
                3,
                Map.of(StateNames.STATE_KEY, List.of(new FacetBucket(DRAFT_IRI, 2), new FacetBucket(ON_HOLD_IRI, 1))));
        BrowseQuery query = new BrowseQuery(List.of(), Optional.empty(), List.of(), new Page(0, 20), List.of("state"));

        QueryResult result = service(port).browse(SCOPE, "Project", query);

        assertThat(port.lastQuery().facetProperties()).containsExactly(StateNames.STATE_KEY);
        assertThat(result.facets()).containsOnlyKeys("state");
        assertThat(result.facets().get("state"))
                .containsExactly(
                        new FacetBucket("Draft", 2, null, "Draft"), new FacetBucket("OnHold", 1, null, "On Hold"));
    }

    @Test
    void typeWithoutMachineStillRejectsState() {
        DefaultObjectQueryService service = service(new FakeQueryPort());

        assertThatExceptionOfType(InvalidQueryException.class)
                .isThrownBy(() -> service.browse(
                        SCOPE, "Task", query(new BrowseQuery.Filter("state", "eq", Optional.of("Draft")))))
                .satisfies(exception -> assertThat(exception.violations())
                        .containsExactly(new Violation("state", "Unknown property 'state'")));
    }

    @Test
    void propertyNamedStateWinsOverTheStateField() {
        FakeQueryPort port = new FakeQueryPort();

        service(port).browse(SCOPE, "Ticket", query(new BrowseQuery.Filter("state", "eq", Optional.of("open"))));

        assertThat(port.lastQuery().criteria())
                .containsExactly(new Criterion(TICKET_STATE_IRI, Operator.EQ, Optional.of(Value.text("open"))));
    }

    private static BrowseQuery query(BrowseQuery.Filter filter) {
        return new BrowseQuery(List.of(filter), Optional.empty(), List.of(), new Page(0, 20), List.of());
    }

    private static DefaultObjectQueryService service(FakeQueryPort port) {
        SchemaSource schemas = tenant -> SCHEMA;
        BehaviourSource behaviours = tenant -> BEHAVIOUR;
        AuthorizationPort permit = (scope, operation, resource) -> AccessDecision.permit("ok");
        ReadPort noReads = (scope, request) -> Optional.empty();
        return new DefaultObjectQueryService(
                schemas,
                behaviours,
                permit,
                noReads,
                port,
                new DerivationPlanner(port, DerivationPluginRegistry.fromServiceLoader()));
    }

    /** Records every browse it receives and answers with a canned result. */
    private static final class FakeQueryPort implements QueryPort, BrowsePort {

        private final List<Query> queries = new ArrayList<>();
        private QueryResult response = new QueryResult(List.of(), 0, Map.of());

        Query lastQuery() {
            return queries.get(queries.size() - 1);
        }

        @Override
        public QueryResult browse(Scope scope, Schema schema, Query query) {
            queries.add(query);
            return response;
        }

        @Override
        public AggregateResult aggregate(Scope scope, Schema schema, AggregateRequest request) {
            return new AggregateResult(Map.<ObjectId, Value>of());
        }
    }
}
