package org.sequeless.app.query;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.query.field.api.StateField;
import org.sequeless.spi.query.FacetBucket;

/**
 * The rules that let a client name a lifecycle state by its short name, its label or its IRI, and that turn the stored
 * state IRI into the short name a client reads. The {@code state} field is the one the released query library offers
 * for every root class ({@link StateField#KEY}); this class maps its values to and from the names the API uses.
 *
 * <p>A state's short name is the local name of its IRI, the same rule {@code ObjectPropertyMapper} uses for a row's
 * {@code state} member, so a row and a filter always agree.
 */
public final class StateNames {

    /** The name a client uses for the state field in filters, sorts, facets and filter text. */
    public static final String FIELD_NAME = "state";

    /** The key the released query library uses for the state field, which is its IRI. */
    public static final String STATE_KEY = StateField.KEY;

    private StateNames() {}

    /**
     * @param name a field name, as a client wrote it
     * @return whether the name is the state field's
     */
    public static boolean isStateField(String name) {
        return FIELD_NAME.equals(name);
    }

    /**
     * @param behaviour the behaviour the state machines are read from; must not be {@code null}
     * @param typeIri the IRI of the browsed type; must not be {@code null}
     * @return the state machine of that type itself, or empty when the type has none
     */
    public static Optional<StateMachineDefinition> machineOf(Behaviour behaviour, String typeIri) {
        return behaviour.stateMachine(typeIri);
    }

    /**
     * Resolves a state token to a state IRI. The first rule that matches wins: the short name exactly, then the label
     * ignoring case, then the full IRI.
     *
     * @param machine the state machine the token names states of; must not be {@code null}
     * @param token the text a client wrote; must not be {@code null}
     * @return the IRI of the state the token names, or empty when no state matches
     */
    public static Optional<String> iriOf(StateMachineDefinition machine, String token) {
        for (State state : machine.states()) {
            if (nameOf(state.iri()).equals(token)) {
                return Optional.of(state.iri());
            }
        }
        for (State state : machine.states()) {
            if (state.label() != null && state.label().equalsIgnoreCase(token)) {
                return Optional.of(state.iri());
            }
        }
        for (State state : machine.states()) {
            if (state.iri().equals(token)) {
                return Optional.of(state.iri());
            }
        }
        return Optional.empty();
    }

    /**
     * @param stateIri a state IRI
     * @return its short name: the local name after the last {@code #}, else after the last {@code /}, else the whole IRI
     */
    public static String nameOf(String stateIri) {
        int hash = stateIri.lastIndexOf('#');
        if (hash >= 0) {
            return stateIri.substring(hash + 1);
        }
        int slash = stateIri.lastIndexOf('/');
        return slash >= 0 ? stateIri.substring(slash + 1) : stateIri;
    }

    /**
     * @param machine the state machine; must not be {@code null}
     * @return the short names of its states, in display order
     */
    public static List<String> names(StateMachineDefinition machine) {
        return machine.states().stream()
                .sorted(Comparator.comparingInt(State::displayOrder))
                .map(state -> nameOf(state.iri()))
                .toList();
    }

    /**
     * Renames the buckets of a state facet: each value becomes the state's short name and each bucket carries the
     * state's label. A bucket whose IRI is not a state of the machine keeps its short name and has no label. Counts and
     * order are kept.
     *
     * @param machine the state machine; must not be {@code null}
     * @param iriBuckets the buckets as the query library returned them, keyed by state IRI; must not be {@code null}
     * @return the renamed buckets
     */
    public static List<FacetBucket> toBuckets(StateMachineDefinition machine, List<FacetBucket> iriBuckets) {
        List<FacetBucket> renamed = new ArrayList<>(iriBuckets.size());
        for (FacetBucket bucket : iriBuckets) {
            Optional<State> state = machine.states().stream()
                    .filter(candidate -> candidate.iri().equals(bucket.value()))
                    .findFirst();
            String name = nameOf(bucket.value());
            renamed.add(new FacetBucket(
                    name, bucket.count(), null, state.map(State::label).orElse(null)));
        }
        return renamed;
    }
}
