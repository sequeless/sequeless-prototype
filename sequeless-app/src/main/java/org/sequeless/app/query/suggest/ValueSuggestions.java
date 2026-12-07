package org.sequeless.app.query.suggest;

import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.PropertyOperators;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.values.BoolValue;
import org.sequeless.kernel.values.DateTimeValue;
import org.sequeless.kernel.values.DateValue;
import org.sequeless.kernel.values.DecimalValue;
import org.sequeless.kernel.values.IntegerValue;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.TextValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.behaviour.api.DerivationRule;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.PropertyDefinition;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.spi.object.Page;
import org.sequeless.spi.object.PropertyRef;
import org.sequeless.spi.query.FacetBucket;
import org.sequeless.spi.query.ObjectView;
import org.sequeless.spi.query.QueryResult;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.core.api.InvalidQueryException;
import org.sequeless.store.core.api.TypeDescription;
import org.sequeless.store.spi.Operator;
import org.sequeless.store.spi.Violation;

/**
 * Suggests the values of one property for a filter value position and for value suggestions. It also bounds a range
 * control with the smallest and largest value of an ordered property.
 *
 * <p>A facet property answers from its facet buckets, with exact counts. Any other queryable property answers from a
 * scan of up to 200 objects, without counts, and the answer is flagged approximate.
 *
 * <p>Every read goes through {@link ObjectQueryService#browse}, so type resolution, authorization and Browse validation
 * stay in one place.
 */
public final class ValueSuggestions {

    /** The largest number of suggestions one request returns. */
    private static final int MAX_LIMIT = 50;

    /** The number of objects one scan reads. */
    private static final int SCAN_SIZE = 200;

    /** The datatypes a range control may bound. */
    private static final Set<Datatype> RANGE_DATATYPES = EnumSet.of(
            Datatype.INTEGER, Datatype.LONG, Datatype.DECIMAL, Datatype.DOUBLE, Datatype.DATE, Datatype.DATE_TIME);

    private final ObjectQueryService objects;
    private final MetaModelService metaModel;

    /**
     * @param objects the query use case every read runs through; must not be {@code null}
     * @param metaModel the use case that describes the type whose property is suggested; must not be {@code null}
     * @throws NullPointerException if any argument is {@code null}
     */
    public ValueSuggestions(ObjectQueryService objects, MetaModelService metaModel) {
        this.objects = Objects.requireNonNull(objects, "objects must not be null");
        this.metaModel = Objects.requireNonNull(metaModel, "metaModel must not be null");
    }

    /**
     * Suggests values of {@code property} whose text starts with {@code prefix}, ignoring case.
     *
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param type the type's short name or full IRI; must not be {@code null}
     * @param property the property's short name or full IRI; must not be {@code null}
     * @param prefix the text typed so far; {@code null} or blank means no prefix
     * @param limit the most suggestions to return; values below 1 act as 1, and values above 50 act as 50
     * @return the suggestions, with exact counts only for a facet property
     * @throws InvalidQueryException if the property is unknown, a relationship, multi-valued or not materialised
     * @throws org.sequeless.store.core.api.TypeNotFoundException if no type matches {@code type}
     */
    public SuggestionResult suggest(Scope scope, String type, String property, String prefix, int limit) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(property, "property must not be null");
        Resolved resolved = resolve(metaModel.describeType(scope, type), property);
        int cap = Math.clamp(limit, 1, MAX_LIMIT);
        String needle = prefix == null || prefix.isBlank() ? "" : prefix;
        if (resolved.property().facet()) {
            return facetSuggestions(scope, type, resolved, needle, cap);
        }
        return scanSuggestions(scope, type, resolved, needle, cap);
    }

    /**
     * Bounds a range control: the smallest and largest value of {@code property} among objects that have one.
     *
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param type the type's short name or full IRI; must not be {@code null}
     * @param property the property's short name or full IRI; must not be {@code null}
     * @return the smallest and largest text forms, or {@code null} for each when no object has a value
     * @throws InvalidQueryException if the property is unknown, or is not a filterable and sortable integer, decimal,
     *     date or date-time attribute
     * @throws org.sequeless.store.core.api.TypeNotFoundException if no type matches {@code type}
     */
    public RangeResult range(Scope scope, String type, String property) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(type, "type must not be null");
        Objects.requireNonNull(property, "property must not be null");
        Resolved resolved = resolve(metaModel.describeType(scope, type), property);
        if (!rangeable(resolved)) {
            throw refusal(
                    resolved.property().iri(),
                    "Property '" + shortName(resolved.property().iri())
                            + "' is not a range property; it needs a filterable and sortable integer, decimal, date"
                            + " or date-time attribute");
        }
        String iri = resolved.property().iri();
        String min = edge(scope, type, iri, "asc").orElse(null);
        String max = edge(scope, type, iri, "desc").orElse(null);
        return new RangeResult(shortName(iri), min, max, false);
    }

    private SuggestionResult facetSuggestions(Scope scope, String type, Resolved resolved, String prefix, int cap) {
        String iri = resolved.property().iri();
        BrowseQuery query = new BrowseQuery(List.of(), Optional.empty(), List.of(), new Page(0, 1), List.of(iri));
        QueryResult result = objects.browse(scope, type, query);
        List<SuggestionResult.Item> items = result.facets().getOrDefault(iri, List.of()).stream()
                .filter(bucket -> startsWithIgnoreCase(bucket.value(), prefix))
                .limit(cap)
                .map(ValueSuggestions::exactItem)
                .toList();
        return new SuggestionResult(shortName(iri), false, items);
    }

    private SuggestionResult scanSuggestions(Scope scope, String type, Resolved resolved, String prefix, int cap) {
        PropertyDefinition property = resolved.property();
        String iri = property.iri();
        boolean serverPrefix = isString(property) && !prefix.isEmpty();
        List<BrowseQuery.Filter> filters = serverPrefix
                ? List.of(
                        new BrowseQuery.Filter(iri, PropertyOperators.token(Operator.STARTS_WITH), Optional.of(prefix)))
                : List.of();
        List<BrowseQuery.SortKey> sorts = PropertyOperators.sortable(property, resolved.derivation())
                ? List.of(new BrowseQuery.SortKey(iri, "asc"))
                : List.of();
        BrowseQuery query = new BrowseQuery(filters, Optional.empty(), sorts, new Page(0, SCAN_SIZE), List.of());
        QueryResult result = objects.browse(scope, type, query);
        Set<String> values = new LinkedHashSet<>();
        for (ObjectView view : result.items()) {
            textOf(view, iri)
                    .filter(text -> serverPrefix || startsWithIgnoreCase(text, prefix))
                    .ifPresent(values::add);
        }
        List<SuggestionResult.Item> items = values.stream()
                .limit(cap)
                .map(value -> new SuggestionResult.Item(value, null, null))
                .toList();
        return new SuggestionResult(shortName(iri), true, items);
    }

    private Optional<String> edge(Scope scope, String type, String iri, String direction) {
        BrowseQuery query = new BrowseQuery(
                List.of(new BrowseQuery.Filter(iri, PropertyOperators.token(Operator.NOT_NULL), Optional.empty())),
                Optional.empty(),
                List.of(new BrowseQuery.SortKey(iri, direction)),
                new Page(0, 1),
                List.of());
        return objects.browse(scope, type, query).items().stream().findFirst().flatMap(view -> textOf(view, iri));
    }

    /**
     * Finds the property a name denotes and refuses the ones a value suggestion cannot answer for.
     */
    private static Resolved resolve(TypeDescription description, String nameOrIri) {
        PropertyDefinition property = description.type().properties().stream()
                .filter(candidate -> candidate.iri().equals(nameOrIri)
                        || shortName(candidate.iri()).equals(nameOrIri))
                .findFirst()
                .orElseThrow(() -> refusal(nameOrIri, "Unknown property '" + nameOrIri + "'"));
        String iri = property.iri();
        String name = shortName(iri);
        if (property instanceof RelationshipDefinition) {
            throw refusal(iri, "Property '" + name + "' is a relationship; search its target type instead");
        }
        if (!property.cardinality().maxIsExactlyOne()) {
            throw refusal(
                    iri,
                    "Property '" + name
                            + "' is multi-valued; only single-valued properties take suggestions or a range");
        }
        Optional<DerivationRule> derivation =
                Optional.ofNullable(description.derivations().get(iri));
        if (!PropertyOperators.queryable(property, derivation)) {
            throw refusal(iri, "Property '" + name + "' is a derived property that is not materialised");
        }
        return new Resolved(property, derivation);
    }

    private static boolean rangeable(Resolved resolved) {
        return resolved.property() instanceof AttributeDefinition attribute
                && RANGE_DATATYPES.contains(attribute.datatype())
                && PropertyOperators.filterable(resolved.property(), resolved.derivation())
                && PropertyOperators.sortable(resolved.property(), resolved.derivation());
    }

    private static boolean isString(PropertyDefinition property) {
        return property instanceof AttributeDefinition attribute && attribute.datatype() == Datatype.STRING;
    }

    private static SuggestionResult.Item exactItem(FacetBucket bucket) {
        return new SuggestionResult.Item(bucket.value(), null, bucket.count());
    }

    private static Optional<String> textOf(ObjectView view, String propertyIri) {
        return Optional.ofNullable(view.properties().get(new PropertyRef(propertyIri)))
                .map(ValueSuggestions::textForm);
    }

    /**
     * @param value the stored value of a scalar property
     * @return its text form: the text itself, digits, a plain decimal, {@code true} or {@code false}, an ISO day, or an
     *     ISO instant
     */
    private static String textForm(Value value) {
        return switch (value) {
            case TextValue text -> text.value();
            case IntegerValue integer -> Long.toString(integer.value());
            case DecimalValue decimal -> decimal.value().toPlainString();
            case BoolValue bool -> Boolean.toString(bool.value());
            case DateValue date -> date.value().toString();
            case DateTimeValue dateTime -> dateTime.value().toString();
            case ReferenceValue reference -> reference.target().value().toString();
            case ListValue list -> throw new IllegalStateException("A list value has no single text form");
        };
    }

    /**
     * @param text the text to test
     * @param prefix the prefix to look for; may be empty
     * @return whether {@code text} starts with {@code prefix}, ignoring case
     */
    private static boolean startsWithIgnoreCase(String text, String prefix) {
        return text.regionMatches(true, 0, prefix, 0, prefix.length());
    }

    private static InvalidQueryException refusal(String path, String message) {
        return new InvalidQueryException(List.of(new Violation(path, message)));
    }

    /**
     * @param iri the IRI to shorten
     * @return the local name after the last {@code #} or {@code /}, or the IRI itself when it has neither
     */
    private static String shortName(String iri) {
        int cut = Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/'));
        return cut < 0 ? iri : iri.substring(cut + 1);
    }

    /**
     * A property the request names, with the derivation that applies to it.
     *
     * @param property the property definition
     * @param derivation the derivation of the property, or empty for a stored property
     */
    private record Resolved(PropertyDefinition property, Optional<DerivationRule> derivation) {}

    /**
     * The suggestions for one property.
     *
     * @param property the short name of the property
     * @param approximate {@code true} when the values come from a scan and carry no counts
     * @param items the suggested values, in order, at most the requested limit
     */
    public record SuggestionResult(String property, boolean approximate, List<Item> items) {

        /**
         * One suggested value.
         *
         * @param value the text form of the value
         * @param label the display label, present only when it differs from {@code value}; otherwise {@code null}
         * @param count the exact number of matching objects, for a facet property; otherwise {@code null}
         */
        public record Item(String value, String label, Long count) {}
    }

    /**
     * The smallest and largest value of an ordered property.
     *
     * @param property the short name of the property
     * @param min the smallest text form, or {@code null} when no object has a value
     * @param max the largest text form, or {@code null} when no object has a value
     * @param approximate always {@code false}
     */
    public record RangeResult(String property, String min, String max, boolean approximate) {}
}
