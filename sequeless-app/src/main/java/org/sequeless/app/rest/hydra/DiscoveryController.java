package org.sequeless.app.rest.hydra;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.rest.hydra.EntryPointLinks.OperationLink;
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
 * {@code org.sequeless.app.rest}, so the mappings here are relative. The absolute {@code @id}s the
 * documents carry are computed from the request's context path and the configured base path via
 * {@link HydraPaths}, and rendered by {@link ApiDocumentationMapper}.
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
    private final String basePath;

    /**
     * @param metaModelService the use case that supplies the current schema; must not be {@code null}
     * @param basePath the API base path, from {@code sequeless.api.base-path} (default {@code /api})
     * @throws NullPointerException if {@code metaModelService} is {@code null}
     */
    public DiscoveryController(
            MetaModelService metaModelService, @Value("${sequeless.api.base-path:/api}") String basePath) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.basePath = basePath;
    }

    /**
     * @param request the current request, whose context path anchors the absolute {@code @id}s
     * @return the entrypoint document, with one {@code hydra:IriTemplate} per operation when the
     *     metamodel can be read
     */
    @GetMapping(
            path = "/entrypoint",
            produces = {JSON_LD, JSON})
    public Map<String, Object> entryPoint(HttpServletRequest request) {
        Schema schema;
        Behaviour behaviour;
        try {
            schema = metaModelService.schema(currentScope());
            behaviour = metaModelService.behaviour(currentScope());
        } catch (RuntimeException e) {
            LOG.warn("The entry point is served without operation links: the metamodel could not be read.", e);
            return ApiDocumentationMapper.entryPoint(entryPath(request), docPath(request), Optional.empty());
        }
        List<OperationLink> links = EntryPointLinks.links(schema, behaviour::stateMachine, prefix(request));
        return ApiDocumentationMapper.entryPoint(entryPath(request), docPath(request), Optional.of(links));
    }

    /**
     * @param request the current request, whose context path anchors the absolute {@code @id}s
     * @return the ApiDocumentation document, with one {@code hydra:supportedClass} per schema type and,
     *     when the state machines can be read, the operation classes
     */
    @GetMapping(
            path = "/doc",
            produces = {JSON_LD, JSON})
    public Map<String, Object> apiDocumentation(HttpServletRequest request) {
        Schema schema = metaModelService.schema(currentScope());
        Behaviour behaviour;
        try {
            behaviour = metaModelService.behaviour(currentScope());
        } catch (RuntimeException e) {
            LOG.warn("The ApiDocumentation is served without operations: the state machines could not be read.", e);
            return ApiDocumentationMapper.apiDocumentation(
                    schema, docPath(request), entryPath(request), Optional.empty());
        }
        List<OperationLink> links = EntryPointLinks.links(schema, behaviour::stateMachine, prefix(request));
        return ApiDocumentationMapper.apiDocumentation(
                schema, docPath(request), entryPath(request), Optional.of(links));
    }

    private String docPath(HttpServletRequest request) {
        return HydraPaths.apiDocumentationPath(request.getContextPath(), basePath);
    }

    private String entryPath(HttpServletRequest request) {
        return HydraPaths.entryPointPath(request.getContextPath(), basePath);
    }

    /** The context path and the normalised base path: the prefix in front of every operation template. */
    private String prefix(HttpServletRequest request) {
        return request.getContextPath() + HydraPaths.normalize(basePath);
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
