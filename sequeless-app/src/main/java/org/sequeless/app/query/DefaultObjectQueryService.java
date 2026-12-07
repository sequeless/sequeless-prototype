package org.sequeless.app.query;

import com.fasterxml.jackson.databind.JsonNode;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import java.util.function.Supplier;
import org.sequeless.app.query.filter.FilterCompletion;
import org.sequeless.app.query.filter.FilterCompletionService;
import org.sequeless.app.query.filter.FilterExpressionService;
import org.sequeless.app.query.filter.FilterOperators;
import org.sequeless.app.query.filter.FilterProblem;
import org.sequeless.app.query.filter.FilterValueSource;
import org.sequeless.app.query.filter.InvalidFilterException;
import org.sequeless.app.query.filter.PathResolver;
import org.sequeless.app.query.filter.QueryFieldRegistry;
import org.sequeless.filter.api.AndFilter;
import org.sequeless.filter.api.AnyFilter;
import org.sequeless.filter.api.FieldFilter;
import org.sequeless.filter.api.FilterNode;
import org.sequeless.filter.api.OperatorRegistry;
import org.sequeless.filter.api.OrFilter;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ObjectNotFoundException;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.spi.BehaviourSource;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.ontology.schema.spi.SchemaSource;
import org.sequeless.spi.object.BusinessObject;
import org.sequeless.spi.object.TypeRef;
import org.sequeless.spi.query.BrowsePort;
import org.sequeless.spi.query.CriterionTree;
import org.sequeless.spi.query.Direction;
import org.sequeless.spi.query.FacetBucket;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.Query;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.spi.query.ReadPort;
import org.sequeless.spi.query.ReadRequest;
import org.sequeless.spi.query.Sort;
import org.sequeless.store.api.Operation;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.derivation.DerivationPlanner;
import org.sequeless.store.core.ontology.SchemaAndBehaviour;
import org.sequeless.store.core.usecase.BusinessObjectGuards;
import org.sequeless.store.core.validation.TypeHierarchy;
import org.sequeless.store.core.validation.ValueCoercer;
import org.sequeless.store.spi.AuthorizationPort;
import org.sequeless.store.spi.Criterion;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.Violation;

/**
 * Reference implementation of {@link ObjectQueryService}: the browse and read use cases over ontology-typed business
 * objects. Both moved into this package from the retired sequeless-core module, with the helpers
 * that resolve and coerce a {@link BrowseQuery} against the schema.
 *
 * <p>Both methods resolve {@code type} against the current schema first, then authorize {@link Operation#BROWSE} or
 * {@link Operation#READ} against the resolved type's IRI before any port is called. The three checks they share with
 * the command use cases (type resolution, authorization and the stored-type match) are {@link BusinessObjectGuards},
 * so their logic stays in core.
 */
public final class DefaultObjectQueryService implements ObjectQueryService {

    private final SchemaSource schemaSource;
    private final BehaviourSource behaviourSource;
    private final AuthorizationPort authorizationPort;
    private final ReadPort readPort;
    private final BrowsePort browsePort;
    private final DerivationPlanner derivationPlanner;
    private final Supplier<FilterValueSource> valueSource;
    private final OperatorRegistry operators = OperatorRegistry.defaults();
    private final FilterExpressionService filters = new FilterExpressionService(operators);
    private final FilterCompletionService completions = new FilterCompletionService(operators);
    private final PathResolver paths;
    private static final String STATE_KEY = StateNames.STATE_KEY;
    /** The operators the state field permits: the five the filter language offers for it. */
    private static final Set<Operator> STATE_OPERATORS =
            EnumSet.of(Operator.EQ, Operator.NE, Operator.IN, Operator.IS_NULL, Operator.NOT_NULL);

    /**
     * Builds the service, which suggests no filter values.
     *
     * @param schemaSource the port the schema half is read from; must not be {@code null}
     * @param behaviourSource the port the behaviour half is read from; must not be {@code null}
     * @param authorizationPort the port every call consults; must not be {@code null}
     * @param readPort the port {@link #read} resolves a single object through; must not be {@code null}
     * @param browsePort the port {@link #browse} runs its query through once its {@link BrowseQuery} resolves
     *     cleanly against the current schema; must not be {@code null}
     * @param derivationPlanner computes every derived property on the object(s) {@link #read} and {@link #browse}
     *     return; must not be {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public DefaultObjectQueryService(
            SchemaSource schemaSource,
            BehaviourSource behaviourSource,
            AuthorizationPort authorizationPort,
            ReadPort readPort,
            BrowsePort browsePort,
            DerivationPlanner derivationPlanner) {
        this(
                schemaSource,
                behaviourSource,
                authorizationPort,
                readPort,
                browsePort,
                derivationPlanner,
                () -> FilterValueSource.NONE);
    }

    /**
     * Builds the service.
     *
     * @param schemaSource the port the schema half is read from; must not be {@code null}
     * @param behaviourSource the port the behaviour half is read from; must not be {@code null}
     * @param authorizationPort the port every call consults; must not be {@code null}
     * @param readPort the port {@link #read} resolves a single object through; must not be {@code null}
     * @param browsePort the port {@link #browse} runs its query through once its {@link BrowseQuery} resolves
     *     cleanly against the current schema; must not be {@code null}
     * @param derivationPlanner computes every derived property on the object(s) {@link #read} and {@link #browse}
     *     return; must not be {@code null}
     * @param valueSource supplies the values a filter's value position suggests; called at completion time, never
     *     here, because the source may depend on this service; must not be {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public DefaultObjectQueryService(
            SchemaSource schemaSource,
            BehaviourSource behaviourSource,
            AuthorizationPort authorizationPort,
            ReadPort readPort,
            BrowsePort browsePort,
            DerivationPlanner derivationPlanner,
            Supplier<FilterValueSource> valueSource) {
        this.schemaSource = Objects.requireNonNull(schemaSource, "schemaSource must not be null");
        this.behaviourSource = Objects.requireNonNull(behaviourSource, "behaviourSource must not be null");
        this.authorizationPort = Objects.requireNonNull(authorizationPort, "authorizationPort must not be null");
        this.readPort = Objects.requireNonNull(readPort, "readPort must not be null");
        this.browsePort = Objects.requireNonNull(browsePort, "browsePort must not be null");
        this.derivationPlanner = Objects.requireNonNull(derivationPlanner, "derivationPlanner must not be null");
        this.valueSource = Objects.requireNonNull(valueSource, "valueSource must not be null");
        this.paths = new PathResolver(browsePort);
    }

    @Override
    public QueryResult browse(Scope scope, String type, BrowseQuery query) {
        return browse(scope, type, query, Optional.empty());
    }

    /**
     * Parses the filter-language expression before anything else, so a bad expression is refused as an invalid filter
     * even when the query's own filters are also wrong. A path filter's target browse runs after the target type's
     * authorization.
     */
    @Override
    public QueryResult browse(Scope scope, String type, BrowseQuery query, Optional<String> filterExpression) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(query, "query must not be null");
        Objects.requireNonNull(filterExpression, "filterExpression must not be null");

        SchemaAndBehaviour halves = SchemaAndBehaviour.read(scope.tenantId(), schemaSource, behaviourSource);
        Schema schema = halves.schema();
        Behaviour behaviour = halves.behaviour();
        TypeDefinition resolved = BusinessObjectGuards.resolveType(schema, type);
        BusinessObjectGuards.authorize(authorizationPort, scope, Operation.BROWSE, resolved.iri());

        // Order matters: every problem in the filter text is refused before any problem in the query's own parameters,
        // and before any path is resolved, so no target browse runs for a request that is going to be refused.
        Optional<String> expression = filterExpression.filter(text -> !text.isBlank());
        boolean dotted =
                query.filters().stream().anyMatch(filter -> filter.property().contains("."));
        QueryFieldRegistry registry = expression.isPresent() || dotted
                ? QueryFieldRegistry.of(schema, behaviour, resolved.iri())
                : QueryFieldRegistry.empty();
        Optional<FilterNode> filter = expression.map(text -> filters.parse(text, registry, valueFit()));
        filter.ifPresent(node -> checkValues(node, registry));

        Map<String, PropertyDefinition> propertyIndex = propertyIndex(schema, resolved.iri());
        Optional<StateMachineDefinition> machine = StateNames.machineOf(behaviour, resolved.iri());
        List<Violation> violations = new ArrayList<>();
        List<PathCondition> pending = new ArrayList<>();
        List<Criterion> criteria =
                buildCriteria(query.filters(), behaviour, propertyIndex, machine, registry, violations, pending);
        List<Sort> sorts = buildSorts(query.sorts(), behaviour, propertyIndex, machine, violations);
        List<String> facetIris = buildFacets(query.facets(), behaviour, propertyIndex, machine, violations);
        if (!violations.isEmpty()) {
            throw new InvalidQueryException(violations);
        }

        Set<String> concreteTypes = TypeHierarchy.concreteTypeAndSubtypes(schema, resolved.iri());
        if (concreteTypes.isEmpty()) {
            return new QueryResult(List.of(), 0, Map.of());
        }

        // Every target is authorized before any target is browsed, so a denial never follows a browse.
        for (PathCondition condition : pending) {
            authorizeTarget(scope, condition.via());
        }
        filter.ifPresent(node -> authorizeTreeTargets(node, registry, scope));
        for (PathCondition condition : pending) {
            criteria.addAll(paths.resolve(scope, schema, condition.via(), condition.operator(), condition.value()));
        }
        Optional<CriterionTree> tree = filter.map(node -> toTree(node, registry, scope, schema));

        Query spiQuery = new Query(
                concreteTypes, criteria, query.text(), sorts, query.page(), facetIris, false, resolved.iri(), tree);
        QueryResult result = browsePort.browse(scope, schema, spiQuery);
        List<BusinessObject> stored =
                result.items().stream().map(ObjectViewMapper::toBusinessObject).toList();
        List<ObjectView> derived = derivationPlanner.apply(scope, schema, behaviour, resolved, stored).stream()
                .map(ObjectViewMapper::toView)
                .toList();
        return new QueryResult(derived, result.total(), nameStateFacet(result.facets(), machine));
    }

    @Override
    public FilterCompletion completeFilter(Scope scope, String type, String expression, int cursor, int limit) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(expression, "expression must not be null");

        SchemaAndBehaviour halves = SchemaAndBehaviour.read(scope.tenantId(), schemaSource, behaviourSource);
        Schema schema = halves.schema();
        TypeDefinition resolved = BusinessObjectGuards.resolveType(schema, type);
        BusinessObjectGuards.authorize(authorizationPort, scope, Operation.BROWSE, resolved.iri());

        QueryFieldRegistry registry = QueryFieldRegistry.of(schema, halves.behaviour(), resolved.iri());
        return completions.complete(scope, resolved.iri(), registry, valueSource.get(), expression, cursor, limit);
    }

    @Override
    public ObjectView read(Scope scope, String type, ObjectId id) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(id, "id must not be null");

        SchemaAndBehaviour halves = SchemaAndBehaviour.read(scope.tenantId(), schemaSource, behaviourSource);
        Schema schema = halves.schema();
        TypeDefinition resolved = BusinessObjectGuards.resolveType(schema, type);
        BusinessObjectGuards.authorize(authorizationPort, scope, Operation.READ, resolved.iri());

        ObjectView found = readPort.read(scope, new ReadRequest(id)).orElseThrow(() -> new ObjectNotFoundException(id));
        BusinessObjectGuards.requireMatchingType(schema, found.type(), resolved, id);
        BusinessObject stored = ObjectViewMapper.toBusinessObject(found);
        return ObjectViewMapper.toView(derivationPlanner
                .apply(scope, schema, halves.behaviour(), resolved, List.of(stored))
                .get(0));
    }

    /**
     * Builds the property lookup a {@link BrowseQuery}'s filter/sort/facet property names resolve
     * against: every property (by both IRI and short name) attributed to {@code typeIri} or any of
     * its transitive subtypes — a deliberately wider set than {@link
     * TypeHierarchy#concreteTypeAndSubtypes}, since a filter/sort/facet property declared only on a
     * concrete subtype must still resolve when browsing its abstract supertype.
     */
    private Map<String, PropertyDefinition> propertyIndex(Schema schema, String typeIri) {
        Map<String, PropertyDefinition> index = new HashMap<>();
        for (TypeRef typeRef : TypeHierarchy.typeAndSubtypes(schema, typeIri)) {
            TypeDefinition type = schema.type(typeRef.iri()).orElseThrow();
            for (PropertyDefinition property : type.properties()) {
                index.put(property.iri(), property);
                index.put(shortName(property.iri()), property);
            }
        }
        return index;
    }

    /**
     * Resolves a filter/sort/facet property reference (short name or full IRI) against {@code
     * index}, rejecting an unknown property, a multi-valued one — every one of the three query
     * clauses this method backs requires a scalar property, by design — or a
     * derived property whose rule is not materialised, since only a materialised rule's value ever
     * reaches {@code sq_object.props} for {@code BrowsePort} to filter, sort, or facet on. Records a
     * {@link Violation} and returns {@code null} on any failure, rather than throwing, so a
     * single {@link BrowseQuery} can report every violation it contains at once.
     */
    private PropertyDefinition resolveQueryableProperty(
            String nameOrIri,
            Behaviour behaviour,
            Map<String, PropertyDefinition> index,
            List<Violation> violations,
            String kind) {
        PropertyDefinition property = index.get(nameOrIri);
        if (property == null) {
            violations.add(new Violation(nameOrIri, "Unknown property '" + nameOrIri + "'"));
            return null;
        }
        if (!isScalar(property)) {
            violations.add(new Violation(
                    property.iri(),
                    "Property '" + shortName(property.iri()) + "' is multi-valued and cannot be used in a " + kind));
            return null;
        }
        Optional<DerivationRule> derivation = behaviour.derivation(property.iri());
        if (derivation.isPresent() && !derivation.get().materialised()) {
            violations.add(new Violation(
                    property.iri(),
                    "Property '" + shortName(property.iri()) + "' is a derived property that is not materialised "
                            + "and cannot be used in a " + kind));
            return null;
        }
        return property;
    }

    private static boolean isScalar(PropertyDefinition property) {
        OptionalInt max = property.cardinality().max();
        return max.isPresent() && max.getAsInt() == 1;
    }

    private List<Criterion> buildCriteria(
            List<BrowseQuery.Filter> filters,
            Behaviour behaviour,
            Map<String, PropertyDefinition> index,
            Optional<StateMachineDefinition> machine,
            QueryFieldRegistry registry,
            List<Violation> violations,
            List<PathCondition> pending) {
        List<Criterion> criteria = new ArrayList<>();
        for (BrowseQuery.Filter filter : filters) {
            Optional<StateMachineDefinition> state = stateMachineFor(filter.property(), index, machine);
            if (state.isPresent()) {
                stateCriterion(filter, state.get(), violations).ifPresent(criteria::add);
                continue;
            }
            Optional<QueryFieldRegistry.Via> via = pathField(filter.property(), registry);
            if (via.isPresent()) {
                pathCondition(via.get(), filter, violations, pending);
                continue;
            }
            PropertyDefinition property =
                    resolveQueryableProperty(filter.property(), behaviour, index, violations, "filter");
            if (property == null) {
                continue;
            }
            Optional<Operator> operator = parseOperatorToken(filter.operator());
            if (operator.isEmpty()) {
                violations.add(new Violation(filter.property(), "Unknown filter operator '" + filter.operator() + "'"));
                continue;
            }
            if (!operatorApplicable(operator.get(), property)) {
                violations.add(new Violation(
                        property.iri(),
                        "Operator '" + filter.operator() + "' is not applicable to property '"
                                + shortName(property.iri()) + "'"));
                continue;
            }
            Optional<Value> value = buildCriterionValue(property, operator.get(), filter.rawValue(), violations);
            criteria.add(new Criterion(property.iri(), operator.get(), value));
        }
        return criteria;
    }

    /**
     * @return the one-hop field a dotted name denotes, or empty when the name is a plain property name or an IRI
     */
    private static Optional<QueryFieldRegistry.Via> pathField(String name, QueryFieldRegistry registry) {
        if (!name.contains(".") || name.contains("#") || name.contains("/")) {
            return Optional.empty();
        }
        return registry.find(name)
                .filter(QueryFieldRegistry.Via.class::isInstance)
                .map(QueryFieldRegistry.Via.class::cast);
    }

    /**
     * Checks one flat dotted filter and, when it is sound, records it for resolution: the operator applies on the target
     * property, which is browsed for its matching ids, and the source is filtered to those ids. The resolution runs only
     * after every flat problem is known, so a refused request never browses a target.
     */
    private void pathCondition(
            QueryFieldRegistry.Via via,
            BrowseQuery.Filter filter,
            List<Violation> violations,
            List<PathCondition> pending) {
        PropertyDefinition target = via.property();
        Optional<Operator> operator = parseOperatorToken(filter.operator());
        if (operator.isEmpty()) {
            violations.add(new Violation(filter.property(), "Unknown filter operator '" + filter.operator() + "'"));
            return;
        }
        if (!operatorApplicable(operator.get(), target)) {
            violations.add(new Violation(
                    target.iri(),
                    "Operator '" + filter.operator() + "' is not applicable to property '" + shortName(target.iri())
                            + "'"));
            return;
        }
        int before = violations.size();
        Optional<Value> value = buildCriterionValue(target, operator.get(), filter.rawValue(), violations);
        if (violations.size() == before) {
            pending.add(new PathCondition(via, operator.get(), value));
        }
    }

    /**
     * A flat dotted filter that passed its checks and waits for its target browse.
     *
     * @param via the one-hop field
     * @param operator the operator, applied on the target
     * @param value the value, applied on the target; empty for the operators that take none
     */
    private record PathCondition(QueryFieldRegistry.Via via, Operator operator, Optional<Value> value) {}

    /**
     * Refuses a filter text whose any value does not coerce to its field's datatype, before any path is resolved.
     *
     * @throws InvalidFilterException naming every value that does not coerce
     */
    private void checkValues(FilterNode node, QueryFieldRegistry registry) {
        List<Violation> violations = new ArrayList<>();
        checkValues(node, registry, violations);
        if (!violations.isEmpty()) {
            throw new InvalidFilterException(violations.stream()
                    .map(violation -> FilterProblem.positionless(violation.message()))
                    .toList());
        }
    }

    private void checkValues(FilterNode node, QueryFieldRegistry registry, List<Violation> violations) {
        if (node instanceof FieldFilter field) {
            registry.find(field.path()).ifPresent(entry -> {
                JsonNode raw = field.value();
                Optional<Operator> operator = FilterOperators.fromFilterName(field.op(), raw != null && raw.isNull());
                if (operator.isPresent() && operator.get() != Operator.IS_NULL && operator.get() != Operator.NOT_NULL) {
                    entryValue(entry, raw, operator.get() == Operator.IN, violations);
                }
            });
        } else if (node instanceof AndFilter and) {
            and.operands().forEach(operand -> checkValues(operand, registry, violations));
        } else if (node instanceof OrFilter or) {
            or.operands().forEach(operand -> checkValues(operand, registry, violations));
        }
    }

    /**
     * Authorizes the browse of a one-hop path's target type, before any target is browsed.
     */
    private void authorizeTarget(Scope scope, QueryFieldRegistry.Via via) {
        BusinessObjectGuards.authorize(
                authorizationPort, scope, Operation.BROWSE, via.relationship().targetTypeIri());
    }

    /**
     * Authorizes every target type a path leaf of the filter text reaches.
     */
    private void authorizeTreeTargets(FilterNode node, QueryFieldRegistry registry, Scope scope) {
        if (node instanceof FieldFilter field) {
            registry.find(field.path())
                    .filter(QueryFieldRegistry.Via.class::isInstance)
                    .map(QueryFieldRegistry.Via.class::cast)
                    .ifPresent(via -> authorizeTarget(scope, via));
        } else if (node instanceof AndFilter and) {
            and.operands().forEach(operand -> authorizeTreeTargets(operand, registry, scope));
        } else if (node instanceof OrFilter or) {
            or.operands().forEach(operand -> authorizeTreeTargets(operand, registry, scope));
        }
    }

    /**
     * Converts a parsed filter-language node to a tree of criteria, coercing every value to its field's datatype.
     *
     * @throws InvalidFilterException if a value does not coerce to its field's datatype
     */
    private CriterionTree toTree(FilterNode node, QueryFieldRegistry registry, Scope scope, Schema schema) {
        return switch (node) {
            case FieldFilter field -> leafTree(field, registry, scope, schema);
            case AndFilter and ->
                new CriterionTree.And(and.operands().stream()
                        .map(operand -> toTree(operand, registry, scope, schema))
                        .toList());
            case OrFilter or ->
                new CriterionTree.Or(or.operands().stream()
                        .map(operand -> toTree(operand, registry, scope, schema))
                        .toList());
            case AnyFilter any -> throw new IllegalStateException("an any expression is expanded before conversion");
        };
    }

    private CriterionTree leafTree(FieldFilter field, QueryFieldRegistry registry, Scope scope, Schema schema) {
        QueryFieldRegistry.Entry entry = registry.find(field.path())
                .orElseThrow(() -> new InvalidFilterException(
                        List.of(FilterProblem.positionless("Unknown field path: '" + field.path() + "'"))));
        JsonNode raw = field.value();
        Operator operator = FilterOperators.fromFilterName(field.op(), raw != null && raw.isNull())
                .orElseThrow(() -> new InvalidFilterException(
                        List.of(FilterProblem.positionless("Unknown operator '" + field.op() + "'"))));
        List<Violation> violations = new ArrayList<>();
        Optional<Value> value = operator == Operator.IS_NULL || operator == Operator.NOT_NULL
                ? Optional.empty()
                : entryValue(entry, raw, operator == Operator.IN, violations);
        if (!violations.isEmpty()) {
            throw new InvalidFilterException(violations.stream()
                    .map(violation -> FilterProblem.positionless(violation.message()))
                    .toList());
        }
        return switch (entry) {
            case QueryFieldRegistry.Direct direct ->
                new CriterionTree.Leaf(new Criterion(direct.property().iri(), operator, value));
            case QueryFieldRegistry.State state -> new CriterionTree.Leaf(new Criterion(STATE_KEY, operator, value));
            case QueryFieldRegistry.Via via -> treeOf(paths.resolve(scope, schema, via, operator, value));
        };
    }

    /**
     * @return the criteria as one leaf, or as an AND of leaves when a path resolves to more than one
     */
    private static CriterionTree treeOf(List<Criterion> criteria) {
        if (criteria.size() == 1) {
            return new CriterionTree.Leaf(criteria.get(0));
        }
        return new CriterionTree.And(
                criteria.stream().<CriterionTree>map(CriterionTree.Leaf::new).toList());
    }

    /**
     * @return the value a condition carries, coerced element by element when it is a JSON array; a scalar under {@code
     *     is in} becomes a one-element list
     */
    private Optional<Value> valueOf(PropertyDefinition property, JsonNode raw, boolean in, List<Violation> violations) {
        if (raw == null) {
            return Optional.empty();
        }
        if (raw.isArray()) {
            List<Value> values = new ArrayList<>();
            for (JsonNode element : raw) {
                coerceFilterScalar(property, element.asText(), violations).ifPresent(values::add);
            }
            return violations.isEmpty() ? Optional.of(Value.list(values)) : Optional.empty();
        }
        Optional<Value> scalar = coerceFilterScalar(property, raw.asText(), violations);
        return in ? scalar.map(single -> Value.list(List.of(single))) : scalar;
    }

    /**
     * @return the test an {@code any} expansion applies to each field: whether the value coerces to the field's datatype
     */
    private FilterExpressionService.ValueFit valueFit() {
        return (entry, value) -> fits(entry.property(), value);
    }

    private boolean fits(PropertyDefinition property, JsonNode value) {
        if (value.isNull()) {
            return true;
        }
        if (value.isArray()) {
            for (JsonNode element : value) {
                if (coerceFilterScalar(property, element.asText(), new ArrayList<>())
                        .isEmpty()) {
                    return false;
                }
            }
            return true;
        }
        return coerceFilterScalar(property, value.asText(), new ArrayList<>()).isPresent();
    }

    private Optional<Value> buildCriterionValue(
            PropertyDefinition property, Operator operator, Optional<String> rawValue, List<Violation> violations) {
        if (operator == Operator.IS_NULL || operator == Operator.NOT_NULL) {
            return Optional.empty();
        }
        if (rawValue.isEmpty()) {
            violations.add(new Violation(property.iri(), "value required for operator " + operator));
            return Optional.empty();
        }
        String raw = rawValue.get();
        if (operator == Operator.IN) {
            String[] tokens = raw.split(",", -1);
            List<Value> values = new ArrayList<>();
            boolean allSucceeded = true;
            for (String token : tokens) {
                String trimmed = token.trim();
                if (trimmed.isEmpty()) {
                    violations.add(new Violation(property.iri(), "IN operator candidate value must not be blank"));
                    allSucceeded = false;
                    continue;
                }
                Optional<Value> coerced = coerceFilterScalar(property, trimmed, violations);
                if (coerced.isEmpty()) {
                    allSucceeded = false;
                    continue;
                }
                values.add(coerced.get());
            }
            if (!allSucceeded) {
                return Optional.empty();
            }
            return Optional.of(Value.list(values));
        }
        return coerceFilterScalar(property, raw, violations);
    }

    /**
     * Coerces one raw filter token to a {@link Value} per {@code property}'s datatype, via {@link
     * ValueCoercer#coerceScalarValue}. {@link ValueCoercer#coerceScalarValue}'s {@code INTEGER}/
     * {@code LONG} branch requires a {@link Number}, and its {@code BOOLEAN} branch requires a
     * {@link Boolean} — neither parses a numeric/boolean string itself — but a filter value always
     * arrives here as a raw {@link String}, so those two datatype families are pre-parsed before
     * the call. Every other datatype family (including relationship UUIDs) already accepts a raw
     * {@link String} as-is.
     */
    private Optional<Value> coerceFilterScalar(PropertyDefinition property, String raw, List<Violation> violations) {
        Object nativeValue = raw;
        if (property instanceof AttributeDefinition attribute) {
            switch (attribute.datatype()) {
                case INTEGER, LONG -> {
                    try {
                        nativeValue = new BigDecimal(raw);
                    } catch (NumberFormatException e) {
                        violations.add(new Violation(property.iri(), "expected an integer"));
                        return Optional.empty();
                    }
                }
                case BOOLEAN -> {
                    if ("true".equalsIgnoreCase(raw)) {
                        nativeValue = Boolean.TRUE;
                    } else if ("false".equalsIgnoreCase(raw)) {
                        nativeValue = Boolean.FALSE;
                    } else {
                        violations.add(new Violation(property.iri(), "expected a boolean"));
                        return Optional.empty();
                    }
                }
                default -> {
                    // DECIMAL/DOUBLE, STRING, DATE, DATE_TIME, ANY_URI, TIME, DURATION already
                    // accept the raw string as-is; ValueCoercer.coerceScalarValue parses it.
                }
            }
        }
        ValueCoercer.ScalarResult result = ValueCoercer.coerceScalarValue(property, nativeValue);
        if (!result.isSuccess()) {
            violations.add(new Violation(property.iri(), result.errorReason()));
            return Optional.empty();
        }
        return Optional.of(result.value());
    }

    /**
     * @return the value a condition on a registry entry carries: a state name becomes its state IRI, and any other value
     *     is coerced to its property's datatype
     */
    private Optional<Value> entryValue(
            QueryFieldRegistry.Entry entry, JsonNode raw, boolean in, List<Violation> violations) {
        if (entry instanceof QueryFieldRegistry.State state) {
            return stateValueFromJson(state.machine(), raw, in, violations);
        }
        return valueOf(entry.property(), raw, in, violations);
    }

    /**
     * @return the state value a filter-text leaf carries: one IRI, or a list for {@code is in} and for a JSON array
     */
    private static Optional<Value> stateValueFromJson(
            StateMachineDefinition machine, JsonNode raw, boolean in, List<Violation> violations) {
        if (raw == null) {
            return Optional.empty();
        }
        if (raw.isArray()) {
            List<String> tokens = new ArrayList<>();
            raw.forEach(element -> tokens.add(element.asText()));
            return stateValue(machine, tokens, true, violations);
        }
        return stateValue(machine, List.of(raw.asText()), in, violations);
    }

    /**
     * @return the state value a flat {@code filter[state][op]} parameter carries: a comma-separated list for {@code in}
     */
    private static Optional<Value> stateValueFromText(
            StateMachineDefinition machine, Operator operator, Optional<String> rawValue, List<Violation> violations) {
        if (operator == Operator.IS_NULL || operator == Operator.NOT_NULL) {
            return Optional.empty();
        }
        if (rawValue.isEmpty()) {
            violations.add(new Violation(StateNames.FIELD_NAME, "value required for operator " + operator));
            return Optional.empty();
        }
        if (operator != Operator.IN) {
            return stateValue(machine, List.of(rawValue.get()), false, violations);
        }
        List<String> tokens =
                Arrays.stream(rawValue.get().split(",", -1)).map(String::trim).toList();
        if (tokens.stream().anyMatch(String::isEmpty)) {
            violations.add(new Violation(StateNames.FIELD_NAME, "IN operator candidate value must not be blank"));
            return Optional.empty();
        }
        return stateValue(machine, tokens, true, violations);
    }

    /**
     * Resolves each state token to its state IRI. The value is empty when any token names no state; the violations say
     * which tokens did not.
     */
    private static Optional<Value> stateValue(
            StateMachineDefinition machine, List<String> tokens, boolean asList, List<Violation> violations) {
        List<Value> values = new ArrayList<>();
        for (String token : tokens) {
            Optional<String> iri = StateNames.iriOf(machine, token);
            if (iri.isPresent()) {
                values.add(Value.text(iri.get()));
            } else {
                violations.add(new Violation(StateNames.FIELD_NAME, "Unknown state '" + token + "'"));
            }
        }
        if (values.size() != tokens.size()) {
            return Optional.empty();
        }
        return asList ? Optional.of(Value.list(values)) : Optional.of(values.get(0));
    }

    /**
     * Checks one flat {@code filter[state][op]} parameter of a type with a state machine.
     *
     * @return the criterion on the state key, or empty when a problem was recorded
     */
    private static Optional<Criterion> stateCriterion(
            BrowseQuery.Filter filter, StateMachineDefinition machine, List<Violation> violations) {
        Optional<Operator> operator = parseOperatorToken(filter.operator());
        if (operator.isEmpty()) {
            violations.add(new Violation(filter.property(), "Unknown filter operator '" + filter.operator() + "'"));
            return Optional.empty();
        }
        if (!STATE_OPERATORS.contains(operator.get())) {
            violations.add(new Violation(
                    StateNames.FIELD_NAME,
                    "Operator '" + filter.operator() + "' is not applicable to property 'state'"));
            return Optional.empty();
        }
        int before = violations.size();
        Optional<Value> value = stateValueFromText(machine, operator.get(), filter.rawValue(), violations);
        if (violations.size() > before) {
            return Optional.empty();
        }
        return Optional.of(new Criterion(STATE_KEY, operator.get(), value));
    }

    /**
     * @return the state machine when {@code name} is the state field and no property of the browsed type has that name,
     *     otherwise empty
     */
    private static Optional<StateMachineDefinition> stateMachineFor(
            String name, Map<String, PropertyDefinition> index, Optional<StateMachineDefinition> machine) {
        return StateNames.isStateField(name) && !index.containsKey(name) ? machine : Optional.empty();
    }

    /**
     * Renames the state facet from its key to the field name, with state names and labels, when the browse asked for it.
     */
    private static Map<String, List<FacetBucket>> nameStateFacet(
            Map<String, List<FacetBucket>> facets, Optional<StateMachineDefinition> machine) {
        List<FacetBucket> buckets = facets.get(STATE_KEY);
        if (buckets == null || machine.isEmpty()) {
            return facets;
        }
        Map<String, List<FacetBucket>> named = new LinkedHashMap<>(facets);
        named.remove(STATE_KEY);
        named.put(StateNames.FIELD_NAME, StateNames.toBuckets(machine.get(), buckets));
        return named;
    }

    private List<Sort> buildSorts(
            List<BrowseQuery.SortKey> sortKeys,
            Behaviour behaviour,
            Map<String, PropertyDefinition> index,
            Optional<StateMachineDefinition> machine,
            List<Violation> violations) {
        List<Sort> sorts = new ArrayList<>();
        for (BrowseQuery.SortKey sortKey : sortKeys) {
            if (stateMachineFor(sortKey.property(), index, machine).isPresent()) {
                Optional<Direction> stateDirection = parseDirectionToken(sortKey.direction());
                if (stateDirection.isEmpty()) {
                    violations.add(
                            new Violation(sortKey.property(), "Unknown sort direction '" + sortKey.direction() + "'"));
                } else {
                    sorts.add(new Sort(STATE_KEY, stateDirection.get()));
                }
                continue;
            }
            PropertyDefinition property =
                    resolveQueryableProperty(sortKey.property(), behaviour, index, violations, "sort");
            if (property == null) {
                continue;
            }
            Optional<Direction> direction = parseDirectionToken(sortKey.direction());
            if (direction.isEmpty()) {
                violations.add(
                        new Violation(sortKey.property(), "Unknown sort direction '" + sortKey.direction() + "'"));
                continue;
            }
            sorts.add(new Sort(property.iri(), direction.get()));
        }
        return sorts;
    }

    private List<String> buildFacets(
            List<String> facets,
            Behaviour behaviour,
            Map<String, PropertyDefinition> index,
            Optional<StateMachineDefinition> machine,
            List<Violation> violations) {
        List<String> facetIris = new ArrayList<>();
        for (String nameOrIri : facets) {
            if (stateMachineFor(nameOrIri, index, machine).isPresent()) {
                facetIris.add(STATE_KEY);
                continue;
            }
            PropertyDefinition property = resolveQueryableProperty(nameOrIri, behaviour, index, violations, "facet");
            if (property == null) {
                continue;
            }
            if (!property.facet()) {
                violations.add(new Violation(
                        property.iri(), "Property '" + shortName(property.iri()) + "' is not a facet property"));
                continue;
            }
            facetIris.add(property.iri());
        }
        return facetIris;
    }

    private static boolean operatorApplicable(Operator operator, PropertyDefinition property) {
        return PropertyOperators.applicable(operator, property);
    }

    private static Optional<Operator> parseOperatorToken(String token) {
        return switch (token.toLowerCase(Locale.ROOT)) {
            case "eq" -> Optional.of(Operator.EQ);
            case "ne" -> Optional.of(Operator.NE);
            case "in" -> Optional.of(Operator.IN);
            case "lt" -> Optional.of(Operator.LT);
            case "lte" -> Optional.of(Operator.LTE);
            case "gt" -> Optional.of(Operator.GT);
            case "gte" -> Optional.of(Operator.GTE);
            case "contains" -> Optional.of(Operator.CONTAINS);
            case "startswith" -> Optional.of(Operator.STARTS_WITH);
            case "isnull" -> Optional.of(Operator.IS_NULL);
            case "notnull" -> Optional.of(Operator.NOT_NULL);
            default -> Optional.empty();
        };
    }

    private static Optional<Direction> parseDirectionToken(String token) {
        return switch (token.toLowerCase(Locale.ROOT)) {
            case "asc" -> Optional.of(Direction.ASC);
            case "desc" -> Optional.of(Direction.DESC);
            default -> Optional.empty();
        };
    }

    /**
     * Duplicated from {@link ValueCoercer}'s private identically-named helper rather than shared:
     * this codebase's established convention for this specific short pure function (the substring
     * after an IRI's last {@code #}, else after its last {@code /}, else the whole IRI) is to
     * duplicate it at each use site rather than introduce a shared dependency for one line of logic.
     */
    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
