package org.sequeless.app.query.filter;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.app.query.StateNames;
import org.sequeless.filter.api.FieldDefinition;
import org.sequeless.filter.api.FieldRegistry;
import org.sequeless.filter.api.FieldRegistrySpec;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.TypeRef;
import org.sequeless.store.core.validation.TypeHierarchy;
import org.sequeless.store.spi.Operator;

/**
 * The fields a filter-language expression of one type may name: its own filterable properties (a direct field) and,
 * for each single-valued relationship among them, the filterable properties of the relationship's target (a one-hop
 * path such as {@code assignedTo.name}). A multi-valued relationship's targets are not fields.
 *
 * <p>The registry is built once per request from the schema and behaviour, and it answers both the parser ({@link
 * #fields()}) and the {@code any} expansion ({@link #anyFields()}, direct non-relationship fields only).
 */
public final class QueryFieldRegistry {

    /**
     * The shape the state field takes in the registry: a string, typed like a string attribute so the shared shape code
     * reads it. Its values are state names, which {@link State} converts itself.
     */
    private static final AttributeDefinition STATE_PROPERTY = new AttributeDefinition(
            StateNames.STATE_KEY,
            StateNames.FIELD_NAME,
            Cardinality.atMost(1),
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING);

    /** The operators a state field permits, in the order the filter language lists them. */
    private static final List<String> STATE_OPERATORS = List.of(
            FilterOperators.filterName(Operator.EQ),
            FilterOperators.filterName(Operator.NE),
            FilterOperators.filterName(Operator.IN),
            FilterOperators.filterName(Operator.NOT_NULL),
            FilterOperators.filterName(Operator.IS_NULL));

    private final Map<String, Entry> byPath;
    private final Map<String, List<String>> permittedByPath;
    private final FieldRegistry fields;
    private final FieldRegistry anyFields;

    private QueryFieldRegistry(Map<String, Entry> byPath, Map<String, List<String>> permittedByPath) {
        this.byPath = byPath;
        this.permittedByPath = permittedByPath;
        this.fields = FieldRegistry.of(FieldRegistrySpec.builder()
                .fields(byPath.entrySet().stream()
                        .map(entry ->
                                fieldDefinition(entry.getKey(), entry.getValue().property(), permittedByPath))
                        .toList())
                .build());
        this.anyFields = FieldRegistry.of(FieldRegistrySpec.builder()
                .fields(byPath.entrySet().stream()
                        .filter(entry -> entry.getValue() instanceof Direct direct
                                && direct.property() instanceof AttributeDefinition)
                        .map(entry ->
                                fieldDefinition(entry.getKey(), entry.getValue().property(), permittedByPath))
                        .toList())
                .build());
    }

    /**
     * @return a registry with no fields: a browse that carries no filter-language expression and no dotted name needs
     *     none, so it does not build one from the schema
     */
    public static QueryFieldRegistry empty() {
        return new QueryFieldRegistry(new LinkedHashMap<>(), new HashMap<>());
    }

    /**
     * @param schema the schema; must not be {@code null}
     * @param behaviour the behaviour, which says which derived properties are materialised; must not be {@code null}
     * @param typeIri the IRI of the browsed type, which may be abstract; must not be {@code null}
     * @return the registry of the type and its subtypes, with one-hop paths over their single-valued relationships
     */
    public static QueryFieldRegistry of(Schema schema, Behaviour behaviour, String typeIri) {
        Map<String, Entry> byPath = new LinkedHashMap<>();
        Map<String, List<String>> permitted = new HashMap<>();
        for (PropertyDefinition property : filterableProperties(schema, behaviour, typeIri)) {
            String name = shortName(property.iri());
            if (byPath.containsKey(name)) {
                continue;
            }
            byPath.put(name, new Direct(name, property));
            permitted.put(name, permittedOperators(property, behaviour));
        }
        // A real property named state wins over the state field.
        Optional<StateMachineDefinition> machine = StateNames.machineOf(behaviour, typeIri);
        if (machine.isPresent() && !declaresStateName(schema, typeIri)) {
            byPath.put(StateNames.FIELD_NAME, new State(machine.get()));
            permitted.put(StateNames.FIELD_NAME, STATE_OPERATORS);
        }
        List<Direct> relationships = byPath.values().stream()
                .filter(Direct.class::isInstance)
                .map(Direct.class::cast)
                .filter(direct -> direct.property() instanceof RelationshipDefinition)
                .toList();
        for (Direct relationship : relationships) {
            RelationshipDefinition definition = (RelationshipDefinition) relationship.property();
            for (PropertyDefinition target : filterableProperties(schema, behaviour, definition.targetTypeIri())) {
                String path = relationship.name() + "." + shortName(target.iri());
                if (byPath.containsKey(path)) {
                    continue;
                }
                byPath.put(path, new Via(path, definition, target));
                permitted.put(path, permittedOperators(target, behaviour));
            }
        }
        return new QueryFieldRegistry(byPath, permitted);
    }

    /**
     * @param path a field's path: a short name, or {@code relationship.property}
     * @return the entry for it, or empty when the type has no such filterable field
     */
    public Optional<Entry> find(String path) {
        return Optional.ofNullable(byPath.get(path));
    }

    /**
     * @return every entry, in registration order; direct fields first, then one-hop paths
     */
    public List<Entry> entries() {
        return List.copyOf(byPath.values());
    }

    /**
     * @param path a field's path
     * @return the filter operator names the field permits, in the order the property lists them; empty for an unknown
     *     path
     */
    public List<String> permittedOperators(String path) {
        return permittedByPath.getOrDefault(path, List.of());
    }

    /**
     * @return the fields the parser resolves paths against: every entry
     */
    public FieldRegistry fields() {
        return fields;
    }

    /**
     * @return the fields an {@code any} expression expands over: direct attribute fields only
     */
    public FieldRegistry anyFields() {
        return anyFields;
    }

    /**
     * One field of the registry.
     */
    public sealed interface Entry permits Direct, Via, State {

        /**
         * @return the field's path, as a filter names it
         */
        String path();

        /**
         * @return the property the field reads: the property itself for a direct field, the target's property for a
         *     one-hop path
         */
        PropertyDefinition property();

        /**
         * @return the values a value position suggests without asking the value source; empty by default
         */
        default List<String> fixedValues() {
            return List.of();
        }
    }

    /**
     * A property of the browsed type.
     *
     * @param name the property's short name, which is its path
     * @param property the property
     */
    public record Direct(String name, PropertyDefinition property) implements Entry {

        @Override
        public String path() {
            return name;
        }
    }

    /**
     * A property of the target of a single-valued relationship of the browsed type.
     *
     * @param path {@code relationship.property}
     * @param relationship the relationship the path leaves the browsed type by
     * @param target the target type's property
     */
    public record Via(String path, RelationshipDefinition relationship, PropertyDefinition target) implements Entry {

        @Override
        public PropertyDefinition property() {
            return target;
        }
    }

    /**
     * The state field of a type that has a state machine. Its values are state names: a filter converts each name to a
     * state IRI, and completion offers the names. It is not offered through a one-hop path.
     *
     * @param machine the state machine of the browsed type; must not be {@code null}
     */
    public record State(StateMachineDefinition machine) implements Entry {

        @Override
        public String path() {
            return StateNames.FIELD_NAME;
        }

        @Override
        public PropertyDefinition property() {
            return STATE_PROPERTY;
        }

        @Override
        public List<String> fixedValues() {
            return StateNames.names(machine);
        }
    }

    /**
     * @return whether the type or a subtype declares a property named {@code state}, filterable or not; such a property
     *     takes the name, so the state field is not offered
     */
    private static boolean declaresStateName(Schema schema, String typeIri) {
        for (TypeRef typeRef : TypeHierarchy.typeAndSubtypes(schema, typeIri)) {
            TypeDefinition type = schema.type(typeRef.iri()).orElseThrow();
            for (PropertyDefinition property : type.properties()) {
                if (StateNames.isStateField(shortName(property.iri()))) {
                    return true;
                }
            }
        }
        return false;
    }

    private static List<PropertyDefinition> filterableProperties(Schema schema, Behaviour behaviour, String typeIri) {
        List<PropertyDefinition> properties = new ArrayList<>();
        for (TypeRef typeRef : TypeHierarchy.typeAndSubtypes(schema, typeIri)) {
            TypeDefinition type = schema.type(typeRef.iri()).orElseThrow();
            for (PropertyDefinition property : type.properties()) {
                if (PropertyOperators.filterable(property, behaviour.derivation(property.iri()))) {
                    properties.add(property);
                }
            }
        }
        return properties;
    }

    private static List<String> permittedOperators(PropertyDefinition property, Behaviour behaviour) {
        return PropertyOperators.operators(property, behaviour.derivation(property.iri())).stream()
                .map(FilterOperators::filterName)
                .toList();
    }

    private static FieldDefinition fieldDefinition(
            String path, PropertyDefinition property, Map<String, List<String>> permittedByPath) {
        Shape shape = shapeOf(property);
        return FieldDefinition.builder()
                .path(path)
                .jsonSchemaType(shape.type())
                .jsonSchemaFormat(shape.format())
                .permittedOperators(permittedByPath.get(path))
                .build();
    }

    /**
     * The JSON Schema type and format a field's values take, per datatype; a relationship's value is an object id.
     */
    record Shape(String type, String format) {}

    /**
     * @param property a property of the browsed type or of a target
     * @return the JSON Schema shape of its values
     */
    static Shape shapeOf(PropertyDefinition property) {
        return switch (property) {
            case RelationshipDefinition relationship -> new Shape("string", "uuid");
            case AttributeDefinition attribute ->
                switch (attribute.datatype()) {
                    case STRING, ANY_URI -> new Shape("string", null);
                    case TIME -> new Shape("string", "time");
                    case DURATION -> new Shape("string", "duration");
                    case INTEGER, LONG -> new Shape("integer", null);
                    case DECIMAL, DOUBLE -> new Shape("number", null);
                    case BOOLEAN -> new Shape("boolean", null);
                    case DATE -> new Shape("string", "date");
                    case DATE_TIME -> new Shape("string", "date-time");
                };
        };
    }

    /**
     * Duplicates {@code Schema}'s own short-name rule for the same reason the query mappers do: it maps one IRI.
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
