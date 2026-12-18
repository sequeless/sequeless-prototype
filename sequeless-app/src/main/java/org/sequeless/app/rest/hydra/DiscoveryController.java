package org.sequeless.app.rest.hydra;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.rest.hydra.EntryPointLinks.OperationLink;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.schema.api.Schema;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves the two read-only Hydra discovery documents under the base path (default {@code /api}):
 * {@code GET /entrypoint}, the entry point, and {@code GET /doc}, the ApiDocumentation of the schema.
 *
 * <p>The base path prefix is applied by {@code ApiPathPrefixConfiguration} to every controller in
 * {@code org.sequeless.app.rest}, so the mappings here are relative. The IRIs the documents carry, their
 * {@code @id}s, links and templates, are built per request by {@link JsonLdIris} from the base IRI, the request's
 * context path and the base path, and rendered by {@link ApiDocumentationMapper}. With {@code sequeless.api.base-iri}
 * unset they are relative; with it set they are absolute, as object {@code @id} values are.
 *
 * <p>The operation links need the schema and each type's state machine. When the metamodel cannot
 * supply them, both documents still answer 200: the entry point with no links, the ApiDocumentation
 * with no operations, and a warning is logged.
 *
 * <p>JSON-LD is listed first in {@code produces}, so a client whose {@code Accept} header admits any
 * media type is served {@code application/ld+json}. Both methods are scoped to {@link
 * TenantId#DEFAULT} and {@link Principal#ANONYMOUS}, as {@link org.sequeless.app.rest.TypesController}
 * is.
 */
@RestController
public class DiscoveryController {

    private static final Logger LOG = LoggerFactory.getLogger(DiscoveryController.class);
    private static final String JSON_LD = "application/ld+json";
    private static final String JSON = "application/json";

    private final MetaModelService metaModelService;
    private final String baseIri;
    private final String basePath;

    /**
     * @param metaModelService the use case that supplies the current schema; must not be {@code null}
     * @param baseIri the base IRI from {@code sequeless.api.base-iri}; blank when unset, which keeps the IRIs relative
     * @param basePath the API base path, from {@code sequeless.api.base-path} (default {@code /api})
     * @throws NullPointerException if {@code metaModelService} is {@code null}
     */
    public DiscoveryController(
            MetaModelService metaModelService,
            @Value("${sequeless.api.base-iri:}") String baseIri,
            @Value("${sequeless.api.base-path:/api}") String basePath) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.baseIri = baseIri;
        this.basePath = basePath;
    }

    /**
     * @param request the current request, whose context path is part of every IRI the document carries
     * @return the entrypoint document, with one {@code hydra:IriTemplate} per operation when the
     *     metamodel can be read
     */
    @GetMapping(
            path = HydraPaths.ENTRY_POINT,
            produces = {JSON_LD, JSON})
    public Map<String, Object> entryPoint(HttpServletRequest request) {
        JsonLdIris iris = iris(request);
        String entryPath = iris.iri(HydraPaths.ENTRY_POINT);
        String docPath = iris.iri(HydraPaths.API_DOCUMENTATION);
        Schema schema;
        Behaviour behaviour;
        try {
            schema = metaModelService.schema(currentScope());
            behaviour = metaModelService.behaviour(currentScope());
        } catch (RuntimeException e) {
            LOG.warn("The entry point is served without operation links: the metamodel could not be read.", e);
            return ApiDocumentationMapper.entryPoint(entryPath, docPath, Optional.empty());
        }
        List<OperationLink> links = EntryPointLinks.links(schema, behaviour::stateMachine, iris);
        return ApiDocumentationMapper.entryPoint(entryPath, docPath, Optional.of(links));
    }

    /**
     * @param request the current request, whose context path is part of every IRI the document carries
     * @return the ApiDocumentation document, with one {@code hydra:supportedClass} per schema type and,
     *     when the state machines can be read, the operation classes
     */
    @GetMapping(
            path = HydraPaths.API_DOCUMENTATION,
            produces = {JSON_LD, JSON})
    public Map<String, Object> apiDocumentation(HttpServletRequest request) {
        JsonLdIris iris = iris(request);
        String entryPath = iris.iri(HydraPaths.ENTRY_POINT);
        String docPath = iris.iri(HydraPaths.API_DOCUMENTATION);
        Schema schema = metaModelService.schema(currentScope());
        Behaviour behaviour;
        try {
            behaviour = metaModelService.behaviour(currentScope());
        } catch (RuntimeException e) {
            LOG.warn("The ApiDocumentation is served without operations: the state machines could not be read.", e);
            return ApiDocumentationMapper.apiDocumentation(schema, docPath, entryPath, Optional.empty());
        }
        List<OperationLink> links = EntryPointLinks.links(schema, behaviour::stateMachine, iris);
        return ApiDocumentationMapper.apiDocumentation(schema, docPath, entryPath, Optional.of(links));
    }

    /**
     * @param request the current request, whose context path is part of the IRIs
     * @return the IRI builder of the request: the base IRI, then the context path and the API base path
     */
    private JsonLdIris iris(HttpServletRequest request) {
        return new JsonLdIris(baseIri, request.getContextPath(), basePath);
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
