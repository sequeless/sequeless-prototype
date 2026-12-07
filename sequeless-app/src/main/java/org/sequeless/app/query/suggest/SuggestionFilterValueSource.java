package org.sequeless.app.query.suggest;

import java.util.List;
import java.util.Objects;
import org.sequeless.app.query.filter.FilterValueSource;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.store.core.api.InvalidQueryException;

/**
 * Supplies the filter-language value completion with the values {@link ValueSuggestions} suggests. A property that
 * cannot be suggested, such as a relationship or a multi-valued property, gives no candidates.
 */
public final class SuggestionFilterValueSource implements FilterValueSource {

    private final ValueSuggestions suggestions;

    /**
     * @param suggestions the service the candidate values come from; must not be {@code null}
     * @throws NullPointerException if {@code suggestions} is {@code null}
     */
    public SuggestionFilterValueSource(ValueSuggestions suggestions) {
        this.suggestions = Objects.requireNonNull(suggestions, "suggestions must not be null");
    }

    /**
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param type the IRI of the type whose property is suggested, or of the target type for a path field
     * @param property the short name of the property; must not be {@code null}
     * @param prefix the text already typed at the value position, unquoted; must not be {@code null}
     * @param limit the most values to return; at least 1
     * @return the suggested values, or an empty list when the property cannot be suggested
     */
    @Override
    public List<String> values(Scope scope, String type, String property, String prefix, int limit) {
        try {
            return suggestions.suggest(scope, type, property, prefix, limit).items().stream()
                    .map(ValueSuggestions.SuggestionResult.Item::value)
                    .toList();
        } catch (InvalidQueryException refusal) {
            return List.of();
        }
    }
}
