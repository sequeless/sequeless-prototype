/**
 * Read side of the automation run history: the runs of one type's state machine and the summary that counts them.
 *
 * <p>The services in this package read the released {@link org.sequeless.store.spi.AutomationHistory} port, the
 * current definitions through {@link org.sequeless.app.admin.MetaModelService} and the object labels through {@link
 * org.sequeless.app.query.ReferenceLabelResolver}. They never query a table and never depend on {@code
 * org.sequeless.store.core}. The REST adapter in {@link org.sequeless.app.rest.AutomationRunsController} renders their
 * results and checks the request parameters.
 */
package org.sequeless.app.automation.history;
