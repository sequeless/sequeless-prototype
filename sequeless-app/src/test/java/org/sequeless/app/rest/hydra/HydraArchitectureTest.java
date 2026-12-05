package org.sequeless.app.rest.hydra;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/**
 * Encodes the Hydra discovery boundary as an executable ArchUnit rule: the mapping package stays
 * free of Jena, so the JSON-LD shape is decided by plain maps and only the test parses it.
 */
@AnalyzeClasses(packages = "org.sequeless.app.rest.hydra", importOptions = ImportOption.DoNotIncludeTests.class)
class HydraArchitectureTest {

    @ArchTest
    static final ArchRule hydraDoesNotDependOnJena = noClasses()
            .that()
            .resideInAPackage("org.sequeless.app.rest.hydra..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.apache.jena..");

    /**
     * Non-vacuity: if the import found nothing under {@code org.sequeless.app.rest.hydra}, the rule
     * above would pass trivially. Looking up the mapper by name fails the suite in that case.
     */
    @ArchTest
    static void hydraPackageIsActuallyAnalyzed(JavaClasses classes) {
        assertThat(classes.get("org.sequeless.app.rest.hydra.ApiDocumentationMapper")
                        .getFullName())
                .isEqualTo("org.sequeless.app.rest.hydra.ApiDocumentationMapper");
    }
}
