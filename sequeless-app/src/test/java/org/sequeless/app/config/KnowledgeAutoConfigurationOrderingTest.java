package org.sequeless.app.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.sequeless.knowledge.api.AnswerQuestion;
import org.sequeless.knowledge.autoconfigure.KnowledgeAutoConfiguration;
import org.sequeless.knowledge.spi.InferencePort;
import org.sequeless.knowledge.testkit.FakeInferencePort;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.spi.SchemaSource;
import org.sequeless.query.api.QueryService;
import org.sequeless.query.autoconfig.QueryAutoConfiguration;
import org.sequeless.query.autoconfig.QueryServiceAutoConfiguration;
import org.sequeless.store.postgres.PostgresPersistenceAutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * Proves the ordering between knowledge's {@link KnowledgeAutoConfiguration} and query-core's real
 * {@link QueryServiceAutoConfiguration}, which the knowledge context tests cannot show because they stub the
 * {@code QueryService}.
 *
 * <p>The context loads the released autoconfigurations unchanged: the persistence store, query-core's
 * {@link QueryAutoConfiguration} and {@link QueryServiceAutoConfiguration}, and knowledge's
 * {@link KnowledgeAutoConfiguration}. The host supplies only the {@link SchemaSource} and the {@link InferencePort}.
 * The Query side runs over a real PostgreSQL started by Testcontainers ({@code postgres:18}).
 *
 * <p>{@code KnowledgeAutoConfiguration} is conditional on a {@code QueryService} bean. Its
 * {@code afterName} asks for {@code QueryServiceAutoConfiguration} to be evaluated first. The assertions check that
 * the query service is registered before {@code answerQuestion}, and that {@code AnswerQuestion} resolves to a bean.
 */
class KnowledgeAutoConfigurationOrderingTest extends PostgresTestcontainersSupport {

    private static final Schema SCHEMA = new Schema(
            new OntologyVersion(1), "urn:sequeless:test:knowledge-ordering", Optional.empty(), Map.of(), List.of());

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                    PostgresPersistenceAutoConfiguration.class,
                    QueryAutoConfiguration.class,
                    QueryServiceAutoConfiguration.class,
                    KnowledgeAutoConfiguration.class))
            .withBean(SchemaSource.class, () -> tenant -> SCHEMA)
            .withBean(InferencePort.class, () -> FakeInferencePort.replying("reply"))
            .withPropertyValues(
                    "sequeless.persistence.adapter=postgres",
                    "sequeless.persistence.url=" + POSTGRES.getJdbcUrl(),
                    "sequeless.persistence.username=" + POSTGRES.getUsername(),
                    "sequeless.persistence.password=" + POSTGRES.getPassword());

    /** The persistence DataSource migrates once per context, so each run starts from an empty {@code public} schema. */
    @BeforeEach
    void emptyDatabase() throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                        POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
                Statement statement = connection.createStatement()) {
            statement.execute("DROP SCHEMA public CASCADE");
            statement.execute("CREATE SCHEMA public");
        }
    }

    @Test
    void theQueryServiceIsRegisteredBeforeAnswerQuestionAndAnswerQuestionResolves() {
        runner.run(context -> {
            assertThat(context).hasNotFailed();

            String queryServiceBean = singleBeanName(context.getBeanNamesForType(QueryService.class), "QueryService");
            String answerQuestionBean =
                    singleBeanName(context.getBeanNamesForType(AnswerQuestion.class), "AnswerQuestion");

            List<String> registrationOrder =
                    Arrays.asList(context.getBeanFactory().getBeanDefinitionNames());
            assertThat(registrationOrder.indexOf(queryServiceBean))
                    .as("query-core's QueryServiceAutoConfiguration registers its bean first")
                    .isGreaterThanOrEqualTo(0)
                    .isLessThan(registrationOrder.indexOf(answerQuestionBean));

            assertThat(context.getBean(AnswerQuestion.class)).isNotNull();
            assertThat(context.getBean(QueryService.class)).isNotNull();
        });
    }

    private static String singleBeanName(String[] names, String type) {
        assertThat(names).as("exactly one %s bean", type).hasSize(1);
        return names[0];
    }
}
