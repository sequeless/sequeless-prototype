package org.sequeless.spi.query;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.sequeless.spi.object.Page;
import org.sequeless.store.spi.Criterion;

/**
 * A single request to {@link BrowsePort#browse}: which types to search, how to filter, sort, and
 * page the results, and which properties to compute facet buckets for.
 *
 * @param types the resolved set of concrete type IRIs to query; the caller (core) expands an
 *     abstract type such as {@code WorkItem} to its concrete subtypes ({@code Task}, {@code
 *     Project}) using the schema's hierarchy before constructing this {@code Query} —
 *     the port itself never does hierarchy reasoning and never sees an abstract type IRI here;
 *     must not be {@code null}, must not be empty; returned as an unmodifiable copy so callers
 *     cannot mutate this query after construction
 * @param criteria the filter clauses to apply, combined with AND; must not be {@code null}; may be
 *     empty; returned as an unmodifiable copy so callers cannot mutate this query after
 *     construction
 * @param text a free-text search term to match against searchable properties, if any; must not be
 *     {@code null} (the {@link Optional} wrapper itself, not just its contents)
 * @param sorts the ordering clauses to apply, in list order; must not be {@code null}; may be
 *     empty, in which case the default order documented on {@link BrowsePort#browse} applies;
 *     returned as an unmodifiable copy so callers cannot mutate this query after construction
 * @param page the page of results to return; must not be {@code null}
 * @param facetProperties the property IRIs to compute facet buckets for; must not be {@code null};
 *     may be empty, in which case {@link QueryResult#facets()} is empty; returned as an
 *     unmodifiable copy so callers cannot mutate this query after construction
 * @param includeDeleted whether soft-deleted objects should be included; the current callers always
 *     pass {@code false}
 * @param rootIri the IRI of the type the browse was requested on, as the caller resolved it (it may
 *     be abstract, such as {@code WorkItem}, while {@code types} holds its concrete subtypes); must
 *     not be {@code null} or blank. A host that delegates to a Query-side service names the root
 *     class from this IRI and does not infer it from {@code types}.
 * @param tree the filter-language tree, combined with {@code criteria} by AND; must not be {@code null}; empty when the
 *     request carries no filter-language expression
 */
public record Query(
        Set<String> types,
        List<Criterion> criteria,
        Optional<String> text,
        List<Sort> sorts,
        Page page,
        List<String> facetProperties,
        boolean includeDeleted,
        String rootIri,
        Optional<CriterionTree> tree) {

    /**
     * Builds a query with no filter-language tree: the eight-argument form every caller before the filter language used.
     *
     * @see #Query(Set, List, Optional, List, Page, List, boolean, String, Optional)
     */
    public Query(
            Set<String> types,
            List<Criterion> criteria,
            Optional<String> text,
            List<Sort> sorts,
            Page page,
            List<String> facetProperties,
            boolean includeDeleted,
            String rootIri) {
        this(types, criteria, text, sorts, page, facetProperties, includeDeleted, rootIri, Optional.empty());
    }

    public Query {
        Objects.requireNonNull(tree, "tree must not be null");
        Objects.requireNonNull(types, "types must not be null");
        types = Set.copyOf(types);
        if (types.isEmpty()) {
            throw new IllegalArgumentException("Query types must not be empty");
        }
        Objects.requireNonNull(criteria, "criteria must not be null");
        criteria = List.copyOf(criteria);
        Objects.requireNonNull(text, "text must not be null");
        Objects.requireNonNull(sorts, "sorts must not be null");
        sorts = List.copyOf(sorts);
        Objects.requireNonNull(page, "page must not be null");
        Objects.requireNonNull(facetProperties, "facetProperties must not be null");
        facetProperties = List.copyOf(facetProperties);
        if (rootIri == null || rootIri.isBlank()) {
            throw new IllegalArgumentException("Query rootIri must not be blank");
        }
    }
}
