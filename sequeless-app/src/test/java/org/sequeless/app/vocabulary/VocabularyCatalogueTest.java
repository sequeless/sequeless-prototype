package org.sequeless.app.vocabulary;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Method;
import java.lang.reflect.RecordComponent;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.app.vocabulary.VocabularyCatalogue.ChoiceEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.CriterionOperatorEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.DatatypeEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.KindEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.ParameterEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.PropertyFlagEntry;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.behaviour.api.PluginRule;
import org.sequeless.ontology.behaviour.api.RollupRule;
import org.sequeless.ontology.behaviour.api.TriggerKind;
import org.sequeless.ontology.schema.api.AggregateFunction;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.store.spi.Operator;

/**
 * Plain JUnit specification of {@link VocabularyCatalogue}: every datatype, trigger kind, side
 * effect kind, derivation kind, property flag and criterion operator the code defines has a
 * catalogue entry, and the entries agree with the types they describe. No Spring context is
 * started, so this class runs without Docker.
 *
 * <p>The sealed hierarchies ({@link Action}, {@link DerivationRule}) and the enums are enumerated
 * by reflection, so a new constant or subtype makes one of these tests fail until an entry is
 * added.
 */
class VocabularyCatalogueTest {

    /** A placeholder IRI for the probe attribute the operator test builds. */
    private static final String PROBE_IRI = "urn:sequeless:vocabulary-probe";

    /** The {@link DisplayHints} components, mapped to the names of their catalogue flags. */
    private static final Map<String, String> DISPLAY_HINT_FLAGS =
            Map.of("hidden", "hidden", "group", "displayGroup", "order", "displayOrder");

    private final VocabularyCatalogue catalogue = new VocabularyCatalogue();

    @Test
    void everyDatatypeHasAnEntry() {
        assertThat(datatypeNames()).containsAll(namesOf(Datatype.values()));
    }

    @Test
    void everyTriggerKindHasAnEntry() {
        assertThat(kindNames(catalogue.triggerKinds())).containsAll(namesOf(TriggerKind.values()));
    }

    @Test
    void everySideEffectKindHasAnEntry() {
        List<String> kinds = new ArrayList<>();
        for (Class<?> actionType : Action.class.getPermittedSubclasses()) {
            kinds.add(VocabularyCatalogue.kindOf(actionType.asSubclass(Action.class)));
        }

        assertThat(kinds).isNotEmpty();
        assertThat(kindNames(catalogue.actionKinds())).containsAll(kinds);
    }

    @Test
    void everyDerivationKindHasAnEntry() {
        List<String> kinds = new ArrayList<>();
        for (Class<?> ruleType : DerivationRule.class.getPermittedSubclasses()) {
            kinds.add(VocabularyCatalogue.derivationKindOf(ruleType.asSubclass(DerivationRule.class)));
        }

        assertThat(kinds).containsExactlyInAnyOrder("rollup", "plugin");
        assertThat(kindNames(catalogue.derivations())).containsAll(kinds);
        assertThat(VocabularyCatalogue.derivationKindOf(RollupRule.class)).isEqualTo("rollup");
        assertThat(VocabularyCatalogue.derivationKindOf(PluginRule.class)).isEqualTo("plugin");
    }

    @Test
    void everyPropertyFlagHasAnEntry() {
        List<String> required = new ArrayList<>();
        for (Method method : PropertyDefinition.class.getMethods()) {
            if (method.getParameterCount() == 0 && method.getReturnType() == boolean.class) {
                required.add(method.getName());
            }
        }
        for (RecordComponent component : DisplayHints.class.getRecordComponents()) {
            assertThat(DISPLAY_HINT_FLAGS).containsKey(component.getName());
            required.add(DISPLAY_HINT_FLAGS.get(component.getName()));
        }

        assertThat(required).isNotEmpty();
        assertThat(catalogue.propertyFlags().stream()
                        .map(PropertyFlagEntry::name)
                        .toList())
                .containsAll(required);
    }

    @Test
    void everyCriterionOperatorHasAnEntry() {
        List<String> names = catalogue.criterionOperators().stream()
                .map(CriterionOperatorEntry::name)
                .toList();

        assertThat(names)
                .containsAll(Arrays.stream(Operator.values())
                        .map(PropertyOperators::token)
                        .toList());
    }

    @Test
    void everyAggregateFunctionIsAChoiceOfRollupFunction() {
        KindEntry rollup = catalogue.derivations().stream()
                .filter(kind -> kind.kind().equals("rollup"))
                .findFirst()
                .orElseThrow();
        ParameterEntry function = parameter(rollup, "function");
        assertThat(function.choices()).isNotNull();

        List<String> choices =
                function.choices().stream().map(ChoiceEntry::value).toList();
        assertThat(choices)
                .containsAll(Arrays.stream(AggregateFunction.values())
                        .map(aggregate -> aggregate.name().toLowerCase(Locale.ROOT))
                        .toList());
    }

    @Test
    void everyChoiceHasValueAndLabel() {
        for (ParameterEntry parameter : allParameters()) {
            if (parameter.choices() == null) {
                continue;
            }
            for (ChoiceEntry choice : parameter.choices()) {
                assertThat(choice.value()).as(parameter.name()).isNotBlank();
                assertThat(choice.label()).as(parameter.name()).isNotBlank();
            }
        }
    }

    @Test
    void freeParametersHaveNullChoices() {
        for (ParameterEntry parameter : allParameters()) {
            if (parameter.valueType().equals("choice")) {
                assertThat(parameter.choices()).as(parameter.name()).isNotNull();
            } else {
                assertThat(parameter.choices()).as(parameter.name()).isNull();
            }
        }
    }

    @Test
    void datatypeOperatorsMatchPropertyOperators() {
        for (DatatypeEntry entry : catalogue.datatypes()) {
            Datatype datatype = Datatype.valueOf(entry.name());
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
            List<String> expected = PropertyOperators.operators(probe, Optional.empty()).stream()
                    .map(PropertyOperators::token)
                    .toList();

            assertThat(expected).as(entry.name()).isNotEmpty();
            assertThat(entry.operators()).as(entry.name()).isEqualTo(expected);
        }
    }

    @Test
    void noEntryHasABlankLabelOrDescription() {
        for (DatatypeEntry entry : catalogue.datatypes()) {
            assertNotBlank(entry.name(), entry.label(), entry.description());
        }
        for (PropertyFlagEntry entry : catalogue.propertyFlags()) {
            assertNotBlank(entry.name(), entry.label(), entry.description());
        }
        for (KindEntry kind : allKinds()) {
            assertNotBlank(kind.kind(), kind.label(), kind.description());
        }
        for (ParameterEntry parameter : allParameters()) {
            assertNotBlank(parameter.name(), parameter.label(), parameter.description());
        }
        for (CriterionOperatorEntry entry : catalogue.criterionOperators()) {
            assertNotBlank(entry.name(), entry.label());
        }
    }

    @Test
    void datatypeXsdMatchesTheEnum() {
        for (DatatypeEntry entry : catalogue.datatypes()) {
            assertThat(entry.xsd())
                    .as(entry.name())
                    .isEqualTo(Datatype.valueOf(entry.name()).xsdIri());
        }
    }

    private List<String> datatypeNames() {
        return catalogue.datatypes().stream().map(DatatypeEntry::name).toList();
    }

    private static List<String> kindNames(List<KindEntry> kinds) {
        return kinds.stream().map(KindEntry::kind).toList();
    }

    private List<KindEntry> allKinds() {
        return List.of(catalogue.triggerKinds(), catalogue.actionKinds(), catalogue.derivations()).stream()
                .flatMap(List::stream)
                .toList();
    }

    private List<ParameterEntry> allParameters() {
        return allKinds().stream().flatMap(kind -> kind.parameters().stream()).toList();
    }

    private static ParameterEntry parameter(KindEntry kind, String name) {
        Set<String> names = kind.parameters().stream().map(ParameterEntry::name).collect(Collectors.toSet());
        assertThat(names).contains(name);
        return kind.parameters().stream()
                .filter(parameter -> parameter.name().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static <E extends Enum<E>> List<String> namesOf(E[] constants) {
        return Arrays.stream(constants).map(Enum::name).toList();
    }

    private static void assertNotBlank(String... values) {
        for (String value : values) {
            assertThat(value).isNotBlank();
        }
    }
}
