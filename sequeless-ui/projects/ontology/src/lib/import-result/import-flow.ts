import { inject, Injectable, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { currentOntologyVersion, OntologyClient } from '@sequeless/core-api';
import type {
  ApiError,
  ImportOutcome,
  OntologyImportOptions,
  OntologyIssue,
  OntologyReportResponse,
} from '@sequeless/core-api';
import { parseOntology } from '@sequeless/rdf';
import type { OntologyDocument, RdfStore } from '@sequeless/rdf';
import { firstValueFrom } from 'rxjs';

import { openDiffPreview } from '../diff-preview/diff-preview-dialog';
import type { DiffPreviewOptions } from '../diff-preview/diff-preview-dialog';
import { ONTOLOGY_DIFF_SOURCE } from '../diff-preview/ontology-diff';
import type { OntologyDiff } from '../diff-preview/ontology-diff';
import { ControlRegistry } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';

export type ImportResult = 'cancelled' | 'accepted' | 'rejected' | 'blocked';

const STALE_AGAIN = 'The ontology changed on the server again. Review and import again.';

function issue(message: string): OntologyIssue {
  return { severity: 'error', subjectIri: null, message };
}

/** Prefixes a positioned issue with its place, unless its message already names the line. */
function withPlace(item: OntologyIssue): OntologyIssue {
  const { line, column } = item;
  if (line == null || new RegExp(`\\bline ${line}(?!\\d)`, 'i').test(item.message)) {
    return item;
  }
  const place = column == null ? `Line ${line}` : `Line ${line}, column ${column}`;
  return { ...item, message: `${place}: ${item.message}` };
}

/** The guard against a changed version. Empty when the version is unknown. */
function ifMatch(etag: string | null): OntologyImportOptions {
  return etag === null ? {} : { ifMatch: etag };
}

function isStale(error: unknown): error is ApiError {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { status, slug } = error as Partial<ApiError>;
  return status === 409 && slug === 'stale-ontology';
}

/** Removes the quotes of an ETag, leaving the version number. */
function unquote(etag: string | null): string | null {
  return etag === null ? null : etag.replace(/^"(.*)"$/, '$1');
}

/**
 * Review-and-import. A dry run checks the document first, without If-Match. The review dialog shows the
 * server's answer, then the real import sends the ETag the session loaded. A 409 shows the latest version
 * and asks again. A 422 records the report on the session and routes its issues to the form controls.
 */
@Injectable()
export class ImportFlow {
  private readonly session = inject(OntologySession);
  private readonly client = inject(OntologyClient);
  private readonly registry = inject(ControlRegistry);
  private readonly diffSource = inject(ONTOLOGY_DIFF_SOURCE);
  private readonly dialog = inject(MatDialog);

  private readonly _problems = signal<ApiError | readonly OntologyIssue[] | null>(null);
  /** What the banner should show: a request failure, or the issues no form control claimed. */
  readonly problems = this._problems.asReadonly();
  /** The rejected issues that have a line. The import bar links the first one to the code view. */
  readonly positioned = this.session.positioned;

  async run(): Promise<ImportResult> {
    this._problems.set(null);
    const prepared = await this.session.prepareImport();
    if (!prepared.ok) {
      this._problems.set([issue(prepared.error)]);
      return 'blocked';
    }

    const base = this.session.baseDocument();
    const working = this.session.store();
    if (!base || !working) {
      this._problems.set([issue('The ontology is not loaded')]);
      return 'blocked';
    }

    try {
      const diff = await this.diffSource.diff(base, working);
      return await this.send(prepared.text, diff, working);
    } catch (error) {
      return this.blocked(error);
    }
  }

  private async send(text: string, diff: OntologyDiff, working: RdfStore): Promise<ImportResult> {
    const dryRun = await firstValueFrom(this.client.import(text, { dryRun: true }));
    if (dryRun.status === 'rejected') {
      return this.rejected(dryRun.report);
    }
    if (!(await this.review(diff, { check: dryRun.response }))) {
      return 'cancelled';
    }
    try {
      return this.finish(await firstValueFrom(this.client.import(text, ifMatch(this.session.etag()))));
    } catch (error) {
      if (!isStale(error)) {
        throw error;
      }
      return this.stale(text, working, error);
    }
  }

  /** The server holds a newer version. Shows the diff against it, then imports with its ETag. */
  private async stale(text: string, working: RdfStore, conflict: ApiError): Promise<ImportResult> {
    const latest = await firstValueFrom(this.client.getWithEtag());
    const base: OntologyDocument = parseOntology(latest.turtle);
    const diff = await this.diffSource.diff(base, working);
    const currentVersion = unquote(latest.etag) ?? currentOntologyVersion(conflict);
    if (!(await this.review(diff, { stale: true, currentVersion }))) {
      return 'cancelled';
    }
    try {
      return this.finish(await firstValueFrom(this.client.import(text, ifMatch(latest.etag))));
    } catch (error) {
      if (isStale(error)) {
        this._problems.set([issue(STALE_AGAIN)]);
        return 'blocked';
      }
      throw error;
    }
  }

  private review(diff: OntologyDiff, options: DiffPreviewOptions): Promise<boolean> {
    return firstValueFrom(openDiffPreview(this.dialog, diff, options));
  }

  private finish(outcome: ImportOutcome): ImportResult {
    if (outcome.status === 'rejected') {
      return this.rejected(outcome.report);
    }
    this.session.importSucceeded(outcome.response, outcome.etag);
    return 'accepted';
  }

  private rejected(report: OntologyReportResponse): ImportResult {
    this.session.setRejection(report);
    const { matchedFirst, unmatched } = this.registry.routeIssues(report.issues);
    if (matchedFirst) {
      this.registry.reveal(matchedFirst);
    }
    this._problems.set(unmatched.map(withPlace));
    return 'rejected';
  }

  private blocked(error: unknown): ImportResult {
    this._problems.set(error instanceof Error ? [issue(error.message)] : (error as ApiError));
    return 'blocked';
  }
}
