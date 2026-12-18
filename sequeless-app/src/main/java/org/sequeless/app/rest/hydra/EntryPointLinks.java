package org.sequeless.app.rest.hydra;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Pattern;
import org.sequeless.app.rest.TypeResponseMapper;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.TriggerKind;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * The operation links that the entry point lists. For each type of the schema it gives one link per
 * operation the type supports (browse, read, add, edit, delete) and one fire link per user-fireable
 * transition of its state machine.
 *
 * <p>The class is pure: the schema and the state machines come in as arguments, and no framework
 * type is used. The names, titles, descriptions and status codes are fixed by the Hydra operations
 * contract.
 */
public final class EntryPointLinks {

    /** The six kinds of operation a type can carry. */
    public enum Verb {
        BROWSE,
        READ,
        ADD,
        EDIT,
        DELETE,
        FIRE
    }

    /**
     * One variable of an operation's template.
     *
     * @param name the variable name
     * @param required whether the caller must give the variable
     * @param comment the description of the variable
     */
    public record Variable(String name, boolean required, String comment) {}

    /**
     * One status code an operation can answer with.
     *
     * @param code the HTTP status code
     * @param title the description of the status, copied from the controller annotation
     */
    public record Status(int code, String title) {}

    /**
     * One operation as the entry point lists it.
     *
     * @param name the api:name, for example {@code Project.edit} or {@code Project.fire.hold}
     * @param typeName the local name of the type
     * @param verb the kind of operation
     * @param method the HTTP method
     * @param template the template, with the base IRI or the path prefix in front
     * @param variables the template variables
     * @param title the title
     * @param description the description
     * @param expects the compact id of the request class, or null when there is no body
     * @param returns the class IRI the operation returns, {@code hydra:Collection}, or null
     * @param possibleStatus the status codes the operation can answer with
     */
    public record OperationLink(
            String name,
            String typeName,
            Verb verb,
            String method,
            String template,
            List<Variable> variables,
            String title,
            String description,
            String expects,
            String returns,
            List<Status> possibleStatus) {}

    private static final Pattern WIRE_NAME = Pattern.compile("^[A-Za-z][A-Za-z0-9_.-]*$");
    private static final String FIRE_REQUEST = "api:FireRequest";
    private static final String COLLECTION = "hydra:Collection";
    private static final String EXPAND_COMMENT = "Optional. Expand the listed relations.";

    /*
     * The status codes of each verb, copied from the @ApiResponse annotations of ObjectsController.
     * Each comment gives the annotation block, from its first line to its closing line.
     */
    private static final Map<Verb, List<Status>> STATUSES = Map.of(
            // ObjectsController.java:161-169
            Verb.BROWSE,
            List.of(
                    new Status(200, "The requested page"),
                    new Status(400, "An invalid filter/sort/facet property or operator"),
                    new Status(404, "No such type")),
            // ObjectsController.java:374-382
            Verb.READ,
            List.of(
                    new Status(200, "The matching object"),
                    new Status(
                            400,
                            "An unknown relationship in expand, more than three names, or more than 200 related objects"),
                    new Status(404, "No such type, or no such object")),
            // ObjectsController.java:410-418
            Verb.ADD,
            List.of(
                    new Status(201, "The created object"),
                    new Status(400, "A structural or SHACL validation failure"),
                    new Status(404, "No such type")),
            // ObjectsController.java:444-460
            Verb.EDIT,
            List.of(
                    new Status(200, "The updated object"),
                    new Status(400, "A structural/SHACL validation failure, or a body/If-Match version mismatch"),
                    new Status(404, "No such type, or no such object"),
                    new Status(409, "The stored object is not at the expected version"),
                    new Status(428, "Neither a body version nor an If-Match header was supplied")),
            // ObjectsController.java:487-495
            Verb.DELETE,
            List.of(
                    new Status(204, "Deleted"),
                    new Status(404, "No such type, or no such object"),
                    new Status(409, "The stored object is not at the expected version")),
            // ObjectsController.java:604-618
            Verb.FIRE,
            List.of(
                    new Status(200, "The object after the transition"),
                    new Status(404, "No such type, or no such object"),
                    new Status(
                            409,
                            "The stored object is not at the expected version, or the named transition is"
                                    + " not available (no such transition, wrong current state, or its guard"
                                    + " failed)"),
                    new Status(428, "Neither a body version nor an If-Match header was supplied")));

    private EntryPointLinks() {}

    /**
     * Builds the operation links of every type in the schema, in schema order. A type or a
     * transition whose name fails the wire-name rule gets no links.
     *
     * @param schema the schema whose types are listed
     * @param stateMachineOf the state machine of a type IRI, empty when the type has none
     * @param iris the IRI builder of the API, which gives every template its IRI: the base IRI when it is set,
     *     otherwise the context path and the API base path, for example {@code /api}
     * @return the links: per type, browse, read, add (not for an abstract type), edit, delete, and
     *     then one fire link per user-fireable transition
     */
    public static List<OperationLink> links(
            Schema schema, Function<String, Optional<StateMachineDefinition>> stateMachineOf, JsonLdIris iris) {
        List<OperationLink> links = new ArrayList<>();
        for (TypeDefinition type : schema.types()) {
            String typeName = localName(type.iri());
            if (!isWireName(typeName)) {
                continue;
            }
            addTypeOperations(links, type, typeName, iris);
            for (Transition transition : userTransitions(stateMachineOf.apply(type.iri()))) {
                links.add(fire(type, typeName, transition, iris));
            }
        }
        return List.copyOf(links);
    }

    /**
     * The text after the last {@code #} or {@code /} of an IRI, or the whole IRI when it has neither.
     *
     * @param iri the IRI
     * @return its local name
     */
    static String localName(String iri) {
        return iri.substring(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
    }

    /**
     * The one wire-name rule: the name starts with a letter and holds only letters, digits, {@code _},
     * {@code .} and {@code -}.
     *
     * @param name the name to test
     * @return true when the name matches the rule
     */
    static boolean isWireName(String name) {
        return name != null && WIRE_NAME.matcher(name).matches();
    }

    private static List<Transition> userTransitions(Optional<StateMachineDefinition> machine) {
        return machine.map(StateMachineDefinition::transitions).orElse(List.of()).stream()
                .filter(transition -> transition.trigger().kind() == TriggerKind.USER_ACTION)
                .filter(transition -> isWireName(transition.name()))
                .toList();
    }

    private static void addTypeOperations(
            List<OperationLink> links, TypeDefinition type, String typeName, JsonLdIris iris) {
        String path = "/objects/" + typeName;
        String typeIri = type.iri();
        Variable id = new Variable("id", true, "The id of the " + typeName + ".");
        Variable expand = new Variable("expand", false, EXPAND_COMMENT);
        links.add(operation(
                typeName + ".browse",
                typeName,
                Verb.BROWSE,
                "GET",
                iris.iri(path + "{?q,filter,sort,page,size,expand}"),
                List.of(
                        new Variable("q", false, "Optional. Text to search for."),
                        new Variable("filter", false, "Optional. A filter expression."),
                        new Variable("sort", false, "Optional. The sort order."),
                        new Variable("page", false, "Optional. The page number."),
                        new Variable("size", false, "Optional. The page size."),
                        expand),
                "Browse " + typeName,
                "Browse the " + typeName + ".",
                null,
                COLLECTION));
        links.add(operation(
                typeName + ".read",
                typeName,
                Verb.READ,
                "GET",
                iris.iri(path + "/{id}{?expand}"),
                List.of(id, expand),
                "Read a " + typeName,
                "Read the " + typeName + ".",
                null,
                typeIri));
        if (!type.isAbstract()) {
            links.add(operation(
                    typeName + ".add",
                    typeName,
                    Verb.ADD,
                    "POST",
                    iris.iri(path),
                    List.of(),
                    "Add a " + typeName,
                    "Add the " + typeName + ".",
                    "api:" + typeName + ".AddRequest",
                    typeIri));
        }
        links.add(operation(
                typeName + ".edit",
                typeName,
                Verb.EDIT,
                "PUT",
                iris.iri(path + "/{id}"),
                List.of(id),
                "Edit a " + typeName,
                "Edit the " + typeName + ". Replaces all of its properties. Send the version you read.",
                "api:" + typeName + ".EditRequest",
                typeIri));
        links.add(operation(
                typeName + ".delete",
                typeName,
                Verb.DELETE,
                "DELETE",
                iris.iri(path + "/{id}"),
                List.of(id),
                "Delete a " + typeName,
                "Delete the " + typeName + ".",
                null,
                null));
    }

    private static OperationLink fire(TypeDefinition type, String typeName, Transition transition, JsonLdIris iris) {
        String label = TypeResponseMapper.transitionLabel(transition);
        return operation(
                typeName + ".fire." + transition.name(),
                typeName,
                Verb.FIRE,
                "POST",
                iris.iri("/objects/" + typeName + "/{id}/transitions/" + transition.name()),
                List.of(new Variable("id", true, "The id of the " + typeName + ".")),
                "Fire " + label + " on a " + typeName,
                "Fire " + label + " on the " + typeName + "." + guardSentence(transition),
                FIRE_REQUEST,
                type.iri());
    }

    private static String guardSentence(Transition transition) {
        return transition
                .guardMessage()
                .filter(message -> !message.isBlank())
                .map(message -> " " + message)
                .orElse("");
    }

    private static OperationLink operation(
            String name,
            String typeName,
            Verb verb,
            String method,
            String template,
            List<Variable> variables,
            String title,
            String description,
            String expects,
            String returns) {
        return new OperationLink(
                name,
                typeName,
                verb,
                method,
                template,
                variables,
                title,
                description,
                expects,
                returns,
                STATUSES.get(verb));
    }
}
