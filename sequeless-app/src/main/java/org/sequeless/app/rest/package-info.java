/**
 * Inbound REST adapter of sequeless-app.
 *
 * <p>{@link org.sequeless.app.rest.WhoAmIController} exposes {@code GET /whoami}, translating
 * between the result of the {@link org.sequeless.app.admin.WhoAmI} use case, {@link
 * org.sequeless.app.admin.WhoAmIResult}, and the wire format defined by {@link
 * org.sequeless.app.rest.WhoAmIResponse}.
 * Together with {@link org.sequeless.app.config}, this package may depend on {@code
 * org.sequeless.store.core}. The ArchUnit rule {@code
 * onlyAppRestConfigAndAutomationBindingsMayDependOnCore} in this module's test sources permits that,
 * and also permits the admin use cases, the query use cases and four automation classes, which it
 * names by class. Every other app class outside {@code rest} and {@code config} is forbidden to
 * depend on core.
 */
package org.sequeless.app.rest;
