package org.sequeless.app.admin;

import org.sequeless.ontology.api.ImportReport;

/**
 * The outcome of an accepted import: the library's report, and the Ontology version the import left the ontology at.
 * The version is read after the import, inside the same lock, so the caller can send it as the new {@code ETag} without
 * reading again.
 *
 * @param report the library's report of the import
 * @param version the Ontology version after the import
 */
public record ImportResult(ImportReport report, long version) {}
