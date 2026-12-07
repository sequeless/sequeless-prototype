package org.sequeless.app.rest;

import java.util.List;
import java.util.Map;

/**
 * The page envelope of the runs listing. The listing has no facets, so {@code facets} is always an empty object.
 *
 * @param items the runs of the page, newest first
 * @param page the 0-based page number
 * @param size the page size after the caps are applied
 * @param totalItems the number of runs that match the filters
 * @param totalPages the number of pages of {@code size} runs
 * @param facets always an empty map
 */
public record RunPageResponse(
        List<RunResponse> items, int page, int size, long totalItems, int totalPages, Map<String, Object> facets) {}
