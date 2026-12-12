package org.sequeless.app.vocabulary;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.CreateObjectAction;
import org.sequeless.ontology.automation.api.LogAction;
import org.sequeless.ontology.automation.api.SetPropertyAction;
import org.sequeless.ontology.automation.api.WebhookAction;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.PluginRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;

/**
 * The terms an Ontology author may use, as plain data: every datatype, property flag, trigger
 * kind, side effect kind, derivation kind and criterion operator, each with a label and a
 * description. The wording is English and is not localised.
 *
 * <p>The catalogue is built once and never changes. The datatype operators are not written here:
 * they come from {@link PropertyOperators}, the same rules the Browse validation applies, so the
 * catalogue and the query cannot drift apart. The two kind lookups, {@link #kindOf(Class)} and
 * {@link #derivationKindOf(Class)}, map each sealed subtype to the kind string the wire format
 * uses. The vocabulary test fails when a new constant or subtype has no entry.
 */
public final class VocabularyCatalogue {

    /** The namespace of every {@code sq:} term. */
    private static final String META = "https://sequeless.org/ns/meta#";

    /** The placeholder IRI of the probe attribute that asks {@link PropertyOperators} for operators. */
    private static final String PROBE_IRI = "urn:sequeless:vocabulary-probe";

    private static final Map<Class<? extends Action>, String> ACTION_KINDS = Map.of(
            SetPropertyAction.class, "SET_PROPERTY",
            CreateObjectAction.class, "CREATE_OBJECT",
            WebhookAction.class, "WEBHOOK",
            LogAction.class, "LOG");

    private static final Map<Class<? extends DerivationRule>, String> DERIVATION_KINDS = Map.of(
            RollupRule.class, "rollup",
            PluginRule.class, "plugin");

    private final List<DatatypeEntry> datatypes;
    private final List<PropertyFlagEntry> propertyFlags;
    private final List<KindEntry> triggerKinds;
    private final List<KindEntry> actionKinds;
    private final List<KindEntry> derivations;
    private final List<CriterionOperatorEntry> criterionOperators;

    /** Builds the catalogue from the fixed tables. */
    public VocabularyCatalogue() {
        this.datatypes = List.of(
                datatype(Datatype.STRING, "Text", "Free text of any length."),
                datatype(Datatype.BOOLEAN, "Yes or no", "A true or false value."),
                datatype(Datatype.INTEGER, "Whole number", "A whole number."),
                datatype(Datatype.LONG, "Large whole number", "A whole number that needs the range of a 64-bit value."),
                datatype(Datatype.DECIMAL, "Decimal number", "A number with a fractional part, kept exactly."),
                datatype(
                        Datatype.DOUBLE,
                        "Floating-point number",
                        "A number with a fractional part, kept as a 64-bit floating-point value."),
                datatype(Datatype.DATE, "Date", "A calendar date without a time of day."),
                datatype(Datatype.TIME, "Time", "A time of day without a date."),
                datatype(Datatype.DATE_TIME, "Date and time", "A calendar date with a time of day."),
                datatype(
                        Datatype.DURATION,
                        "Duration",
                        "A length of time, written as an ISO-8601 duration such as PT72H."),
                datatype(Datatype.ANY_URI, "Web address", "A URI or IRI, such as a link."));

        this.propertyFlags = List.of(
                flag(
                        "facet",
                        "Facet",
                        "boolean",
                        "Count the values of this property across matching objects, so the results page "
                                + "can offer them as a filter.",
                        "attribute",
                        "relationship"),
                flag(
                        "indexed",
                        "Indexed",
                        "boolean",
                        "Keep a database index for this property so filtering and sorting stay fast.",
                        "attribute",
                        "relationship"),
                flag("searchable", "Searchable", "boolean", "Include this property in free-text search.", "attribute"),
                flag(
                        "readOnly",
                        "Read only",
                        "boolean",
                        "Refuse writes to this property. A derived property is always read only.",
                        "attribute",
                        "relationship"),
                flag(
                        "displayLabel",
                        "Display label",
                        "boolean",
                        "Use this property as the text that names an object when another object refers " + "to it.",
                        "attribute"),
                flag(
                        "hidden",
                        "Hidden",
                        "boolean",
                        "Keep this property out of default displays. A type can be hidden the same way.",
                        "attribute",
                        "relationship"),
                flag(
                        "displayGroup",
                        "Display group",
                        "text",
                        "Name of the group that shows this property with others on object pages.",
                        "attribute",
                        "relationship"),
                flag(
                        "displayOrder",
                        "Display order",
                        "integer",
                        "Position among the other properties. Lower numbers come first.",
                        "attribute",
                        "relationship"),
                flag(
                        "filterable",
                        "Filterable",
                        "boolean",
                        "Allow filters on this property. It is on unless set to false.",
                        "attribute",
                        "relationship"),
                flag(
                        "sortable",
                        "Sortable",
                        "boolean",
                        "Allow sorting by this property. It is on by default only for single-valued " + "properties.",
                        "attribute",
                        "relationship"));

        this.triggerKinds = List.of(
                kind("USER_ACTION", "User action", "A person fires the transition from the API or the UI."),
                kind(
                        "ON_CHANGE",
                        "On change",
                        "The transition is evaluated again when the object, or an object it watches, changes.",
                        parameter(
                                "watch",
                                "Watched relationships",
                                "Relationships to follow. Empty means the object itself.",
                                "property-list",
                                false)),
                kind(
                        "TIMER",
                        "Timer",
                        "The transition fires once a set time has passed since the object entered its state.",
                        parameter(
                                "after",
                                "Wait",
                                "How long to wait, as an ISO-8601 duration such as PT72H.",
                                "iso-duration",
                                true)),
                kind(
                        "EXTERNAL_SIGNAL",
                        "External signal",
                        "The transition fires when a named signal arrives for the object.",
                        parameter(
                                "signalName",
                                "Signal name",
                                "The name a caller sends to the signal endpoint.",
                                "text",
                                true)));

        this.actionKinds = List.of(
                kind(
                        "SET_PROPERTY",
                        "Set a property",
                        "Write a fixed value, or the result of an Expression, to a property of the same object.",
                        parameter(
                                "property", "Property", "The property of the same object to write.", "property", true),
                        parameter("value", "Value", "A fixed value to write.", "value", false),
                        parameter(
                                "expression",
                                "Expression",
                                "An Expression whose result is written.",
                                "expression",
                                false)),
                kind(
                        "CREATE_OBJECT",
                        "Create an object",
                        "Add an object of another type, filled from fixed values or Expressions.",
                        parameter("type", "Type", "The type of the object to create.", "type", true),
                        parameter(
                                "properties",
                                "Properties",
                                "The values of the new object's properties, each fixed or an Expression.",
                                "assignment-list",
                                false)),
                kind(
                        "WEBHOOK",
                        "Call a web address",
                        "Send an HTTP request. The address and the body are Templates.",
                        parameter(
                                "url", "Address", "The web address to call, written as a Template.", "template", true),
                        closedParameter(
                                "method",
                                "Method",
                                "The HTTP method. POST when none is given.",
                                false,
                                List.of(
                                        new ChoiceEntry("GET", "GET"),
                                        new ChoiceEntry("POST", "POST"),
                                        new ChoiceEntry("PUT", "PUT"),
                                        new ChoiceEntry("PATCH", "PATCH"),
                                        new ChoiceEntry("DELETE", "DELETE"))),
                        parameter("body", "Body", "The request body, written as a Template.", "template", false)),
                kind(
                        "LOG",
                        "Write a log entry",
                        "Write a message to the application log. The message is a Template.",
                        parameter(
                                "message", "Message", "The text to write, written as a Template.", "template", true)));

        this.derivations = List.of(
                kind(
                        "rollup",
                        "Rollup",
                        "Aggregate a property of related objects, such as a count or a sum.",
                        closedParameter(
                                "function",
                                "Function",
                                "The aggregate to compute.",
                                true,
                                List.of(
                                        new ChoiceEntry("count", "Count"),
                                        new ChoiceEntry("sum", "Sum"),
                                        new ChoiceEntry("min", "Smallest"),
                                        new ChoiceEntry("max", "Largest"),
                                        new ChoiceEntry("avg", "Average"))),
                        parameter("over", "Related type", "The type of the objects that are aggregated.", "type", true),
                        parameter(
                                "via",
                                "Relationship",
                                "The property that links the related objects to this object.",
                                "property",
                                true),
                        parameter(
                                "of", "Aggregated property", "Required for sum, min, max and avg.", "property", false),
                        parameter(
                                "filter",
                                "Filter",
                                "Conditions the related objects must meet.",
                                "criterion-list",
                                false),
                        parameter(
                                "materialised",
                                "Materialised",
                                "Keep the value stored, so that filters and sorts can use it.",
                                "boolean",
                                false)),
                kind(
                        "plugin",
                        "Plugin",
                        "Compute the value in code registered under a name.",
                        parameter(
                                "pluginName",
                                "Plugin name",
                                "The name the plugin is registered under.",
                                "text",
                                true)));

        this.criterionOperators = List.of(
                criterion("eq", "is", "eq"),
                criterion("ne", "is not", "ne"),
                criterion("in", "is one of", "in"),
                criterion("lt", "is less than", "lt"),
                criterion("lte", "is at most", "lte"),
                criterion("gt", "is greater than", "gt"),
                criterion("gte", "is at least", "gte"),
                criterion("contains", "contains", "contains"),
                criterion("startswith", "starts with", "startsWith"),
                criterion("isnull", "is empty", "isNull"),
                criterion("notnull", "is not empty", "notNull"));
    }

    /**
     * @param actionType the sealed {@link Action} subtype to name
     * @return the side effect kind string the wire format uses, for example {@code SET_PROPERTY}
     * @throws IllegalArgumentException if {@code actionType} has no kind
     */
    public static String kindOf(Class<? extends Action> actionType) {
        String kind = ACTION_KINDS.get(actionType);
        if (kind == null) {
            throw new IllegalArgumentException("No side effect kind for " + actionType.getName());
        }
        return kind;
    }

    /**
     * @param ruleType the sealed {@link DerivationRule} subtype to name
     * @return the derivation kind string, {@code rollup} or {@code plugin}
     * @throws IllegalArgumentException if {@code ruleType} has no kind
     */
    public static String derivationKindOf(Class<? extends DerivationRule> ruleType) {
        String kind = DERIVATION_KINDS.get(ruleType);
        if (kind == null) {
            throw new IllegalArgumentException("No derivation kind for " + ruleType.getName());
        }
        return kind;
    }

    /** @return the datatypes, in the order of the table */
    public List<DatatypeEntry> datatypes() {
        return datatypes;
    }

    /** @return the property flags, in the order of the table */
    public List<PropertyFlagEntry> propertyFlags() {
        return propertyFlags;
    }

    /** @return the trigger kinds, in the order of the table */
    public List<KindEntry> triggerKinds() {
        return triggerKinds;
    }

    /** @return the side effect kinds, in the order of the table */
    public List<KindEntry> actionKinds() {
        return actionKinds;
    }

    /** @return the derivation kinds, in the order of the table */
    public List<KindEntry> derivations() {
        return derivations;
    }

    /** @return the criterion operators, in the order of the table */
    public List<CriterionOperatorEntry> criterionOperators() {
        return criterionOperators;
    }

    private static DatatypeEntry datatype(Datatype datatype, String label, String description) {
        return new DatatypeEntry(datatype.name(), label, description, datatype.xsdIri(), operatorsOf(datatype));
    }

    /**
     * The operators a filter accepts on a single-valued attribute of {@code datatype}, asked of
     * {@link PropertyOperators} with a probe attribute that has default flags and cardinality
     * {@code 0..1}.
     */
    private static List<String> operatorsOf(Datatype datatype) {
        AttributeDefinition probe = new AttributeDefinition(
                PROBE_IRI,
                datatype.name(),
                Cardinality.range(0, 1),
                false,
                false,
                false,
                false,
                false,
                DisplayHints.none(),
                datatype);
        return PropertyOperators.operators(probe, Optional.empty()).stream()
                .map(PropertyOperators::token)
                .toList();
    }

    private static PropertyFlagEntry flag(
            String name, String label, String valueType, String description, String... appliesTo) {
        return new PropertyFlagEntry(name, label, description, META + name, valueType, List.of(appliesTo));
    }

    private static KindEntry kind(String kind, String label, String description, ParameterEntry... parameters) {
        return new KindEntry(kind, label, description, List.of(parameters));
    }

    private static ParameterEntry parameter(
            String name, String label, String description, String valueType, boolean required) {
        return new ParameterEntry(name, META + name, label, description, valueType, required, null);
    }

    private static ParameterEntry closedParameter(
            String name, String label, String description, boolean required, List<ChoiceEntry> choices) {
        return new ParameterEntry(name, META + name, label, description, "choice", required, choices);
    }

    private static CriterionOperatorEntry criterion(String name, String label, String term) {
        return new CriterionOperatorEntry(name, label, META + term);
    }

    /**
     * One datatype a property may hold.
     *
     * @param name the enum constant name, which property responses use, for example {@code DATE_TIME}
     * @param label the English label
     * @param description the English description
     * @param xsd the XML Schema datatype IRI from {@link Datatype#xsdIri()}
     * @param operators the REST operator names a filter accepts on it, in the fixed order
     */
    public record DatatypeEntry(String name, String label, String description, String xsd, List<String> operators) {}

    /**
     * One ontology property flag.
     *
     * @param name the short name in the Ontology, for example {@code facet}
     * @param label the English label
     * @param description the English description
     * @param iri the term IRI in the {@code sq:} namespace
     * @param valueType {@code boolean}, {@code integer} or {@code text}
     * @param appliesTo {@code attribute}, {@code relationship} or both
     */
    public record PropertyFlagEntry(
            String name, String label, String description, String iri, String valueType, List<String> appliesTo) {}

    /**
     * One trigger kind, side effect kind or derivation kind.
     *
     * @param kind the wire string, for example {@code TIMER} or {@code rollup}
     * @param label the English label
     * @param description the English description
     * @param parameters the parameters the kind takes, in order; empty when it takes none
     */
    public record KindEntry(String kind, String label, String description, List<ParameterEntry> parameters) {}

    /**
     * One parameter of a kind.
     *
     * @param name the parameter name, which is also the term name in the {@code sq:} namespace
     * @param iri the term IRI, {@code https://sequeless.org/ns/meta#} followed by the name
     * @param label the English label
     * @param description the English description
     * @param valueType the parameter's value type, for example {@code text} or {@code choice}
     * @param required whether the parameter must be given
     * @param choices the closed set of values, or {@code null} for a free value
     */
    public record ParameterEntry(
            String name,
            String iri,
            String label,
            String description,
            String valueType,
            boolean required,
            List<ChoiceEntry> choices) {}

    /**
     * One value of a closed parameter.
     *
     * @param value the value the wire format carries
     * @param label the English label shown for the value
     */
    public record ChoiceEntry(String value, String label) {}

    /**
     * One criterion operator a rollup filter may use.
     *
     * @param name the REST operator name, for example {@code startswith}
     * @param label the English label
     * @param iri the ontology term IRI, which differs from {@code name} in letter case for some
     */
    public record CriterionOperatorEntry(String name, String label, String iri) {}
}
