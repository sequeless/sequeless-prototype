package org.sequeless.app.rest;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * JSON response body for a single facet value/count pair, rendered by {@link
 * QueryResultResponse#facets()}.
 *
 * @param value the display string this bucket counts: for a reference-typed facet property the
 *     target object's {@code sq:displayLabel} value (or the target id as text if the target type
 *     declares no {@code sq:displayLabel} property or the label is absent), and for a scalar facet
 *     property that property's lexical value
 * @param count the number of matching objects with this value; never negative
 * @param id the target object's id, for a reference-typed facet; omitted otherwise
 * @param label the target's display label, for a reference-typed facet; omitted when the target
 *     has none or cannot be read
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record FacetBucketResponse(String value, long count, String id, String label) {

    /**
     * A bucket with no target id and no label, as a scalar facet's bucket is.
     *
     * @param value the display string this bucket counts
     * @param count the number of matching objects with this value; never negative
     */
    public FacetBucketResponse(String value, long count) {
        this(value, count, null, null);
    }
}
