package org.sequeless.app.rest;

/**
 * JSON response body for {@code GET /objects/{type}/properties/{property}/range}.
 *
 * @param property the short name of the bounded property
 * @param min the smallest text form of the value, or JSON {@code null} when no object has a value
 * @param max the largest text form of the value, or JSON {@code null} when no object has a value
 * @param approximate always {@code false}; always present
 */
public record RangeResponse(String property, String min, String max, boolean approximate) {}
