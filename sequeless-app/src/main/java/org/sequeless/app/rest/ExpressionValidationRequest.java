package org.sequeless.app.rest;

/**
 * The body of {@code POST /types/{type}/expressions/validate}.
 *
 * @param expression the expression text, not blank and at most 2000 characters
 */
public record ExpressionValidationRequest(String expression) {}
