/**
 * Bean wiring for sequeless-app.
 *
 * <p>{@link org.sequeless.app.config.CoreConfiguration} builds the use cases, among them {@link
 * org.sequeless.app.admin.WhoAmI} and {@link org.sequeless.app.query.ObjectQueryService}, around
 * whatever adapter beans are currently in the Spring context. The ArchUnit rule {@code
 * onlyAppRestConfigAndAutomationBindingsMayDependOnCore} in ArchitectureTest lets this package and
 * {@link org.sequeless.app.rest} depend on {@code org.sequeless.store.core}. It also names, by
 * class, the admin use cases, the query use cases and four automation classes as the only other app
 * classes allowed to do so. See {@link org.sequeless.app.config.CoreConfiguration#whoAmI} for why
 * its {@link org.sequeless.store.spi.AuthorizationPort} parameter is annotated {@code @Lazy} — that
 * ordering detail is load-bearing for {@link org.sequeless.app.port}'s fail-fast startup checks and must not
 * be removed.
 */
package org.sequeless.app.config;
