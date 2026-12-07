package org.sequeless.app.rest.jsonld;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/**
 * Encodes the JSON-LD boundary as an executable ArchUnit rule: no class in the REST packages depends on Jena. Jena
 * is confined to {@code org.sequeless.app.config.JsonLdTurtleConverter}, so the decoration stays plain maps.
 */
@AnalyzeClasses(packages = "org.sequeless.app", importOptions = ImportOption.DoNotIncludeTests.class)
class JsonLdArchitectureTest {

    @ArchTest
    static final ArchRule restDoesNotDependOnJena = noClasses()
            .that()
            .resideInAPackage("org.sequeless.app.rest..")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.apache.jena..");

    /**
     * Non-vacuity: if the import found nothing under {@code org.sequeless.app.rest}, the rule above would pass
     * trivially. Looking up the decorator by name fails the suite in that case.
     */
    @ArchTest
    static void jsonLdDecoratorIsAnalyzed(JavaClasses classes) {
        assertThat(classes.get("org.sequeless.app.rest.jsonld.JsonLdDecorator").getFullName())
                .isEqualTo("org.sequeless.app.rest.jsonld.JsonLdDecorator");
    }
}
