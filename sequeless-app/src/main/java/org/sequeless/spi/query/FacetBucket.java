package org.sequeless.spi.query;

import java.util.Objects;

/**
 * A single value/count pair within one property's facet, as returned by {@link
 * BrowsePort#browse}. {@code value} is always a display string: for a reference-typed facet
 * property it is the target object's {@code sq:displayLabel}-marked property value, or the target
 * id as text if the target type declares no {@code sq:displayLabel} property or the label is
 * absent; for a scalar facet property it is the lexical value of that property. {@code id} and
 * {@code label} are the structured form of a reference bucket. Two targets that share a label give
 * two buckets with equal {@code value} and different {@code id}, so only {@code id} identifies a
 * reference bucket.
 *
 * @param value the display string this bucket counts; must not be {@code null}
 * @param count the number of matching objects with this value; must not be negative
 * @param id the target object's id as text for a reference-typed facet, or {@code null} for a
 *     scalar facet
 * @param label the target's display label for a reference-typed facet, or {@code null} when the
 *     target declares none or cannot be read; always {@code null} for a scalar facet
 */
public record FacetBucket(String value, long count, String id, String label) {

    public FacetBucket {
        Objects.requireNonNull(value, "value must not be null");
        if (count < 0) {
            throw new IllegalArgumentException("FacetBucket count must not be negative");
        }
    }

    /**
     * A bucket with no target id and no label, as a scalar facet's bucket is.
     *
     * @param value the display string this bucket counts; must not be {@code null}
     * @param count the number of matching objects with this value; must not be negative
     */
    public FacetBucket(String value, long count) {
        this(value, count, null, null);
    }
}
