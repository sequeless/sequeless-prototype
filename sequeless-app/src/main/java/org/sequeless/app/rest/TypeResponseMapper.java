package org.sequeless.app.rest;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.kernel.values.BoolValue;
import org.sequeless.kernel.values.DateTimeValue;
import org.sequeless.kernel.values.DateValue;
import org.sequeless.kernel.values.DecimalValue;
import org.sequeless.kernel.values.IntegerValue;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.TextValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.ExternalSignalTrigger;
import org.sequeless.ontology.behaviour.api.OnChangeTrigger;
import org.sequeless.ontology.behaviour.api.PluginRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.TimerTrigger;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.TriggerKind;
import org.sequeless.ontology.behaviour.api.TriggerSpec;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.store.core.api.TypeDescription;
import org.sequeless.store.core.derivation.FilterNodeToCriterion;
import org.sequeless.store.spi.Criterion;
import org.sequeless.store.spi.Operator;

/**
 * Maps the {@code org.sequeless.ontology.schema.api} and {@code org.sequeless.ontology.behaviour.api}
 * types, and {@link TypeDescription} from {@code org.sequeless.store.core.api}, onto their {@link
 * TypesController} wire representations. Factored out of {@link
 * TypesController} itself, mirroring {@link WhoAmIResponse#from(org.sequeless.app.admin.WhoAmIResult)},
 * because both {@link TypeSummaryResponse} and {@link TypeDetailResponse} need the same
 * superTypes-to-short-names rendering.
 *
 * <p>Public so that the Hydra discovery code can reuse the label rule; it remains the only label rule in the app.
 */
public final class TypeResponseMapper {

    /**
     * Operator tokens as the REST filter grammar spells them (see {@code
     * DefaultObjectQueryService.parseOperatorToken}), keyed by {@link Operator}. Three operators
     * do not lowercase their enum name verbatim ({@code STARTS_WITH} -&gt; {@code startswith},
     * {@code IS_NULL} -&gt; {@code isnull}, {@code NOT_NULL} -&gt; {@code notnull}); the rest do
     * (e.g. {@code EQ} -&gt; {@code eq}).
     */
    private static final Map<Operator, String> OPERATOR_TOKENS = Map.ofEntries(
            Map.entry(Operator.EQ, "eq"),
            Map.entry(Operator.NE, "ne"),
            Map.entry(Operator.IN, "in"),
            Map.entry(Operator.LT, "lt"),
            Map.entry(Operator.LTE, "lte"),
            Map.entry(Operator.GT, "gt"),
            Map.entry(Operator.GTE, "gte"),
            Map.entry(Operator.CONTAINS, "contains"),
            Map.entry(Operator.STARTS_WITH, "startswith"),
            Map.entry(Operator.IS_NULL, "isnull"),
            Map.entry(Operator.NOT_NULL, "notnull"));

    private TypeResponseMapper() {}

    /**
     * @param schema the schema to render; must not be {@code null}
     * @return one {@link TypeSummaryResponse} per {@link Schema#types()}, in the same order, with
     *     {@code superTypes} resolved to short names via a {@code Map<iri, name>} built once for
     *     this call
     */
    static List<TypeSummaryResponse> toSummaries(Schema schema) {
        Map<String, String> namesByIri = namesByIri(schema);
        return schema.types().stream().map(type -> toSummary(type, namesByIri)).toList();
    }

    /**
     * @param description the resolved, authorized type with its state machine and derivations; must
     *     not be {@code null}
     * @param schema the schema the rollup filters of {@code description} are resolved against; must
     *     not be {@code null}
     * @return the {@link TypeDetailResponse} rendering of {@code description}, with {@code
     *     properties} left in the order {@link TypeDefinition#properties()} already provides, and
     *     every transition's {@code actions} empty
     */
    static TypeDetailResponse toDetail(TypeDescription description, Schema schema) {
        return toDetail(description, schema, new Automation(schema.ontologyVersion(), Map.of()));
    }

    /**
     * Renders a type's detail with each transition's Side effects taken from {@code automation}.
     *
     * @param description the resolved, authorized type with its state machine and derivations; must
     *     not be {@code null}
     * @param schema the schema the rollup filters of {@code description} are resolved against; must
     *     not be {@code null}
     * @param automation the automation whose Side effects render each transition's {@code actions};
     *     must not be {@code null}
     * @return the {@link TypeDetailResponse} rendering of {@code description}, with {@code
     *     properties} left in the order {@link TypeDefinition#properties()} already provides
     */
    static TypeDetailResponse toDetail(TypeDescription description, Schema schema, Automation automation) {
        TypeDefinition type = description.type();
        List<String> superTypeNames =
                type.superTypes().stream().map(TypeResponseMapper::shortName).toList();
        List<PropertyResponse> properties = type.properties().stream()
                .map(property -> toProperty(property, description.derivations(), schema))
                .toList();
        return new TypeDetailResponse(
                type.iri(),
                shortName(type.iri()),
                type.label(),
                type.isAbstract(),
                superTypeNames,
                type.displayHints().group().orElse(null),
                type.displayHints().hidden(),
                properties,
                description
                        .stateMachine()
                        .map(machine -> toStateMachineResponse(machine, automation))
                        .orElse(null));
    }

    /**
     * Maps a {@link StateMachineDefinition} onto its {@link StateMachineResponse}.
     *
     * <p>{@code machine.states()} is rendered without re-sorting: it already arrives sorted by
     * {@code (displayOrder, iri)} — {@code SnapshotMapper}'s own contract, mirroring {@link
     * #toDetail(TypeDefinition)}'s identical reliance on {@link TypeDefinition#properties()}'s
     * pre-sorted order.
     *
     * <p>{@code machine.transitions()} is rendered <em>un</em>filtered: every transition of every
     * {@link TriggerKind} — {@code USER_ACTION}, {@code ON_CHANGE}, {@code TIMER}, {@code
     * EXTERNAL_SIGNAL} — is mapped, because this descriptor backs {@code GET
     * /types/{nameOrIri}}, a read-only type-level view a UI consumes to diagram the complete state
     * machine, including the automated transitions a client can never itself fire. This is
     * deliberately asymmetric with {@link
     * org.sequeless.app.rest.ObjectsController#transitions}: that per-object endpoint still filters
     * to {@code USER_ACTION}-only transitions, because it lists the transitions a client may
     * actually fire via {@code POST .../transitions/{name}}, whereas the automated kinds can only
     * ever be fired by the engine itself ({@code fireAutomated}).
     *
     * @param machine the state machine to render; must not be {@code null}
     * @param automation the Side effects of every transition, keyed by {@link TransitionRef}
     */
    private static StateMachineResponse toStateMachineResponse(StateMachineDefinition machine, Automation automation) {
        List<StateResponse> states =
                machine.states().stream().map(TypeResponseMapper::toState).toList();
        List<TransitionSummaryResponse> transitions = machine.transitions().stream()
                .map(transition -> toTransitionSummary(transition, machine.iri(), automation))
                .toList();
        return new StateMachineResponse(
                machine.iri(), states, shortName(machine.initialState().iri()), transitions);
    }

    private static StateResponse toState(State state) {
        return new StateResponse(state.iri(), shortName(state.iri()), state.label(), state.displayOrder());
    }

    /**
     * Maps one transition, including its raw guard, its guard message and its Side effects in the
     * order the automation lists them. The automation is looked up by the transition's
     * {@link TransitionRef}; a transition it does not list has no Side effects.
     */
    private static TransitionSummaryResponse toTransitionSummary(
            Transition transition, String machineIri, Automation automation) {
        TriggerSpec trigger = transition.trigger();
        List<ActionResponse> actions =
                automation.actions(new TransitionRef(machineIri, transition.fromStateIri(), transition.name())).stream()
                        .map(ActionResponse::from)
                        .toList();
        return new TransitionSummaryResponse(
                transition.name(),
                shortName(transition.fromStateIri()),
                shortName(transition.toStateIri()),
                transition.guard().isPresent(),
                trigger.kind().name(),
                triggerAfter(trigger),
                triggerSignalName(trigger),
                triggerWatch(trigger),
                transition.guard().orElse(null),
                transition.guardMessage().orElse(null),
                actions,
                transitionLabel(transition));
    }

    /**
     * The display label of a transition: its {@code sq:label} (else {@code rdfs:label}, already
     * folded into {@link Transition#label()}), with a blank value treated as absent. Without one, the
     * humanised transition name. This is the only label rule in the app; controllers call it too.
     *
     * @param transition the transition to label; must not be {@code null}
     * @return the label; never {@code null} and never blank
     */
    public static String transitionLabel(Transition transition) {
        return transition
                .label()
                .map(String::trim)
                .filter(label -> !label.isEmpty())
                .orElseGet(() -> humanise(transition.name()));
    }

    /**
     * Humanises a transition name: each run of {@code _}, {@code -} and white space becomes one
     * space; a space goes between a lower-case letter or digit and a following upper-case letter, and
     * between an upper-case letter and an upper-case letter followed by a lower-case one; then the
     * first letter of each word is upper-cased. For example {@code autoClose} gives {@code Auto Close}
     * and {@code SLAReview} gives {@code SLA Review}.
     *
     * @param name the transition name; must not be {@code null}
     * @return the humanised name, or {@code name} itself when it has no letter or digit to show
     */
    private static String humanise(String name) {
        String spaced = name.replaceAll("[_\\-\\s]+", " ")
                .replaceAll("([a-z0-9])([A-Z])", "$1 $2")
                .replaceAll("([A-Z])([A-Z][a-z])", "$1 $2")
                .trim();
        String humanised = Arrays.stream(spaced.split(" "))
                .filter(word -> !word.isEmpty())
                .map(word -> word.substring(0, 1).toUpperCase(Locale.ROOT) + word.substring(1))
                .collect(Collectors.joining(" "));
        return humanised.isEmpty() ? name : humanised;
    }

    /**
     * Renders {@link TransitionSummaryResponse#after()} from a transition's {@link TriggerSpec}, an
     * exhaustive {@code switch} over the sealed hierarchy with no {@code default} branch, mirroring
     * {@link #toDerivationResponse(DerivationRule, Schema)}'s own exhaustive switch.
     */
    private static String triggerAfter(TriggerSpec trigger) {
        return switch (trigger) {
            case TimerTrigger timer -> timer.after().toString();
            case UserActionTrigger ignored -> null;
            case OnChangeTrigger ignored -> null;
            case ExternalSignalTrigger ignored -> null;
        };
    }

    /** Renders {@link TransitionSummaryResponse#signalName()} from a transition's {@link TriggerSpec}. */
    private static String triggerSignalName(TriggerSpec trigger) {
        return switch (trigger) {
            case ExternalSignalTrigger signal -> signal.signalName();
            case UserActionTrigger ignored -> null;
            case OnChangeTrigger ignored -> null;
            case TimerTrigger ignored -> null;
        };
    }

    /**
     * Renders {@link TransitionSummaryResponse#watch()} from a transition's {@link TriggerSpec}: the
     * watched properties' short names for an {@link OnChangeTrigger}, empty (never {@code null}) for
     * every other trigger kind.
     */
    private static List<String> triggerWatch(TriggerSpec trigger) {
        return switch (trigger) {
            case OnChangeTrigger onChange ->
                onChange.watchIris().stream().map(TypeResponseMapper::shortName).toList();
            case UserActionTrigger ignored -> List.of();
            case TimerTrigger ignored -> List.of();
            case ExternalSignalTrigger ignored -> List.of();
        };
    }

    private static TypeSummaryResponse toSummary(TypeDefinition type, Map<String, String> namesByIri) {
        List<String> superTypeNames = type.superTypes().stream()
                .map(iri -> namesByIri.getOrDefault(iri, shortName(iri)))
                .toList();
        return new TypeSummaryResponse(
                type.iri(), namesByIri.get(type.iri()), type.label(), type.isAbstract(), superTypeNames);
    }

    private static Map<String, String> namesByIri(Schema schema) {
        List<TypeDefinition> types = schema.types();
        List<String> names = schema.names();
        Map<String, String> namesByIri = new HashMap<>();
        for (int i = 0; i < types.size(); i++) {
            namesByIri.put(types.get(i).iri(), names.get(i));
        }
        return namesByIri;
    }

    /**
     * Maps one {@link PropertyDefinition} onto its {@link PropertyResponse}. The {@code switch} is
     * exhaustive over the sealed {@link PropertyDefinition} hierarchy with no {@code default}
     * branch, so a third permitted implementation arriving later would fail this compilation unit
     * rather than silently falling through unmapped.
     *
     * @param property the property to render; must not be {@code null}
     * @param derivations the derivation of each derived property of the type, keyed by property
     *     IRI; a property with no entry has no {@code derivation} in its response
     * @param schema the schema the rollup filters are resolved against
     */
    private static PropertyResponse toProperty(
            PropertyDefinition property, Map<String, DerivationRule> derivations, Schema schema) {
        Optional<DerivationRule> rule = Optional.ofNullable(derivations.get(property.iri()));
        return switch (property) {
            case AttributeDefinition attribute ->
                new AttributePropertyResponse(
                        "attribute",
                        attribute.iri(),
                        shortName(attribute.iri()),
                        attribute.label(),
                        attribute.order(),
                        attribute.displayHints().group().orElse(null),
                        attribute.displayHints().hidden(),
                        attribute.facet(),
                        attribute.indexed(),
                        attribute.searchable(),
                        attribute.readOnly(),
                        attribute.cardinality().min(),
                        attribute.cardinality().max().isPresent()
                                ? attribute.cardinality().max().getAsInt()
                                : null,
                        attribute.datatype().name(),
                        derivationOf(attribute.iri(), derivations, schema),
                        PropertyOperators.filterable(property, rule),
                        PropertyOperators.sortable(property, rule),
                        PropertyOperators.operators(property, rule).stream()
                                .map(PropertyOperators::token)
                                .toList());
            case RelationshipDefinition relationship ->
                new RelationshipPropertyResponse(
                        "relationship",
                        relationship.iri(),
                        shortName(relationship.iri()),
                        relationship.label(),
                        relationship.order(),
                        relationship.displayHints().group().orElse(null),
                        relationship.displayHints().hidden(),
                        relationship.facet(),
                        relationship.indexed(),
                        relationship.searchable(),
                        relationship.readOnly(),
                        relationship.cardinality().min(),
                        relationship.cardinality().max().isPresent()
                                ? relationship.cardinality().max().getAsInt()
                                : null,
                        relationship.targetTypeIri(),
                        relationship.inverseIri().orElse(null),
                        relationship.transitive(),
                        derivationOf(relationship.iri(), derivations, schema),
                        PropertyOperators.filterable(property, rule),
                        PropertyOperators.sortable(property, rule),
                        PropertyOperators.operators(property, rule).stream()
                                .map(PropertyOperators::token)
                                .toList());
        };
    }

    /**
     * @param propertyIri the IRI of the property being rendered
     * @param derivations the derivation of each derived property of the type, keyed by property IRI
     * @param schema the schema the rollup filters are resolved against
     * @return the {@link DerivationResponse} of {@code propertyIri}, or {@code null} if the property
     *     is not derived
     */
    private static DerivationResponse derivationOf(
            String propertyIri, Map<String, DerivationRule> derivations, Schema schema) {
        DerivationRule rule = derivations.get(propertyIri);
        return rule == null ? null : toDerivationResponse(rule, schema);
    }

    /**
     * Maps one {@link DerivationRule} onto its {@link DerivationResponse}, an exhaustive {@code
     * switch} over the sealed {@link DerivationRule} hierarchy with no {@code default} branch,
     * mirroring {@link #toProperty(PropertyDefinition, Map, Schema)}'s own exhaustive switch.
     */
    private static DerivationResponse toDerivationResponse(DerivationRule rule, Schema schema) {
        return switch (rule) {
            case RollupRule rollup ->
                new DerivationResponse("rollup", rollupSummary(rollup, schema), rollup.materialised());
            case PluginRule plugin ->
                new DerivationResponse("plugin", "plugin(" + plugin.pluginName() + ")", plugin.materialised());
        };
    }

    /**
     * Renders a rollup as {@code function(Source via Via of Of where criteria)}. The released filter
     * tree is bridged to the flat criteria the query port runs, so the summary shows the same
     * criteria the aggregate is computed with: an {@code IN} criterion renders its list value.
     */
    private static String rollupSummary(RollupRule rollup, Schema schema) {
        StringBuilder summary = new StringBuilder();
        summary.append(rollup.function().name().toLowerCase(Locale.ROOT))
                .append('(')
                .append(shortName(rollup.sourceTypeIri()))
                .append(" via ")
                .append(shortName(rollup.viaIri()));
        if (rollup.ofPropertyIri().isPresent()) {
            summary.append(" of ").append(shortName(rollup.ofPropertyIri().get()));
        }
        List<Criterion> criteria = rollup.criteria()
                .map(node -> FilterNodeToCriterion.toCriteria(node, schema, rollup.sourceTypeIri()))
                .orElse(List.of());
        if (!criteria.isEmpty()) {
            summary.append(" where ")
                    .append(criteria.stream()
                            .map(TypeResponseMapper::criterionSummary)
                            .collect(Collectors.joining(" and ")));
        }
        summary.append(')');
        return summary.toString();
    }

    private static String criterionSummary(Criterion criterion) {
        String property = shortName(criterion.property());
        String operator = OPERATOR_TOKENS.get(criterion.operator());
        if (criterion.value().isEmpty()) {
            return property + " " + operator;
        }
        return property + " " + operator + " " + valueSummary(criterion.value().get());
    }

    /**
     * Renders a {@link Criterion}'s value for a rollup summary, an exhaustive {@code switch} over
     * the sealed {@link Value} hierarchy with no {@code default} branch.
     */
    private static String valueSummary(Value value) {
        return switch (value) {
            case TextValue text -> "'" + text.value() + "'";
            case IntegerValue integer -> Long.toString(integer.value());
            case DecimalValue decimal -> decimal.value().toString();
            case BoolValue bool -> Boolean.toString(bool.value());
            case DateValue date -> date.value().toString();
            case DateTimeValue dateTime -> dateTime.value().toString();
            case ReferenceValue reference -> reference.target().toString();
            case ListValue list ->
                list.values().stream()
                        .map(TypeResponseMapper::valueSummary)
                        .collect(Collectors.joining(", ", "[", "]"));
        };
    }

    /**
     * Duplicates {@code Schema}'s own short-name rule (local name after an IRI's last {@code #}, or
     * after its last {@code /} if there is no {@code #}) rather than calling back into a schema,
     * because {@link #toDetail(TypeDescription, Schema)} renders a single, already resolved {@link
     * TypeDefinition} — reading a whole schema just to look up one supertype's short name would
     * mean an extra read for no benefit: the rule is a pure function of the IRI string, not of what
     * else happens to be in the schema.
     *
     * @param iri the IRI to derive a short name from; must not be {@code null}
     * @return the local name after the IRI's last {@code #}, or after its last {@code /} if there
     *     is no {@code #}, or the whole IRI if neither is present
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
