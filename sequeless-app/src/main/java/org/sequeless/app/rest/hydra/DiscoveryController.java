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
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.spi.AutomationSource;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.store.core.AuthorizationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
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
 * <p>The documents show only the types the caller may browse. {@link MetaModelService#browsableSchema} removes each
 * type the BROWSE check denies, and the operation links are built from what remains, so a type the caller cannot
 * browse has no class and no operation in either document. Each fire link's description says whether its transition
 * calls out of the process, which the {@link AutomationSource} tells.
 *
 * <p>Both documents answer 200 in every case. A caller who may browse no type gets the static document: no type
 * classes and no operations. A fault while reading the metamodel, the Behaviour or the BROWSE checks gives the same
 * static document, logs one warning for the request, and carries {@code Cache-Control: no-store} so no cache keeps it.
 * A denial by the metamodel read is not a fault; it is the answer for a caller with no BROWSE.
 *
 * <p>Every other answer depends on the caller, so it carries {@code Cache-Control: private} and {@code Vary} on the
 * {@code Authorization} header, the header that carries a bearer credential. The prototype reads no credential, so
 * the header makes no difference yet; the planned OIDC adapter does (see {@code docs/architecture/01-overview.md}).
 * No {@code ETag} is sent.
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
    private final AutomationSource automationSource;
    private final String baseIri;
    private final String basePath;

    /**
     * @param metaModelService the use case that supplies the browsable schema and the Behaviour; must not be
     *     {@code null}
     * @param automationSource the lazily resolved automation read port that tells each fire link whether its
     *     transition calls out of the process; must not be {@code null}
     * @param baseIri the base IRI from {@code sequeless.api.base-iri}; blank when unset, which keeps the IRIs relative
     * @param basePath the API base path, from {@code sequeless.api.base-path} (default {@code /api})
     * @throws NullPointerException if {@code metaModelService} or {@code automationSource} is {@code null}
     */
    public DiscoveryController(
            MetaModelService metaModelService,
            @Lazy AutomationSource automationSource,
            @Value("${sequeless.api.base-iri:}") String baseIri,
            @Value("${sequeless.api.base-path:/api}") String basePath) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.automationSource = Objects.requireNonNull(automationSource, "automationSource must not be null");
        this.baseIri = baseIri;
        this.basePath = basePath;
    }

    /**
     * @param request the current request, whose context path is part of every IRI the document carries
     * @return the entrypoint document, with one {@code hydra:IriTemplate} per operation the caller may use, or the
     *     static document with no links
     */
    @GetMapping(
            path = HydraPaths.ENTRY_POINT,
            produces = {JSON_LD, JSON})
    public ResponseEntity<Map<String, Object>> entryPoint(HttpServletRequest request) {
        JsonLdIris iris = iris(request);
        String entryPath = iris.iri(HydraPaths.ENTRY_POINT);
        String docPath = iris.iri(HydraPaths.API_DOCUMENTATION);
        Discovery discovery = discover(iris);
        return respond(discovery, ApiDocumentationMapper.entryPoint(entryPath, docPath, discovery.operations()));
    }

    /**
     * @param request the current request, whose context path is part of every IRI the document carries
     * @return the ApiDocumentation document, with one {@code hydra:supportedClass} per type the caller may browse
     *     and, when the state machines can be read, the operation classes; or the static document
     */
    @GetMapping(
            path = HydraPaths.API_DOCUMENTATION,
            produces = {JSON_LD, JSON})
    public ResponseEntity<Map<String, Object>> apiDocumentation(HttpServletRequest request) {
        JsonLdIris iris = iris(request);
        String entryPath = iris.iri(HydraPaths.ENTRY_POINT);
        String docPath = iris.iri(HydraPaths.API_DOCUMENTATION);
        Discovery discovery = discover(iris);
        return respond(
                discovery,
                ApiDocumentationMapper.apiDocumentation(discovery.types(), docPath, entryPath, discovery.operations()));
    }

    /**
     * Reads what the caller may see. The BROWSE check runs before the Behaviour and the Side effects are read, and all
     * the reads are inside the same try, so one fault yields one warning. The operation links are built outside it, so
     * a bug in the builder is not reported as a metamodel fault.
     *
     * @param iris the IRI builder of the request
     * @return the visible types with their operations; {@link Discovery#STATIC} for a caller who may browse no
     *     type or who is denied; {@link Discovery#DEGRADED} for a fault
     */
    private Discovery discover(JsonLdIris iris) {
        Scope scope = currentScope();
        Schema browsable;
        Behaviour behaviour;
        Automation automation;
        try {
            browsable = metaModelService.browsableSchema(scope);
            if (browsable.types().isEmpty()) {
                return Discovery.STATIC;
            }
            behaviour = metaModelService.behaviour(scope);
            automation = automationSource.automation(scope.tenantId());
        } catch (AuthorizationException denied) {
            // The port said no. The caller has no BROWSE here, which is an answer, not a fault.
            return Discovery.STATIC;
        } catch (RuntimeException e) {
            LOG.warn("The discovery documents are served as the static document: the metamodel could not be read.", e);
            return Discovery.DEGRADED;
        }
        List<OperationLink> links = EntryPointLinks.links(browsable, behaviour::stateMachine, automation, iris);
        return new Discovery(browsable.types(), Optional.of(links), false);
    }

    /**
     * The caching headers of one answer. A fault is {@code no-store}. Every other answer is private to the caller,
     * varies on {@code Authorization}, and has no {@code ETag}.
     *
     * @param discovery what the request may see
     * @param document the rendered document
     * @return the 200 response with its headers
     */
    private static ResponseEntity<Map<String, Object>> respond(Discovery discovery, Map<String, Object> document) {
        if (discovery.degraded()) {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(document);
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.empty().cachePrivate())
                .varyBy(HttpHeaders.AUTHORIZATION)
                .body(document);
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

    /**
     * What one request may see. {@code types} are the browsable types, in schema order, and {@code operations} the
     * links of their operations, or empty for the static document. {@code degraded} is true only for a fault.
     *
     * @param types the types whose classes the ApiDocumentation carries
     * @param operations the operation links, or empty for the static document
     * @param degraded whether the answer is a fault, which is served with {@code no-store}
     */
    private record Discovery(List<TypeDefinition> types, Optional<List<OperationLink>> operations, boolean degraded) {

        /** The answer for a caller who may browse no type: the static document, cached per caller. */
        static final Discovery STATIC = new Discovery(List.of(), Optional.empty(), false);

        /** The answer for a fault: the static document, which no cache keeps. */
        static final Discovery DEGRADED = new Discovery(List.of(), Optional.empty(), true);
    }
}
