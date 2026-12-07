package org.sequeless.app.admin;

import java.util.Objects;
import java.util.OptionalLong;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.locks.ReentrantLock;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.api.ImportReport;

/**
 * The import use cases that need the Ontology version: a compare-and-import under one in-process lock per tenant, and
 * a dry run that touches nothing. The version is the one {@code MetaModelService} reports for the schema, so the ETag
 * the REST layer sends is the version the ontology is actually at.
 *
 * <p>The lock is in-process. Two application instances can still race, as they could before this class existed; the
 * stale-version check makes that race detectable, not impossible.
 */
public final class OntologyImports {

    private final OntologyAdministration administration;
    private final MetaModelService metaModelService;
    private final ConcurrentMap<TenantId, ReentrantLock> locks = new ConcurrentHashMap<>();

    /**
     * @param administration the ontology use case every import and validation goes through; must not be {@code null}
     * @param metaModelService the source of the current schema, and so of the current version; must not be {@code null}
     * @throws NullPointerException if either argument is {@code null}
     */
    public OntologyImports(OntologyAdministration administration, MetaModelService metaModelService) {
        this.administration = Objects.requireNonNull(administration, "administration must not be null");
        this.metaModelService = Objects.requireNonNull(metaModelService, "metaModelService must not be null");
    }

    /**
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @return the Ontology version the ontology is at now
     */
    public long currentVersion(Scope scope) {
        Objects.requireNonNull(scope, "scope must not be null");
        return version(scope);
    }

    /**
     * Replaces the ontology, unless an expected version is given and it is not the current one.
     *
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param content the replacement Turtle document; must not be {@code null}
     * @param expectedVersion the version the caller last read, or empty to import without the check
     * @return the import's report and the version it left the ontology at
     * @throws StaleOntologyException if an expected version is given and differs from the current one; nothing is
     *     imported
     */
    public ImportResult importTurtle(Scope scope, String content, OptionalLong expectedVersion) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(content, "content must not be null");
        Objects.requireNonNull(expectedVersion, "expectedVersion must not be null");
        ReentrantLock lock = locks.computeIfAbsent(scope.tenantId(), tenant -> new ReentrantLock());
        lock.lock();
        try {
            if (expectedVersion.isPresent()) {
                long current = version(scope);
                if (current != expectedVersion.getAsLong()) {
                    throw new StaleOntologyException(current);
                }
            }
            ImportReport report = administration.importTurtle(scope, content);
            return new ImportResult(report, version(scope));
        } finally {
            lock.unlock();
        }
    }

    /**
     * Checks a Turtle document without adopting it. Takes no lock: nothing is written, so nothing can be lost.
     *
     * @param scope the tenant and principal the request is made on behalf of; must not be {@code null}
     * @param content the Turtle document to check; must not be {@code null}
     * @return the library's report for the document
     */
    public ImportReport validateTurtle(Scope scope, String content) {
        Objects.requireNonNull(scope, "scope must not be null");
        Objects.requireNonNull(content, "content must not be null");
        return administration.validateTurtle(scope, content);
    }

    private long version(Scope scope) {
        return metaModelService.schema(scope).ontologyVersion().value();
    }
}
