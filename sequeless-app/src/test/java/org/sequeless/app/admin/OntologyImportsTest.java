package org.sequeless.app.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.api.ImportReport;
import org.sequeless.ontology.api.OntologyDocument;
import org.sequeless.ontology.api.OntologyFormat;
import org.sequeless.ontology.api.OntologyReport;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;

/**
 * Unit-tests {@link OntologyImports} against a counting administration double and a mocked {@link MetaModelService}
 * whose schema carries the double's current version.
 */
class OntologyImportsTest {

    private static final Scope SCOPE = new Scope(new TenantId("acme"), new Principal("alice", Set.of("member")));
    private static final ImportReport ACCEPTED = new ImportReport(true, new OntologyReport(true, List.of()), 3);

    @Test
    void importRunsUnderTheLock() throws InterruptedException {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));

        Thread first = new Thread(() -> imports.importTurtle(SCOPE, "first", OptionalLong.empty()));
        Thread second = new Thread(() -> imports.importTurtle(SCOPE, "second", OptionalLong.empty()));
        first.start();
        second.start();
        first.join();
        second.join();

        assertThat(administration.importCount.get()).isEqualTo(2);
        assertThat(administration.maxConcurrentImports.get()).isEqualTo(1);
    }

    @Test
    void importResultCarriesTheVersionReadAfterTheImport() {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));

        ImportResult result = imports.importTurtle(SCOPE, "replacement", OptionalLong.empty());

        assertThat(result.report()).isEqualTo(ACCEPTED);
        assertThat(result.version()).isEqualTo(5);
    }

    @Test
    void staleExpectedVersionThrowsWithCurrentVersion() {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));

        assertThatExceptionOfType(StaleOntologyException.class)
                .isThrownBy(() -> imports.importTurtle(SCOPE, "replacement", OptionalLong.of(3)))
                .satisfies(exception -> assertThat(exception.currentVersion()).isEqualTo(4));
        assertThat(administration.importCount.get()).isZero();
    }

    @Test
    void matchingExpectedVersionImports() {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));

        ImportResult result = imports.importTurtle(SCOPE, "replacement", OptionalLong.of(4));

        assertThat(administration.importCount.get()).isEqualTo(1);
        assertThat(result.version()).isEqualTo(5);
    }

    /**
     * Two imports that both expect version 4 cannot both succeed: whichever takes the lock first moves the ontology to
     * 5, and the other must then be refused with 5 as the current version.
     */
    @Test
    void twoImportsAgainstTheSameVersionAdmitExactlyOne() throws InterruptedException {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));
        List<Object> outcomes = new CopyOnWriteArrayList<>();
        Runnable attempt = () -> {
            try {
                outcomes.add(imports.importTurtle(SCOPE, "replacement", OptionalLong.of(4)));
            } catch (StaleOntologyException exception) {
                outcomes.add(exception);
            }
        };

        Thread first = new Thread(attempt);
        Thread second = new Thread(attempt);
        first.start();
        second.start();
        first.join();
        second.join();

        List<ImportResult> successes = outcomes.stream()
                .filter(ImportResult.class::isInstance)
                .map(ImportResult.class::cast)
                .toList();
        List<StaleOntologyException> refusals = outcomes.stream()
                .filter(StaleOntologyException.class::isInstance)
                .map(StaleOntologyException.class::cast)
                .toList();
        assertThat(successes).hasSize(1);
        assertThat(refusals).hasSize(1);
        assertThat(refusals.get(0).currentVersion()).isEqualTo(5);
        assertThat(administration.importCount.get()).isEqualTo(1);
    }

    @Test
    void noExpectedVersionSkipsTheCompare() {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));

        imports.importTurtle(SCOPE, "replacement", OptionalLong.empty());

        assertThat(administration.importCount.get()).isEqualTo(1);
    }

    @Test
    void validateTurtleDelegatesAndChangesNoVersion() {
        CountingAdministration administration = new CountingAdministration(4);
        OntologyImports imports = new OntologyImports(administration, metaModelService(administration));

        ImportReport report = imports.validateTurtle(SCOPE, "candidate");

        assertThat(report).isEqualTo(ACCEPTED);
        assertThat(administration.validateCount.get()).isEqualTo(1);
        assertThat(administration.importCount.get()).isZero();
        assertThat(imports.currentVersion(SCOPE)).isEqualTo(4);
    }

    private static MetaModelService metaModelService(CountingAdministration administration) {
        MetaModelService metaModel = mock(MetaModelService.class);
        when(metaModel.schema(any())).thenAnswer(invocation -> schemaAt(administration.version.get()));
        return metaModel;
    }

    private static Schema schemaAt(int version) {
        return new Schema(
                new OntologyVersion(version),
                "https://sequeless.org/ns/imports",
                Optional.empty(),
                Map.of(),
                List.of());
    }

    /**
     * An administration double whose successful import advances the version by one and holds for a moment, so two
     * concurrent imports would overlap if nothing serialised them.
     */
    private static final class CountingAdministration implements OntologyAdministration {

        private final AtomicInteger version;
        private final AtomicInteger importCount = new AtomicInteger();
        private final AtomicInteger validateCount = new AtomicInteger();
        private final AtomicInteger concurrentImports = new AtomicInteger();
        private final AtomicInteger maxConcurrentImports = new AtomicInteger();

        CountingAdministration(int version) {
            this.version = new AtomicInteger(version);
        }

        @Override
        public OntologyDocument export(Scope scope) {
            return new OntologyDocument("exported", OntologyFormat.TURTLE);
        }

        @Override
        public ImportReport importTurtle(Scope scope, String content) {
            int now = concurrentImports.incrementAndGet();
            maxConcurrentImports.accumulateAndGet(now, Math::max);
            try {
                Thread.sleep(50);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
            }
            importCount.incrementAndGet();
            version.incrementAndGet();
            concurrentImports.decrementAndGet();
            return ACCEPTED;
        }

        @Override
        public ImportReport validateTurtle(Scope scope, String content) {
            validateCount.incrementAndGet();
            return ACCEPTED;
        }
    }
}
