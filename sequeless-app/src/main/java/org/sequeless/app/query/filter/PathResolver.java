package org.sequeless.app.query.filter;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.IntFunction;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.query.BrowsePort;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.Query;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.validation.TypeHierarchy;
import org.sequeless.store.spi.Criterion;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.Violation;

/**
 * Resolves a one-hop path such as {@code assignedTo.name is 'Ada'} to a condition on the source. The operator applies on
 * the target type: the target type is browsed for the ids of the objects that match, and the source is then filtered to
 * the sources whose relationship points at one of those ids. A source without the relationship never matches, and an
 * empty target set matches nothing.
 */
public final class PathResolver {

    /** The largest page the target browse reads: the query port's page size limit. */
    static final int PAGE_SIZE = 500;

    /** The most target ids a path may resolve to; beyond it the path is refused. */
    static final int MAX_TARGETS = 1000;

    private final BrowsePort browsePort;

    /**
     * @param browsePort the port the target type is browsed through; must not be {@code null}
     */
    public PathResolver(BrowsePort browsePort) {
        this.browsePort = Objects.requireNonNull(browsePort, "browsePort must not be null");
    }

    /**
     * Browses the target type of {@code via} for the objects that match {@code operator} and {@code value} on its
     * property, then returns the condition the source must meet. The caller authorizes the target browse first.
     *
     * @param scope the tenant and principal the target browse runs for; must not be {@code null}
     * @param schema the schema the target type is read from; must not be {@code null}
     * @param via the one-hop field being filtered; must not be {@code null}
     * @param operator the operator, applied on the target; must not be {@code null}
     * @param value the value, applied on the target; empty for the operators that take none
     * @return one {@code IN} criterion on the relationship, or the contradictory pair when no target matches
     * @throws InvalidQueryException if more than {@link #MAX_TARGETS} targets match, naming the path
     */
    public List<Criterion> resolve(
            Scope scope, Schema schema, QueryFieldRegistry.Via via, Operator operator, Optional<Value> value) {
        String targetIri = via.relationship().targetTypeIri();
        Set<String> concreteTypes = TypeHierarchy.concreteTypeAndSubtypes(schema, targetIri);
        List<ObjectId> ids;
        if (concreteTypes.isEmpty()) {
            ids = List.of();
        } else {
            Criterion targetCriterion = new Criterion(via.target().iri(), operator, value);
            ids = targetIds(
                    pathName(via),
                    page -> browsePort.browse(
                            scope,
                            schema,
                            new Query(
                                    concreteTypes,
                                    List.of(targetCriterion),
                                    Optional.empty(),
                                    List.of(),
                                    new Page(page, PAGE_SIZE),
                                    List.of(),
                                    false,
                                    targetIri)));
        }
        return criteria(via.relationship().iri(), ids);
    }

    /**
     * Reads the ids of a target browse: page 0 of {@link #PAGE_SIZE}, then page 1 when more than one page matches.
     *
     * @param path the path being resolved, named in the refusal; must not be {@code null}
     * @param page the browse of one page, by its zero-based number; must not be {@code null}
     * @return every matching id, in page order
     * @throws InvalidQueryException if more than {@link #MAX_TARGETS} objects match
     */
    static List<ObjectId> targetIds(String path, IntFunction<QueryResult> page) {
        QueryResult first = page.apply(0);
        long total = first.total();
        if (total > MAX_TARGETS) {
            throw new InvalidQueryException(List.of(new Violation(
                    path, "Path '" + path + "' matches more than " + MAX_TARGETS + " objects; narrow the filter")));
        }
        List<ObjectId> ids = new ArrayList<>(idsOf(first));
        if (total > PAGE_SIZE) {
            ids.addAll(idsOf(page.apply(1)));
        }
        return List.copyOf(ids);
    }

    /**
     * @param relationshipIri the relationship the source reaches its target by; must not be {@code null}
     * @param ids the target ids; must not be {@code null}
     * @return one {@code IN} criterion over {@code ids}, or, when {@code ids} is empty, the pair {@code IS_NULL} and
     *     {@code NOT_NULL} on the relationship, which no source meets
     */
    static List<Criterion> criteria(String relationshipIri, List<ObjectId> ids) {
        if (ids.isEmpty()) {
            return List.of(
                    new Criterion(relationshipIri, Operator.IS_NULL, Optional.empty()),
                    new Criterion(relationshipIri, Operator.NOT_NULL, Optional.empty()));
        }
        List<Value> references = ids.stream().map(Value::ref).toList();
        return List.of(new Criterion(relationshipIri, Operator.IN, Optional.of(Value.list(references))));
    }

    private static List<ObjectId> idsOf(QueryResult result) {
        return result.items().stream().map(ObjectView::id).toList();
    }

    private static String pathName(QueryFieldRegistry.Via via) {
        return via.path();
    }
}
