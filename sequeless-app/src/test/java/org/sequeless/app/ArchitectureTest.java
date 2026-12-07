package org.sequeless.app;

import static com.tngtech.archunit.core.domain.AccessTarget.Predicates.declaredIn;
import static com.tngtech.archunit.core.domain.JavaCall.Predicates.target;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.assignableTo;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAPackage;
import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAnyPackage;
import static com.tngtech.archunit.core.domain.properties.HasName.Predicates.name;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;
import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import java.util.Set;
import org.sequeless.automation.api.AutomationPort;
import org.sequeless.spi.query.IndexPreparationPort;

/**
 * Encodes the Maven module boundary rules from {@code docs/architecture/01-overview.md} as
 * executable ArchUnit rules, so a dependency that violates the hexagon fails the build instead of
 * drifting in unnoticed.
 *
 * <p>{@code importOptions = ImportOption.DoNotIncludeTests.class} only. {@code DoNotIncludeJars}
 * must NOT be added: the released Sequeless artifacts outside {@code sequeless-app} (kernel, store,
 * ontology, query, automation, expression and filter) reach this test's classpath as jars, because
 * they are regular Maven dependencies of this module, not reactor modules or sources. Excluding
 * jar-origin classes would leave this suite analyzing only {@code sequeless-app}'s own sources and
 * silently disable the SPI, core, adapter and automation rules — the suite would stay green over a
 * completely broken core.
 * {@link #suiteActuallyAnalyzesEveryModule(JavaClasses)} guards against exactly that regression.
 */
@AnalyzeClasses(packages = "org.sequeless", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

    private static final String SPI_PACKAGE = "org.sequeless.spi..";
    /**
     * The outbound ports renamed out of {@code org.sequeless.spi}. The SPI rules cover
     * this package alongside {@link #SPI_PACKAGE}, which still holds the value types the ports use until they move.
     */
    private static final String STORE_SPI_PACKAGE = "org.sequeless.store.spi..";
    /**
     * The Store's inbound Command vocabulary that moved out of {@code org.sequeless.spi} into
     * {@code org.sequeless.store.api}. The SPI rules cover this package alongside {@link #SPI_PACKAGE}
     * and {@link #STORE_SPI_PACKAGE}.
     */
    private static final String STORE_API_PACKAGE = "org.sequeless.store.api..";

    private static final String CORE_PACKAGE = "org.sequeless.store.core..";
    private static final String APP_PACKAGE = "org.sequeless.app..";
    private static final String ADAPTER_PACKAGE = "org.sequeless.adapter..";
    /** The Postgres command adapter, renamed from {@code org.sequeless.adapter.persistence.postgres}. */
    private static final String STORE_POSTGRES_PACKAGE = "org.sequeless.store.postgres..";

    private static final String KERNEL_PACKAGE = "org.sequeless.kernel..";
    private static final String EXPRESSION_PACKAGE = "org.sequeless.expression..";
    private static final String BEHAVIOUR_PACKAGE = "org.sequeless.ontology.behaviour..";
    private static final String AUTOMATION_PACKAGE = "org.sequeless.ontology.automation..";
    private static final String QUERY_PACKAGE = "org.sequeless.spi.query..";
    private static final String ONTOLOGY_PACKAGE = "org.sequeless.ontology.api..";
    private static final String ONTOLOGY_SPI_PACKAGE = "org.sequeless.ontology.spi..";
    private static final String ONTOLOGY_SCHEMA_PACKAGE = "org.sequeless.ontology.schema..";
    private static final String HOST_CONFIG_PACKAGE = "org.sequeless.app.config..";
    private static final String ADMIN_META_MODEL_SERVICE = "org.sequeless.app.admin.MetaModelService";
    private static final String ADMIN_DEFAULT_META_MODEL_SERVICE = "org.sequeless.app.admin.DefaultMetaModelService";
    private static final String ADMIN_ONTOLOGY_ADMINISTRATION = "org.sequeless.app.admin.OntologyAdministration";
    private static final String ADMIN_DEFAULT_ONTOLOGY_ADMINISTRATION =
            "org.sequeless.app.admin.DefaultOntologyAdministration";
    private static final String ADMIN_WHO_AM_I = "org.sequeless.app.admin.WhoAmI";
    private static final String ADMIN_DEFAULT_WHO_AM_I = "org.sequeless.app.admin.DefaultWhoAmI";
    private static final String OBJECT_QUERY_SERVICE = "org.sequeless.app.query.ObjectQueryService";
    private static final String DEFAULT_OBJECT_QUERY_SERVICE = "org.sequeless.app.query.DefaultObjectQueryService";
    private static final String TESTKIT_QUERY_PACKAGE = "org.sequeless.testkit.query..";
    private static final String PREPARE = "prepare";
    private static final String INGEST = "ingest";
    private static final String RELAY_PACKAGE = "org.sequeless.app.automation..";
    private static final String RELAY_CLASS = "org.sequeless.app.automation.OutboxRelay";

    /**
     * ArchUnit places primitive types ({@code int}, {@code boolean}, {@code void}, ...) and array
     * types in the default (empty) package, since they have no real package of their own. A rule
     * built from {@code resideOutsideOfPackages("java..", ...)} would therefore misreport, e.g., an
     * {@code int} parameter as a dependency "outside java..". This predicate widens the allowed set
     * to include those synthetic default-package types instead of weakening the rule itself.
     */
    private static final DescribedPredicate<JavaClass> PRIMITIVE_OR_ARRAY = DescribedPredicate.describe(
            "is a primitive or array type (ArchUnit places these in the default package)",
            javaClass -> javaClass.isPrimitive() || javaClass.isArray());

    /**
     * The aggregate query types that moved from {@code org.sequeless.spi.query} into
     * {@code org.sequeless.store.spi}. {@link #querySeesOnlySchema} keeps covering them after the move, so the
     * rule does not lose them when they leave the query package.
     */
    private static final Set<String> MOVED_QUERY_TYPE_NAMES = Set.of(
            "org.sequeless.store.spi.QueryPort",
            "org.sequeless.store.spi.Criterion",
            "org.sequeless.store.spi.Operator",
            "org.sequeless.store.spi.AggregateRequest",
            "org.sequeless.store.spi.AggregateResult");

    private static final DescribedPredicate<JavaClass> MOVED_QUERY_TYPES = DescribedPredicate.describe(
            "is a moved aggregate query type (spec 18 U2)",
            javaClass -> MOVED_QUERY_TYPE_NAMES.contains(javaClass.getName()));

    @ArchTest
    static final ArchRule spiDependsOnlyOnJdkAndItself = classes()
            .that()
            .resideInAnyPackage(SPI_PACKAGE, STORE_SPI_PACKAGE, STORE_API_PACKAGE)
            .should()
            .onlyDependOnClassesThat(resideInAnyPackage(
                            "java..",
                            SPI_PACKAGE,
                            STORE_SPI_PACKAGE,
                            STORE_API_PACKAGE,
                            KERNEL_PACKAGE,
                            ONTOLOGY_PACKAGE,
                            ONTOLOGY_SPI_PACKAGE,
                            ONTOLOGY_SCHEMA_PACKAGE,
                            BEHAVIOUR_PACKAGE,
                            AUTOMATION_PACKAGE)
                    .or(PRIMITIVE_OR_ARRAY))
            .because("The SPI packages (org.sequeless.spi, org.sequeless.store.spi and org.sequeless.store.api) "
                    + "are the outermost layer of the hexagon: they must be usable by any "
                    + "adapter or client without pulling in anything beyond the JDK, the released "
                    + "sequeless-kernel types they are built on, the released ontology contracts they name "
                    + "(ontology-core, schema-contract, behaviour-contract and automation-contract, in their "
                    + "api, spi, schema, behaviour and automation packages), and their own port types.");

    /**
     * {@code org.slf4j} (the facade, not any concrete provider) is allowed alongside the JDK: it is
     * a logging API with no implementation of its own and no adapter-specific technology behind it
     * — the first direct SLF4J usage, DefaultActionExecutor#applyAction, moved to the released
     * automation artifact; the rule stays for any later one. This is
     * narrower than the blanket {@code java..} exemption: only the {@code org.slf4j} package itself is allowed, so a
     * concrete logging backend (Logback, Log4j2, ...) pulled in transitively would still violate
     * this rule if referenced directly from core.
     */
    private static final String SLF4J_PACKAGE = "org.slf4j";

    @ArchTest
    static final ArchRule coreDependsOnlyOnJdkSpiAndItself = classes()
            .that()
            .resideInAPackage(CORE_PACKAGE)
            .should()
            .onlyDependOnClassesThat(resideInAnyPackage(
                            "java..",
                            CORE_PACKAGE,
                            SPI_PACKAGE,
                            STORE_SPI_PACKAGE,
                            STORE_API_PACKAGE,
                            KERNEL_PACKAGE,
                            EXPRESSION_PACKAGE,
                            SLF4J_PACKAGE,
                            "org.sequeless.filter.api..",
                            "com.fasterxml.jackson.databind..",
                            ONTOLOGY_PACKAGE,
                            ONTOLOGY_SPI_PACKAGE,
                            ONTOLOGY_SCHEMA_PACKAGE,
                            BEHAVIOUR_PACKAGE,
                            AUTOMATION_PACKAGE)
                    .or(PRIMITIVE_OR_ARRAY))
            .because("The org.sequeless.store.core package holds the use cases and orchestration logic; it may "
                    + "depend on the JDK, "
                    + "the ports it calls through (the SPI packages), the released sequeless-kernel identity "
                    + "and values types, "
                    + "the released ontology contracts it uses (ontology-core, schema-contract, "
                    + "behaviour-contract and automation-contract, in their api, spi, schema, behaviour and "
                    + "automation packages), "
                    + "the expression api and the SLF4J logging facade (a dependency-free API, not an "
                    + "adapter-specific technology), but nothing else, or the core would stop being portable "
                    + "across adapter choices. The released filter api and Jackson 2's databind package are "
                    + "allowed only because the criteria bridge (FilterNodeToCriterion) reads a rollup's "
                    + "FieldFilter, whose value is a Jackson 2 JsonNode. The released jena adapter and the "
                    + "testfixtures are not allowed, so core stays free of any concrete ontology backend.");

    @ArchTest
    static final ArchRule spiAndCoreDoNotDependOnSpring = noClasses()
            .that()
            .resideInAnyPackage(SPI_PACKAGE, STORE_SPI_PACKAGE, STORE_API_PACKAGE, CORE_PACKAGE)
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.springframework..")
            .because("The SPI packages and org.sequeless.store.core form the framework-agnostic hexagon; Spring is a "
                    + "wiring concern that belongs to adapters' auto-configurations and to the app, "
                    + "never to the ports or use cases themselves, or the hexagon could not be run "
                    + "or tested outside a Spring context.");

    @ArchTest
    static final ArchRule onlyAppMayDependOnSpringMvc = noClasses()
            .that()
            .resideOutsideOfPackage(APP_PACKAGE)
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.springframework.web..")
            .because("Spring MVC is the inbound HTTP concern of the sequeless-app module alone; adapters "
                    + "remain free to use org.springframework.boot.autoconfigure.. and "
                    + "org.springframework.context.. to wire themselves, but must never depend on "
                    + "the web layer.");

    /**
     * The four automation classes that call the Command use cases: the host's ObjectReadPort and StoreCommandPort
     * bindings, the type lookup they share, and the configuration that registers them. No other
     * automation class may reach into core. The outbox relay in particular must not.
     */
    private static final String AUTOMATION_BINDING_CONFIGURATION =
            "org.sequeless.app.automation.AutomationBindingConfiguration";

    private static final String BUSINESS_OBJECT_READ_PORT = "org.sequeless.app.automation.BusinessObjectReadPort";
    private static final String BUSINESS_OBJECT_STORE_COMMAND_PORT =
            "org.sequeless.app.automation.BusinessObjectStoreCommandPort";
    private static final String OBJECT_TYPES = "org.sequeless.app.automation.ObjectTypes";

    @ArchTest
    static final ArchRule onlyAppRestConfigAndAutomationBindingsMayDependOnCore = noClasses()
            .that()
            .resideInAPackage(APP_PACKAGE)
            .and()
            .resideOutsideOfPackages(
                    "org.sequeless.app.rest..",
                    "org.sequeless.app.config..",
                    "org.sequeless.app.query.filter..",
                    "org.sequeless.app.query.suggest..",
                    "org.sequeless.app.query.related..")
            .and()
            .doNotHaveFullyQualifiedName(AUTOMATION_BINDING_CONFIGURATION)
            .and()
            .doNotHaveFullyQualifiedName(BUSINESS_OBJECT_READ_PORT)
            .and()
            .doNotHaveFullyQualifiedName(BUSINESS_OBJECT_STORE_COMMAND_PORT)
            .and()
            .doNotHaveFullyQualifiedName(OBJECT_TYPES)
            .and()
            .doNotHaveFullyQualifiedName(OBJECT_QUERY_SERVICE)
            .and()
            .doNotHaveFullyQualifiedName(DEFAULT_OBJECT_QUERY_SERVICE)
            .and()
            .doNotHaveFullyQualifiedName(ADMIN_META_MODEL_SERVICE)
            .and()
            .doNotHaveFullyQualifiedName(ADMIN_DEFAULT_META_MODEL_SERVICE)
            .and()
            .doNotHaveFullyQualifiedName(ADMIN_ONTOLOGY_ADMINISTRATION)
            .and()
            .doNotHaveFullyQualifiedName(ADMIN_DEFAULT_ONTOLOGY_ADMINISTRATION)
            .and()
            .doNotHaveFullyQualifiedName(ADMIN_WHO_AM_I)
            .and()
            .doNotHaveFullyQualifiedName(ADMIN_DEFAULT_WHO_AM_I)
            .should()
            .dependOnClassesThat()
            .resideInAPackage(CORE_PACKAGE)
            .because(
                    "Within sequeless-app, only the REST inbound adapter, the wiring/configuration packages, the admin "
                            + "use cases (spec 18 O12: MetaModelService, OntologyAdministration and WhoAmI, whose implementations "
                            + "call core helpers by design), the two query use cases (spec 18 U6: ObjectQueryService and its "
                            + "DefaultObjectQueryService, which share core's type and authorization checks) and the four automation "
                            + "bindings (spec 17 P3: the host's ObjectReadPort and StoreCommandPort call the Command use cases) may "
                            + "reach into core use cases; other app packages, such as the port registry, must stay ignorant of "
                            + "the domain core. The filter, suggest and related packages are Query-side use-case helpers "
                            + "that share core's BrowseQuery and authorization checks.");

    @ArchTest
    static final ArchRule noAdapterDependsOnCore = noClasses()
            .that()
            .resideInAnyPackage(ADAPTER_PACKAGE, STORE_POSTGRES_PACKAGE)
            .should()
            .dependOnClassesThat()
            .resideInAPackage(CORE_PACKAGE)
            .because("Adapters are outbound implementations of SPI ports; depending on core use cases "
                    + "would invert the hexagon's dependency direction and create a cycle between "
                    + "the core and its own adapters.");

    @ArchTest
    static final ArchRule adaptersDoNotDependOnEachOther = slices().matching("org.sequeless.adapter.(*)..")
            .should()
            .notDependOnEachOther()
            .because("Each adapter implements its own port independently and is selected at runtime by "
                    + "a configuration property; adapters depending on one another would create "
                    + "hidden coupling and defeat the point of swappable, single-purpose adapters.");

    @ArchTest
    static final ArchRule noLombokInSpiOrCore = noClasses()
            .that()
            .resideInAnyPackage(SPI_PACKAGE, STORE_SPI_PACKAGE, STORE_API_PACKAGE, CORE_PACKAGE)
            .should()
            .dependOnClassesThat()
            .resideInAPackage("lombok..")
            .because("The SPI packages and org.sequeless.store.core are plain, Lombok-free Java by design. "
                    + "The host's own org.sequeless.spi types (the descriptors, SpiVersion and "
                    + "org.sequeless.spi.query) are in sequeless-app, whose pom declares no Lombok dependency; "
                    + "org.sequeless.spi.object, org.sequeless.spi.outbox, org.sequeless.store.spi, "
                    + "org.sequeless.store.api and "
                    + "org.sequeless.store.core come from the released store-core jar. Adapters may use Lombok "
                    + "to cut boilerplate, but the hexagon's core layers may not depend on it.");

    @ArchTest
    static final ArchRule coreDoesNotDependOnAdapterSpecificLibraries = noClasses()
            .that()
            .resideInAPackage(CORE_PACKAGE)
            .should()
            .dependOnClassesThat()
            .resideInAnyPackage("org.apache.jena..", "java.sql..", "javax.sql..", "io.temporal..")
            .because(
                    "The org.sequeless.store.core package must stay ignorant of which concrete technology backs each port at "
                            + "runtime; referencing Jena, JDBC or Temporal types directly would leak adapter "
                            + "implementation details into the use cases the ports exist to hide.");

    private static final String TEMPORAL_ADAPTER_PACKAGE = "org.sequeless.automation.temporal..";

    private static final String TEMPORAL_AUTOCONFIGURE_PACKAGE = "org.sequeless.automation.autoconfigure..";

    @ArchTest
    static final ArchRule onlyTemporalAdapterMayDependOnTemporal = noClasses()
            .that()
            .resideOutsideOfPackages(TEMPORAL_ADAPTER_PACKAGE, TEMPORAL_AUTOCONFIGURE_PACKAGE)
            .and()
            .doNotHaveFullyQualifiedName("org.sequeless.app.automation.TemporalFailureRecorder")
            .should()
            .dependOnClassesThat()
            .resideInAPackage("io.temporal..")
            .because("io.temporal is the released automation-temporal-adapter's own implementation library "
                    + "(spec 17 P3: org.sequeless.automation.temporal and its autoconfiguration). Confining it there "
                    + "(stronger than coreDoesNotDependOnAdapterSpecificLibraries, which only guards org.sequeless.store.core) "
                    + "keeps every other module free to swap or omit the Temporal adapter. The one exception is the "
                    + "host's TemporalFailureRecorder, which reads Temporal's attempt number inside an activity.");

    @ArchTest
    static final ArchRule noJenaInSpiOrCore = noClasses()
            .that()
            .resideInAnyPackage(SPI_PACKAGE, STORE_SPI_PACKAGE, STORE_API_PACKAGE, CORE_PACKAGE)
            .should()
            .dependOnClassesThat()
            .resideInAPackage("org.apache.jena..")
            .because("org.apache.jena is the implementation library of ontology-jena-adapter, the released "
                    + "Jena adapter that sequeless-app declares, "
                    + "not part of the framework-agnostic hexagon. The meta-model the core consumes "
                    + "is deliberately a set of plain SPI records reached through the SPI read ports, so "
                    + "that replacing Jena with another RDF toolkit, or with a static test double, "
                    + "stays an adapter-level decision. This is stated separately from the broader "
                    + "coreDoesNotDependOnAdapterSpecificLibraries rule above because it also "
                    + "covers the SPI packages, where a leaked Jena type would be worse still: it "
                    + "would force every adapter of every port to drag Jena onto its classpath.");

    @ArchTest
    static final ArchRule querySeesOnlySchema = noClasses()
            .that(resideInAPackage(QUERY_PACKAGE).or(MOVED_QUERY_TYPES))
            .should()
            .dependOnClassesThat()
            .resideInAnyPackage(BEHAVIOUR_PACKAGE, AUTOMATION_PACKAGE, ONTOLOGY_PACKAGE)
            .because("the query port runs against one Schema and nothing else: it must not see the Behaviour or "
                    + "Automation halves, or the ontology administration port that activates them (#13 "
                    + "decision 3). The Schema is the only part of the type system a query needs.");

    /**
     * Index preparation is a host concern (#24): the host calls {@code IndexPreparationPort#prepare} after every
     * ontology activation, through {@code org.sequeless.app.config}. Use cases and adapters never call it,
     * so no caller can prepare indexes for a Schema that is not the active one.
     */
    @ArchTest
    static final ArchRule onlyHostPreparesIndexes = noClasses()
            .that()
            .resideOutsideOfPackages(HOST_CONFIG_PACKAGE, TESTKIT_QUERY_PACKAGE)
            .should()
            .callMethodWhere(target(name(PREPARE)).and(target(declaredIn(assignableTo(IndexPreparationPort.class)))))
            .because("index preparation after an ontology activation is a host responsibility (#24). Only the "
                    + "host's configuration package may call IndexPreparationPort#prepare in production code, so "
                    + "that the use cases never see the index preparation port for that purpose and the host can "
                    + "swap it in one place. The call is matched on its owner type, so a call through a concrete "
                    + "store such as an adapter's own class is caught too. The testkit's query contract kit "
                    + "(org.sequeless.testkit.query) is excluded: it exercises the port contracts and is not a "
                    + "production caller.");

    /**
     * Automation's ingress is fed only by the outbox relay (#20 point 4): no class outside
     * {@code org.sequeless.app.automation} calls {@code AutomationPort#ingest}. No exclusion is needed: the released
     * automation testkit is test-scoped and absent from this module, so no class here calls the port except the relay.
     */
    @ArchTest
    static final ArchRule onlyTheRelayFeedsAutomation = noClasses()
            .that()
            .resideOutsideOfPackages(RELAY_PACKAGE)
            .should()
            .callMethodWhere(target(name(INGEST)).and(target(declaredIn(assignableTo(AutomationPort.class)))))
            .because("the outbox relay is the only feeder of automation's Store-event ingress (spec 13 P5b, #20 "
                    + "point 4). A second caller would hand automation events the relay never ordered: the relay "
                    + "runs the recompute before ingest, and automation's guards read the materialised values that "
                    + "recompute writes. The call is matched on its owner type, so a call through a concrete "
                    + "adapter is caught too.");

    /**
     * The positive half of {@link #onlyTheRelayFeedsAutomation}: the relay itself calls {@code AutomationPort#ingest},
     * so that rule's predicate matches a real call. If the method were renamed, this rule fails, and the negative
     * rule above does not pass vacuously (spec section 6.2: a new rule must match at least one class).
     */
    @ArchTest
    static final ArchRule theRelayFeedsAutomation = classes()
            .that()
            .haveFullyQualifiedName(RELAY_CLASS)
            .should()
            .callMethodWhere(target(name(INGEST)).and(target(declaredIn(assignableTo(AutomationPort.class)))));

    /**
     * Proves this suite is analyzing real classes from every module rather than passing
     * vacuously. If a future classpath or packaging change ever hollowed out the import (for
     * example, an accidental {@code DoNotIncludeJars}, or a dependency becoming {@code provided}
     * and dropping out of the test classpath), rules 1, 2, 3, 6, 7, 8 and 9 above would stop
     * seeing the classes they are meant to police and silently pass on an empty set. {@link
     * JavaClasses#get(String)} throws if the named class is not part of the imported set, so this
     * fails loudly instead.
     */
    @ArchTest
    static void suiteActuallyAnalyzesEveryModule(JavaClasses classes) {
        assertThat(classes.get("org.sequeless.kernel.identity.Scope").getFullName())
                .isEqualTo("org.sequeless.kernel.identity.Scope");
        assertThat(classes.get("org.sequeless.app.admin.DefaultWhoAmI").getFullName())
                .isEqualTo("org.sequeless.app.admin.DefaultWhoAmI");
        assertThat(classes.get("org.sequeless.adapter.authz.permitall.PermitAllAuthorizationPort")
                        .getFullName())
                .isEqualTo("org.sequeless.adapter.authz.permitall.PermitAllAuthorizationPort");
        assertThat(classes.get("org.sequeless.ontology.jena.JenaOntologyPort").getFullName())
                .isEqualTo("org.sequeless.ontology.jena.JenaOntologyPort");
    }
}
