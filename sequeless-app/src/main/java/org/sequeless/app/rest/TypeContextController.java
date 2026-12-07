package org.sequeless.app.rest;

import java.util.Map;
import java.util.Objects;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.rest.jsonld.TypeContexts;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.store.core.api.TypeDescription;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves the JSON-LD context document of one type: {@code GET /types/{type}/context}, under the API base path. The
 * document is built from the live type, so it follows an ontology reload.
 *
 * <p>Only the short name is accepted. An IRI, or an unknown type, gives 404. The response carries the Ontology version
 * as its {@code ETag} and {@code Cache-Control: no-cache}. The controller exists only when
 * {@code sequeless.api.json-ld.enabled} is true (the default), so with the flag off the route is not registered.
 */
@RestController
@ConditionalOnProperty(prefix = "sequeless.api.json-ld", name = "enabled", matchIfMissing = true)
public class TypeContextController {

    private static final MediaType LD_JSON = MediaType.parseMediaType("application/ld+json");

    private final MetaModelService metaModelService;

    /**
     * @param metaModelService the use case that describes the live type; must not be {@code null}
     */
    public TypeContextController(MetaModelService metaModelService) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
    }

    /**
     * @param type the type's short name
     * @return 200 with the context document as {@code application/ld+json}, or 404 when the name is an IRI
     */
    @GetMapping("/types/{type}/context")
    public ResponseEntity<Map<String, Object>> context(@PathVariable("type") String type) {
        Scope scope = new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
        TypeDescription description = metaModelService.describeType(scope, type);
        TypeDefinition definition = description.type();
        if (!shortName(definition.iri()).equals(type)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(LD_JSON)
                .eTag(Integer.toString(description.schema().ontologyVersion().value()))
                .cacheControl(CacheControl.noCache())
                .body(Map.of("@context", TypeContexts.of(definition)));
    }

    private static String shortName(String iri) {
        int hash = iri.lastIndexOf('#');
        if (hash >= 0) {
            return iri.substring(hash + 1);
        }
        int slash = iri.lastIndexOf('/');
        return slash >= 0 ? iri.substring(slash + 1) : iri;
    }
}
