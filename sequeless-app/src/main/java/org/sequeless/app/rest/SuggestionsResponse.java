package org.sequeless.app.rest;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * JSON response body for {@code GET /objects/{type}/properties/{property}/suggestions}.
 *
 * @param property the short name of the property the values belong to
 * @param approximate {@code true} when the values come from a scan and carry no counts; always present
 * @param items the suggested values, in order, at most the requested limit
 */
public record SuggestionsResponse(String property, boolean approximate, List<Item> items) {

    /**
     * One suggested value.
     *
     * @param value the text form of the value
     * @param label the display label, present only when it differs from {@code value}; omitted otherwise
     * @param count the exact number of matching objects, present only for a facet property; omitted otherwise
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Item(String value, String label, Long count) {}
}
