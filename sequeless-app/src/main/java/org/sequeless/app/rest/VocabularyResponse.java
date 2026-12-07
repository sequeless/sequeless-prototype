package org.sequeless.app.rest;

import java.util.List;
import org.sequeless.app.vocabulary.VocabularyCatalogue;
import org.sequeless.app.vocabulary.VocabularyCatalogue.ChoiceEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.CriterionOperatorEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.DatatypeEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.KindEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.ParameterEntry;
import org.sequeless.app.vocabulary.VocabularyCatalogue.PropertyFlagEntry;

/**
 * JSON body of {@code GET /api/vocabulary}: every term an Ontology author may use, each with a
 * label and a description. Built from a {@link VocabularyCatalogue} by {@link #from}.
 *
 * <p>A parameter's {@code choices} is {@code null} for a free value and a list of {@code
 * {value, label}} for a closed set. A {@code null} is written as JSON {@code null}, not omitted, so
 * a client can tell "free" from "unknown".
 *
 * @param datatypes the datatypes a property may hold
 * @param propertyFlags the ontology flags a property may carry
 * @param triggerKinds the kinds of trigger a transition may have
 * @param actionKinds the kinds of side effect a transition may run
 * @param derivations the kinds of derivation a derived property may have
 * @param criterionOperators the operators a rollup filter criterion may use
 */
public record VocabularyResponse(
        List<Datatype> datatypes,
        List<PropertyFlag> propertyFlags,
        List<Kind> triggerKinds,
        List<Kind> actionKinds,
        List<Kind> derivations,
        List<CriterionOperator> criterionOperators) {

    /**
     * @param catalogue the catalogue to render
     * @return the response body for {@code catalogue}, in the catalogue's order
     */
    public static VocabularyResponse from(VocabularyCatalogue catalogue) {
        return new VocabularyResponse(
                catalogue.datatypes().stream().map(Datatype::from).toList(),
                catalogue.propertyFlags().stream().map(PropertyFlag::from).toList(),
                catalogue.triggerKinds().stream().map(Kind::from).toList(),
                catalogue.actionKinds().stream().map(Kind::from).toList(),
                catalogue.derivations().stream().map(Kind::from).toList(),
                catalogue.criterionOperators().stream()
                        .map(CriterionOperator::from)
                        .toList());
    }

    /**
     * One datatype.
     *
     * @param name the datatype name that property responses use, for example {@code DATE_TIME}
     * @param label the label
     * @param description the description
     * @param xsd the XML Schema datatype IRI
     * @param operators the REST operator names a filter accepts on it
     */
    public record Datatype(String name, String label, String description, String xsd, List<String> operators) {

        static Datatype from(DatatypeEntry entry) {
            return new Datatype(entry.name(), entry.label(), entry.description(), entry.xsd(), entry.operators());
        }
    }

    /**
     * One ontology property flag.
     *
     * @param name the short name in the Ontology, for example {@code facet}
     * @param label the label
     * @param description the description
     * @param iri the term IRI
     * @param valueType {@code boolean}, {@code integer} or {@code text}
     * @param appliesTo {@code attribute}, {@code relationship} or both
     */
    public record PropertyFlag(
            String name, String label, String description, String iri, String valueType, List<String> appliesTo) {

        static PropertyFlag from(PropertyFlagEntry entry) {
            return new PropertyFlag(
                    entry.name(),
                    entry.label(),
                    entry.description(),
                    entry.iri(),
                    entry.valueType(),
                    entry.appliesTo());
        }
    }

    /**
     * One trigger kind, side effect kind or derivation kind.
     *
     * @param kind the wire string, for example {@code TIMER} or {@code rollup}
     * @param label the label
     * @param description the description
     * @param parameters the parameters the kind takes, in order
     */
    public record Kind(String kind, String label, String description, List<Parameter> parameters) {

        static Kind from(KindEntry entry) {
            return new Kind(
                    entry.kind(),
                    entry.label(),
                    entry.description(),
                    entry.parameters().stream().map(Parameter::from).toList());
        }
    }

    /**
     * One parameter of a kind.
     *
     * @param name the parameter name
     * @param iri the term IRI
     * @param label the label
     * @param description the description
     * @param valueType the value type, for example {@code text} or {@code choice}
     * @param required whether the parameter must be given
     * @param choices the closed set of values, or {@code null} for a free value
     */
    public record Parameter(
            String name,
            String iri,
            String label,
            String description,
            String valueType,
            boolean required,
            List<Choice> choices) {

        static Parameter from(ParameterEntry entry) {
            List<Choice> choices = entry.choices() == null
                    ? null
                    : entry.choices().stream().map(Choice::from).toList();
            return new Parameter(
                    entry.name(),
                    entry.iri(),
                    entry.label(),
                    entry.description(),
                    entry.valueType(),
                    entry.required(),
                    choices);
        }
    }

    /**
     * One value of a closed parameter.
     *
     * @param value the value the wire format carries
     * @param label the label shown for the value
     */
    public record Choice(String value, String label) {

        static Choice from(ChoiceEntry entry) {
            return new Choice(entry.value(), entry.label());
        }
    }

    /**
     * One criterion operator.
     *
     * @param name the REST operator name, for example {@code startswith}
     * @param label the label
     * @param iri the ontology term IRI
     */
    public record CriterionOperator(String name, String label, String iri) {

        static CriterionOperator from(CriterionOperatorEntry entry) {
            return new CriterionOperator(entry.name(), entry.label(), entry.iri());
        }
    }
}
