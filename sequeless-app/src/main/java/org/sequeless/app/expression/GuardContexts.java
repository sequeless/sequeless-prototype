package org.sequeless.app.expression;

import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.sequeless.expression.api.ExpressionContext;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.spi.object.PropertyRef;

/**
 * Builds the context a dry run evaluates a guard in. The rules match the released state machine interpreter, so a
 * guard answers the same way here as on the write path:
 *
 * <ul>
 *   <li>{@code self.<short name>} is each property's value, keyed by the local name of its IRI.
 *   <li>{@code self.state} is the state IRI, or no state when the object has none.
 *   <li>The principal id is the id of the principal the request runs as.
 * </ul>
 *
 * <p>The released interpreter sits in the core package of the store library. This package must not import it, so the
 * rules are repeated here. {@code TransitionDryRunParityTest} pins them against the released code.
 */
public final class GuardContexts {

    private GuardContexts() {}

    /**
     * @param type the type the properties belong to; every property must be declared by it
     * @param stateIri the IRI of the object's state, or empty when the object has none
     * @param properties the property values; a property absent here is absent from the guard
     * @param principalId the id of the principal the guard runs for; must not be {@code null}
     * @return the context a guard is evaluated in
     * @throws IllegalArgumentException if a property is not declared by {@code type}
     * @throws NullPointerException if {@code type}, {@code stateIri}, {@code properties} or {@code principalId} is
     *     {@code null}
     */
    public static ExpressionContext of(
            TypeDefinition type, Optional<String> stateIri, Map<PropertyRef, Value> properties, String principalId) {
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(stateIri, "stateIri must not be null");
        Objects.requireNonNull(properties, "properties must not be null");
        Objects.requireNonNull(principalId, "principalId must not be null");
        Set<String> declared =
                type.properties().stream().map(property -> property.iri()).collect(Collectors.toSet());
        Map<String, Value> selfProperties = new HashMap<>();
        for (Map.Entry<PropertyRef, Value> entry : properties.entrySet()) {
            String iri = entry.getKey().iri();
            if (!declared.contains(iri)) {
                throw new IllegalArgumentException("Property " + iri + " is not declared by " + type.iri());
            }
            selfProperties.put(shortName(iri), entry.getValue());
        }
        return new ExpressionContext(selfProperties, stateIri, principalId);
    }

    /**
     * The local name after an IRI's last {@code #}, else after its last {@code /}, else the whole IRI. This is the rule
     * the released interpreter uses for its context keys.
     *
     * @param iri the IRI to shorten; must not be {@code null}
     * @return the local name
     */
    static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
