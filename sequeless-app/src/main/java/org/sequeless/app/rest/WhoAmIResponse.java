package org.sequeless.app.rest;

import java.util.Set;
import org.sequeless.app.admin.WhoAmIResult;

/**
 * JSON response body for {@code GET /whoami}.
 *
 * <p>This is a transport-layer shape, deliberately distinct from {@link WhoAmIResult}: it exists so
 * a future change to the wire format (renaming a field, restructuring the decision) never forces a
 * change to the use case's own result type, {@link WhoAmIResult}, and vice versa. {@link #from(WhoAmIResult)} is the
 * single place that maps between the two.
 *
 * @param tenant the tenant identifier the request was scoped to
 * @param principal the caller's identifier
 * @param displayName the caller's display name; until a display-name source exists, the principal id
 * @param roles the caller's roles
 * @param decision the authorization decision that authorized this read
 */
public record WhoAmIResponse(
        String tenant, String principal, String displayName, Set<String> roles, Decision decision) {

    /**
     * The authorization outcome, reported alongside the identity it was made for.
     *
     * @param allowed whether the operation was permitted
     * @param reason the port's explanation for the decision
     */
    public record Decision(boolean allowed, String reason) {}

    /**
     * Maps a core {@link WhoAmIResult} onto its wire representation.
     *
     * @param result the use case result to map; must not be {@code null}
     * @return the equivalent {@link WhoAmIResponse}
     */
    public static WhoAmIResponse from(WhoAmIResult result) {
        return new WhoAmIResponse(
                result.tenantId().value(),
                result.principal().id(),
                result.principal().id(),
                result.principal().roles(),
                new Decision(result.decision().allowed(), result.decision().reason()));
    }
}
