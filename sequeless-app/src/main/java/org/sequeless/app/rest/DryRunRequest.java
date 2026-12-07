package org.sequeless.app.rest;

import java.util.Map;

/**
 * The body of {@code POST /types/{type}/transitions/{name}/dry-run}. Every member is optional, and {@code {}} is valid.
 *
 * @param state the state short name to evaluate from, or {@code null} for the transition's own from state
 * @param properties property values by short name, shaped as on {@code POST /objects/{type}}; derived and read-only
 *     properties are allowed, because guards read them; {@code null} for none
 * @param guard a guard expression that replaces the stored guard for this call, at most 2000 characters; {@code null}
 *     to keep the stored guard
 */
public record DryRunRequest(String state, Map<String, Object> properties, String guard) {}
