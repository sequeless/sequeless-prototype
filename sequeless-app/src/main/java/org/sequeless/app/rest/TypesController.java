package org.sequeless.app.rest;

import java.util.List;
import java.util.Objects;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.config.TomcatEncodedSlashConfiguration;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.spi.AutomationSource;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.store.core.api.TypeDescription;
import org.springframework.context.annotation.Lazy;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes {@link MetaModelService} over HTTP: {@code GET /types}, {@code GET /types/{name}}, and
 * {@code POST /types/reload}.
 *
 * <p>Resolution lives in core, not here: this controller passes the raw {@code nameOrIri} path
 * variable straight through to {@link MetaModelService#describeType}, which does all
 * short-name-vs-IRI disambiguation. REST stays a thin shim, mirroring {@link WhoAmIController}.
 *
 * <p>{@code GET /types/{name}} also renders each transition's guard, guard message and Side
 * effects from the {@link AutomationSource}. The source is {@code @Lazy} because the port registry
 * validates in a second singleton pass, as {@code CoreConfiguration} documents.
 *
 * <p>Every method scopes its call to {@link TenantId#DEFAULT} and {@link Principal#ANONYMOUS}, for
 * the same reason {@link WhoAmIController} does: no inbound identity provider is wired up yet.
 */
@RestController
public class TypesController {

    private final MetaModelService metaModelService;
    private final AutomationSource automationSource;

    /**
     * @param metaModelService the use case this controller delegates to; must not be {@code null}
     * @param automationSource the lazily resolved automation read port that supplies each
     *     transition's Side effects; must not be {@code null}
     * @throws NullPointerException if {@code metaModelService} or {@code automationSource} is {@code
     *     null}
     */
    public TypesController(MetaModelService metaModelService, @Lazy AutomationSource automationSource) {
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
        this.automationSource = Objects.requireNonNull(automationSource, "automationSource must not be null");
    }

    /**
     * @return every type in the current schema, summarised
     */
    @GetMapping("/types")
    public List<TypeSummaryResponse> listTypes() {
        Schema schema = metaModelService.schema(currentScope());
        return TypeResponseMapper.toSummaries(schema);
    }

    /**
     * The path variable is matched with the {@code {nameOrIri:.+}} wildcard, not the default
     * single-segment {@code {nameOrIri}}, because a full type IRI — once Tomcat has decoded a
     * URL-encoded {@code %2F} back into a literal {@code /} (see {@link
     * TomcatEncodedSlashConfiguration}) — contains literal slashes that a single-segment variable
     * would not capture.
     *
     * @param nameOrIri the type's short name or full IRI, taken verbatim from the path
     * @return the resolved type's full detail, including its properties in display order
     */
    @GetMapping("/types/{nameOrIri:.+}")
    public TypeDetailResponse describeType(@PathVariable("nameOrIri") String nameOrIri) {
        TypeDescription description = metaModelService.describeType(currentScope(), nameOrIri);
        Automation automation = automationSource.automation(TenantId.DEFAULT);
        return TypeResponseMapper.toDetail(description, description.schema(), automation);
    }

    /**
     * @return the report of the freshly reloaded ontology, rendered the same way {@code
     *     ApiExceptionAdvice} renders one on failure — one shape for a client to handle either
     *     outcome
     */
    @PostMapping("/types/reload")
    public OntologyReportResponse reload() {
        return OntologyReportResponse.from(metaModelService.reload(currentScope()));
    }

    private static Scope currentScope() {
        return new Scope(TenantId.DEFAULT, Principal.ANONYMOUS);
    }
}
