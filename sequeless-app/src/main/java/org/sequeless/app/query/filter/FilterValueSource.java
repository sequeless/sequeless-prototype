package org.sequeless.app.query.filter;

import java.util.List;
import org.sequeless.kernel.identity.Scope;

/**
 * Supplies the values a filter-language value position suggests: the values a field's stored data takes. The default
 * suggests nothing; a later unit supplies the real source. A path field asks for the values of its target type's
 * property.
 */
@FunctionalInterface
public interface FilterValueSource {

    /** A source that suggests no values. */
    FilterValueSource NONE = (scope, type, property, prefix, limit) -> List.of();

    /**
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param type the IRI of the type whose property is suggested, or of the target type for a path field; must not be
     *     {@code null}
     * @param property the short name of the property; must not be {@code null}
     * @param prefix the text already typed at the value position, unquoted; must not be {@code null}
     * @param limit the most values to return; at least 1
     * @return the candidate values, at most {@code limit}; never {@code null}
     */
    List<String> values(Scope scope, String type, String property, String prefix, int limit);
}
