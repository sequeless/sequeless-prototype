package org.sequeless.app.rest;

import java.util.List;
import java.util.Optional;
import org.sequeless.kernel.values.BoolValue;
import org.sequeless.kernel.values.DateTimeValue;
import org.sequeless.kernel.values.DateValue;
import org.sequeless.kernel.values.DecimalValue;
import org.sequeless.kernel.values.IntegerValue;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.TextValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.CreateObjectAction;
import org.sequeless.ontology.automation.api.LogAction;
import org.sequeless.ontology.automation.api.SetPropertyAction;
import org.sequeless.ontology.automation.api.WebhookAction;

/**
 * JSON rendering of one Side effect ({@code sq:action}) of a transition, as {@link
 * TransitionSummaryResponse#actions()} lists it. The {@code kind} member comes first and names
 * the variant; absent values are JSON {@code null}, never omitted.
 *
 * <p>Property and type names are short names, not IRIs, like every other name in a type
 * descriptor. {@code url}, {@code body} and {@code message} are Templates and are returned
 * unrendered; {@code expression} is bare Expression text.
 *
 * <p>Independent of {@link TypeResponseMapper}, so other responses can render an action the same
 * way.
 */
public sealed interface ActionResponse
        permits ActionResponse.SetProperty, ActionResponse.CreateObject, ActionResponse.Webhook, ActionResponse.Log {

    /**
     * Maps one {@link Action} onto its wire representation. The {@code switch} is exhaustive over
     * the sealed {@link Action} hierarchy with no {@code default} branch, so a fifth action variant
     * fails to compile here rather than rendering nothing.
     *
     * @param action the released automation action to render; must not be {@code null}
     * @return the variant's wire record, with {@code kind} set to its wire name
     */
    static ActionResponse from(Action action) {
        return switch (action) {
            case SetPropertyAction set ->
                new SetProperty(
                        "SET_PROPERTY",
                        shortName(set.propertyIri()),
                        wireValue(set.value()),
                        set.expression().orElse(null));
            case CreateObjectAction create ->
                new CreateObject(
                        "CREATE_OBJECT",
                        shortName(create.typeIri()),
                        create.properties().stream()
                                .map(assignment -> new PropertyAssignment(
                                        shortName(assignment.propertyIri()),
                                        wireValue(assignment.value()),
                                        assignment.expression().orElse(null)))
                                .toList());
            case WebhookAction webhook ->
                new Webhook(
                        "WEBHOOK",
                        webhook.url(),
                        webhook.method(),
                        webhook.body().orElse(null));
            case LogAction log -> new Log("LOG", log.message());
        };
    }

    /**
     * A property assignment: its value, or its expression, or both absent.
     *
     * @param property the short name of the property assigned
     * @param value the wire value of a literal assignment, or {@code null}
     * @param expression the Expression text of a computed assignment, or {@code null}
     */
    record PropertyAssignment(String property, Object value, String expression) {}

    /**
     * {@code SET_PROPERTY}: sets one property of the object.
     *
     * @param kind always {@code SET_PROPERTY}
     * @param property the short name of the property set
     * @param value the wire value of a literal, or {@code null} when {@code expression} is set
     * @param expression the Expression text computing the value, or {@code null}
     */
    record SetProperty(String kind, String property, Object value, String expression) implements ActionResponse {}

    /**
     * {@code CREATE_OBJECT}: creates an object of a type, with its assignments in declared order.
     *
     * @param kind always {@code CREATE_OBJECT}
     * @param type the short name of the type created
     * @param properties the assignments, in the order the Ontology declares them
     */
    record CreateObject(String kind, String type, List<PropertyAssignment> properties) implements ActionResponse {}

    /**
     * {@code WEBHOOK}: sends an HTTP request when the transition fires.
     *
     * @param kind always {@code WEBHOOK}
     * @param url the URL Template, unrendered
     * @param method the HTTP method
     * @param body the body Template, unrendered, or {@code null} when the request has no body
     */
    record Webhook(String kind, String url, String method, String body) implements ActionResponse {}

    /**
     * {@code LOG}: writes a message to the log when the transition fires.
     *
     * @param kind always {@code LOG}
     * @param message the message Template, unrendered
     */
    record Log(String kind, String message) implements ActionResponse {}

    /**
     * Renders an optional {@link Value}, {@code null} when absent. The {@code switch} mirrors {@code
     * ObjectPropertyMapper}'s value rendering, exhaustive over the sealed {@link Value} hierarchy.
     */
    private static Object wireValue(Optional<Value> value) {
        return value.map(ActionResponse::renderValue).orElse(null);
    }

    private static Object renderValue(Value value) {
        return switch (value) {
            case TextValue text -> text.value();
            case IntegerValue integer -> integer.value();
            case DecimalValue decimal -> decimal.value();
            case BoolValue bool -> bool.value();
            case DateTimeValue dateTime -> dateTime.value();
            case DateValue date -> date.value();
            case ReferenceValue reference -> reference.target().value();
            case ListValue list ->
                list.values().stream().map(ActionResponse::renderValue).toList();
        };
    }

    /**
     * The local name after an IRI's last {@code #}, or after its last {@code /} if there is no
     * {@code #}, or the whole IRI if neither is present: the same rule as {@link
     * TypeResponseMapper}.
     */
    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
