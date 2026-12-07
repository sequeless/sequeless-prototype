package org.sequeless.app.config;

import java.time.Clock;
import java.util.List;
import java.util.Optional;
import javax.sql.DataSource;
import org.sequeless.app.admin.MetaModelService;
import org.sequeless.app.automation.history.AutomationSummaryService;
import org.sequeless.app.automation.history.RunHistoryService;
import org.sequeless.app.query.ObjectQueryService;
import org.sequeless.app.query.ReferenceLabelResolver;
import org.sequeless.app.query.StateNames;
import org.sequeless.spi.object.Page;
import org.sequeless.store.core.api.BrowseQuery;
import org.sequeless.store.postgres.PostgresAutomationHistory;
import org.sequeless.store.spi.AutomationHistory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Wires the automation run history: the released history port over the persistence data source, and the two services
 * that read it.
 *
 * <p>The summary's browse is the one call that needs the query types of the store core. It is built here, so the
 * history package depends on no store core type.
 */
@Configuration(proxyBeanMethods = false)
public class AutomationHistoryConfiguration {

    /**
     * @param dataSource the persistence data source the released Postgres adapter reads the history tables through
     * @return the history port
     */
    @Bean
    AutomationHistory automationHistory(@Qualifier("sequelessPersistenceDataSource") DataSource dataSource) {
        return new PostgresAutomationHistory(JdbcClient.create(dataSource));
    }

    /**
     * @param automationHistory the history port
     * @param metaModelService the source of the current behaviour and schema
     * @param referenceLabelResolver the resolver of the objects' display labels
     * @return the service that lists the runs
     */
    @Bean
    RunHistoryService runHistoryService(
            AutomationHistory automationHistory,
            MetaModelService metaModelService,
            ReferenceLabelResolver referenceLabelResolver) {
        return new RunHistoryService(automationHistory, metaModelService, referenceLabelResolver);
    }

    /**
     * @param automationHistory the history port
     * @param metaModelService the source of the current behaviour
     * @param objectQueryService the query use case the summary browses the type's objects through
     * @return the service that counts the state machine
     */
    @Bean
    AutomationSummaryService automationSummaryService(
            AutomationHistory automationHistory,
            MetaModelService metaModelService,
            ObjectQueryService objectQueryService) {
        AutomationSummaryService.ObjectBrowse browse = (scope, typeIri, stateName, size, facets) ->
                objectQueryService.browse(scope, typeIri, browseQuery(stateName, size, facets));
        return new AutomationSummaryService(automationHistory, metaModelService, browse, Clock.systemUTC());
    }

    private static BrowseQuery browseQuery(Optional<String> stateName, int size, List<String> facets) {
        List<BrowseQuery.Filter> filters = stateName
                .map(name -> List.of(new BrowseQuery.Filter(StateNames.FIELD_NAME, "eq", Optional.of(name))))
                .orElse(List.of());
        return new BrowseQuery(filters, Optional.empty(), List.of(), new Page(0, size), facets);
    }
}
