package org.sequeless.app.query;

import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.query.api.QueryService;
import org.sequeless.query.field.api.ClassRef;
import org.sequeless.query.field.api.FieldPath;
import org.sequeless.query.field.api.FieldScope;
import org.sequeless.query.field.api.FieldType;
import org.sequeless.spi.query.FacetBucket;

/**
 * Turns the released facet buckets into the prototype's {@link FacetBucket}s. A reference facet's bucket keeps the
 * target id, and gains the target's display label through {@link ReferenceLabelResolver}; the bucket's {@code value}
 * is the label, or the id text when the label is absent or the target type declares no display label.
 *
 * <p>Buckets are not merged by label and none is dropped: two targets that share a label give two buckets, each with
 * its own id. A reference bucket is ordered by count descending, then by value in code point order, as the released
 * query orders its own. A non-reference facet passes through, its buckets converted in place.
 *
 * <p>A reference facet whose target type declares no display label is not read at all: its buckets take the id text
 * as their value. Otherwise each distinct target of the browse is read once across all its reference facets.
 */
final class ReferenceFacetLabels {

    private static final Comparator<String> CODE_POINT_ORDER = (left, right) ->
            Arrays.compare(left.codePoints().toArray(), right.codePoints().toArray());

    private static final Comparator<FacetBucket> BUCKET_ORDER =
            Comparator.comparingLong(FacetBucket::count).reversed().thenComparing(FacetBucket::value, CODE_POINT_ORDER);

    private final ReferenceLabelResolver resolver;

    /**
     * @param queryService the released query service, used for the reads; must not be {@code null}
     */
    ReferenceFacetLabels(QueryService queryService) {
        this.resolver =
                new ReferenceLabelResolver(Objects.requireNonNull(queryService, "queryService must not be null"));
    }

    /**
     * @param scope the browse's scope; must not be {@code null}
     * @param schema the prototype schema, for the target types' display labels; must not be {@code null}
     * @param fieldScope the scope the browse resolved, for each facet's field type; must not be {@code null}
     * @param facets the released facet buckets, keyed by path; must not be {@code null}
     * @return the same facets, in the prototype's form; each reference facet's buckets carry their target id and label
     */
    Map<FieldPath, List<FacetBucket>> apply(
            Scope scope,
            Schema schema,
            FieldScope fieldScope,
            Map<FieldPath, List<org.sequeless.query.api.FacetBucket>> facets) {
        Map<FieldPath, Optional<String>> referenceLabelIris = new LinkedHashMap<>();
        facets.keySet().forEach(path -> {
            if (isReference(path, fieldScope)) {
                referenceLabelIris.put(path, targetLabelIri(path, schema));
            }
        });

        Set<ObjectId> labelledTargets = new LinkedHashSet<>();
        referenceLabelIris.forEach((path, labelIri) -> {
            if (labelIri.isPresent()) {
                facets.get(path).forEach(bucket -> labelledTargets.add(idOf(bucket)));
            }
        });
        Map<ObjectId, ReferenceLabelResolver.Resolved> resolved =
                labelledTargets.isEmpty() ? Map.of() : resolver.resolve(scope, schema, labelledTargets);

        Map<FieldPath, List<FacetBucket>> result = new LinkedHashMap<>();
        facets.forEach((path, buckets) -> {
            if (referenceLabelIris.containsKey(path)) {
                boolean labelled = referenceLabelIris.get(path).isPresent();
                result.put(path, referenceBuckets(buckets, labelled, resolved));
            } else {
                result.put(
                        path,
                        buckets.stream()
                                .map(bucket -> new FacetBucket(bucket.value(), bucket.count()))
                                .toList());
            }
        });
        return result;
    }

    private static boolean isReference(FieldPath path, FieldScope fieldScope) {
        return fieldScope.facets().stream()
                .anyMatch(field -> field.path().equals(path) && field.type() == FieldType.OBJECT_REF);
    }

    private static Optional<String> targetLabelIri(FieldPath path, Schema schema) {
        ClassRef target = path.segments().get(0).targetClass();
        return target == null ? Optional.empty() : ReferenceLabelResolver.displayLabelIri(schema, target.iri());
    }

    private static List<FacetBucket> referenceBuckets(
            List<org.sequeless.query.api.FacetBucket> buckets,
            boolean labelled,
            Map<ObjectId, ReferenceLabelResolver.Resolved> resolved) {
        return buckets.stream()
                .map(bucket -> {
                    String id = bucket.value();
                    Optional<String> label = labelled ? labelOf(resolved, id) : Optional.empty();
                    return new FacetBucket(label.orElse(id), bucket.count(), id, label.orElse(null));
                })
                .sorted(BUCKET_ORDER)
                .toList();
    }

    private static Optional<String> labelOf(Map<ObjectId, ReferenceLabelResolver.Resolved> resolved, String id) {
        ReferenceLabelResolver.Resolved target = resolved.get(new ObjectId(UUID.fromString(id)));
        return target == null ? Optional.empty() : target.label();
    }

    private static ObjectId idOf(org.sequeless.query.api.FacetBucket bucket) {
        return new ObjectId(UUID.fromString(bucket.value()));
    }
}
