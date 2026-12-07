package org.sequeless.app.query;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.BoolValue;
import org.sequeless.kernel.values.DateTimeValue;
import org.sequeless.kernel.values.DateValue;
import org.sequeless.kernel.values.DecimalValue;
import org.sequeless.kernel.values.IntegerValue;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.TextValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.query.api.ObjectView;
import org.sequeless.query.api.PropertyRef;
import org.sequeless.query.api.QueryService;
import org.sequeless.query.api.ReadRequest;

/**
 * Reads relationship targets through the released {@link QueryService} and returns each target's short type name and
 * display label. The label is the value of the target type's first {@code sq:displayLabel} attribute, as text.
 *
 * <p>One released read is made per distinct target id. A target that cannot be read (deleted, or in another tenant)
 * resolves to an empty type and an empty label; the caller decides what to show for it.
 */
public final class ReferenceLabelResolver {

    private final QueryService queryService;

    /**
     * @param queryService the released query service, used for the reads; must not be {@code null}
     */
    public ReferenceLabelResolver(QueryService queryService) {
        this.queryService = Objects.requireNonNull(queryService, "queryService must not be null");
    }

    /**
     * @param scope the scope of the reads; must not be {@code null}
     * @param schema the prototype schema, for each target type's display label; must not be {@code null}
     * @param targets the target ids; duplicates are read once; must not be {@code null}
     * @return one entry per distinct target id, in first-seen order
     */
    public Map<ObjectId, Resolved> resolve(Scope scope, Schema schema, Collection<ObjectId> targets) {
        Objects.requireNonNull(targets, "targets must not be null");
        Map<ObjectId, Resolved> result = new LinkedHashMap<>();
        for (ObjectId target : new LinkedHashSet<>(targets)) {
            result.put(target, resolveOne(scope, schema, target));
        }
        return Collections.unmodifiableMap(result);
    }

    private Resolved resolveOne(Scope scope, Schema schema, ObjectId target) {
        Optional<ObjectView> read = queryService.read(scope, new ReadRequest(target));
        if (read.isEmpty()) {
            return new Resolved(target, Optional.empty(), Optional.empty());
        }
        ObjectView view = read.get();
        String typeIri = view.type().iri();
        Optional<String> label = displayLabelIri(schema, typeIri)
                .flatMap(labelIri -> Optional.ofNullable(view.properties().get(new PropertyRef(labelIri))))
                .flatMap(ReferenceLabelResolver::text);
        return new Resolved(target, Optional.of(shortName(typeIri)), label);
    }

    /**
     * @param id the target id
     * @param typeName the target's short type name, or empty when the target cannot be read
     * @param label the target's display label, or empty when its type declares none, its value is absent, or it
     *     cannot be read
     */
    public record Resolved(ObjectId id, Optional<String> typeName, Optional<String> label) {}

    /**
     * @param schema the prototype schema; must not be {@code null}
     * @param typeIri the type's IRI; must not be {@code null}
     * @return the IRI of the type's first attribute marked {@code sq:displayLabel}, or empty if it declares none
     */
    public static Optional<String> displayLabelIri(Schema schema, String typeIri) {
        return schema.type(typeIri)
                .flatMap(type -> type.properties().stream()
                        .filter(PropertyDefinition::displayLabel)
                        .filter(AttributeDefinition.class::isInstance)
                        .map(PropertyDefinition::iri)
                        .findFirst());
    }

    /**
     * @param value the value to read as text; must not be {@code null}
     * @return the value's text, or empty for a reference or a list, which have no label text
     */
    public static Optional<String> text(Value value) {
        return switch (value) {
            case TextValue text -> Optional.of(text.value());
            case IntegerValue integer -> Optional.of(Long.toString(integer.value()));
            case DecimalValue decimal -> Optional.of(decimal.value().toPlainString());
            case BoolValue bool -> Optional.of(Boolean.toString(bool.value()));
            case DateValue date -> Optional.of(date.value().toString());
            case DateTimeValue dateTime -> Optional.of(dateTime.value().toString());
            case ReferenceValue reference -> Optional.empty();
            case ListValue list -> Optional.empty();
        };
    }

    /** Duplicates {@code Schema}'s own short-name rule, as the object mappers do. */
    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
