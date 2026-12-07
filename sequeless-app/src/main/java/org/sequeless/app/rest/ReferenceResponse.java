package org.sequeless.app.rest;

import java.util.UUID;

/**
 * JSON form of one relationship target, as an entry of {@link BusinessObjectResponse#references()}.
 *
 * @param id the target object's id
 * @param type the target's short type name; when the target cannot be read, the short name of the relationship's
 *     declared range
 * @param label the value of the target type's first display-label attribute as text, or {@code null} when the type
 *     declares none, the value is absent, or the target cannot be read
 */
public record ReferenceResponse(UUID id, String type, String label) {}
