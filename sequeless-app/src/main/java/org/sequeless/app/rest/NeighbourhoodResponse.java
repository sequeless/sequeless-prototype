package org.sequeless.app.rest;

import java.util.List;
import java.util.UUID;
import org.sequeless.app.query.related.ObjectNeighbourhood;

/**
 * JSON response body for {@code GET /objects/{type}/{id}/neighbourhood}: the object, its outgoing groups and its
 * incoming groups.
 *
 * @param object the object itself
 * @param outgoing one group per relationship the object's type declares, present even when empty
 * @param incoming one group per relationship that points at the object's type or a supertype, omitted when it has no
 *     match and its scan is complete
 */
public record NeighbourhoodResponse(
        NodeResponse object, List<OutgoingResponse> outgoing, List<IncomingResponse> incoming) {

    /**
     * @param neighbourhood the use case's result; must not be {@code null}
     * @return the wire rendering of {@code neighbourhood}
     */
    static NeighbourhoodResponse from(ObjectNeighbourhood.Neighbourhood neighbourhood) {
        return new NeighbourhoodResponse(
                NodeResponse.from(neighbourhood.object()),
                neighbourhood.outgoing().stream().map(OutgoingResponse::from).toList(),
                neighbourhood.incoming().stream().map(IncomingResponse::from).toList());
    }

    /**
     * One object as the neighbourhood shows it.
     *
     * @param id the object's id
     * @param type the short name of the object's type
     * @param label the object's display label, or {@code null}
     * @param state the short name of the object's state, or {@code null}
     */
    public record NodeResponse(UUID id, String type, String label, String state) {

        static NodeResponse from(ObjectNeighbourhood.Node node) {
            return new NodeResponse(node.id().value(), node.type(), node.label(), node.state());
        }
    }

    /**
     * An outgoing relationship and the targets it holds.
     *
     * @param relationship the relationship's short name
     * @param relationshipIri the relationship's IRI
     * @param label the relationship's display label
     * @param targetType the short name of the range type
     * @param maxCardinality the integer maximum, or {@code null} when unbounded
     * @param total the number of stored target ids
     * @param items the first readable targets, at most the limit
     */
    public record OutgoingResponse(
            String relationship,
            String relationshipIri,
            String label,
            String targetType,
            Integer maxCardinality,
            long total,
            List<NodeResponse> items) {

        static OutgoingResponse from(ObjectNeighbourhood.Outgoing group) {
            return new OutgoingResponse(
                    group.relationship(),
                    group.relationshipIri(),
                    group.label(),
                    group.targetType(),
                    group.maxCardinality(),
                    group.total(),
                    group.items().stream().map(NodeResponse::from).toList());
        }
    }

    /**
     * An incoming relationship and the source objects that hold the object.
     *
     * @param relationship the relationship's short name
     * @param relationshipIri the relationship's IRI
     * @param label the relationship's display label
     * @param sourceType the short name of the topmost type that declares the relationship
     * @param total the number of source objects that hold the object
     * @param complete whether {@code total} covers every source object
     * @param items the first matching sources, at most the limit
     */
    public record IncomingResponse(
            String relationship,
            String relationshipIri,
            String label,
            String sourceType,
            long total,
            boolean complete,
            List<NodeResponse> items) {

        static IncomingResponse from(ObjectNeighbourhood.Incoming group) {
            return new IncomingResponse(
                    group.relationship(),
                    group.relationshipIri(),
                    group.label(),
                    group.sourceType(),
                    group.total(),
                    group.complete(),
                    group.items().stream().map(NodeResponse::from).toList());
        }
    }
}
