/*
 * Contract [ONT-IMPORT]: ImportFlow.run() sends a dry run without If-Match, shows the review dialog with the
 * server's answer, then imports with the session ETag. 'blocked' when the text does not parse, the diff or a
 * request fails, or a second 409 follows the stale review. 'cancelled' when the user declines the preview.
 * 'accepted' after a 200, and the session stores the ETag. 'rejected' after a 422: issues route onto controls
 * and unmatched ones land in `problems`. A 409 on the real import shows the latest version and imports with it.
 */
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { OntologyClient } from '@sequeless/core-api';
import type { ImportOutcome, OntologyImportOptions, OntologyIssue } from '@sequeless/core-api';
import { readClasses, relabel } from '@sequeless/rdf';
import type { OntologyDocument } from '@sequeless/rdf';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';

import { ONTOLOGY_DIFF_SOURCE } from '../diff-preview/ontology-diff';
import { ControlRegistry } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';
import { ImportFlow } from './import-flow';

const A = 'http://ex.org/A';
const TTL = `@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
<${A}> a owl:Class ; rdfs:label "A" .
`;
const LATEST_TTL = `@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
<${A}> a owl:Class ; rdfs:label "Server" .
`;
const ACCEPTED = { accepted: true, typeCount: 1, consistent: true, issues: [] };
const DRY_RUN_ACCEPTED: ImportOutcome = { status: 'accepted', response: ACCEPTED };
const STALE = { status: 409, kind: 'problem', slug: 'stale-ontology', title: 'Stale', raw: { currentVersion: 3 }, issues: [] };
const STALE_AGAIN = 'The ontology changed on the server again. Review and import again.';

type Reply = Observable<ImportOutcome>;

function accepted(etag: string): Reply {
  return of({ status: 'accepted', response: ACCEPTED, etag });
}

function rejected(issues: OntologyIssue[]): Reply {
  return of({ status: 'rejected', report: { consistent: false, issues } });
}

async function setup(
  options: {
    confirm?: boolean;
    etag?: string | null;
    dryRun?: Reply;
    real?: Reply[];
    latest?: { turtle: string; etag: string | null };
    diffFails?: boolean;
  } = {},
) {
  // The first fetch is the load; a stale review fetches the latest version once.
  const fetches = [
    { turtle: TTL, etag: options.etag === undefined ? '"1"' : options.etag },
    ...(options.latest ? [options.latest] : []),
  ];
  const real = [...(options.real ?? [accepted('"2"')])];
  const getWithEtag = vi.fn(() => of(fetches.shift()!));
  const importFn = vi.fn((_text: string, opts?: OntologyImportOptions) =>
    opts?.dryRun ? (options.dryRun ?? of(DRY_RUN_ACCEPTED)) : (real.shift() ?? accepted('"2"')),
  );
  const diffSource = {
    diff: vi.fn(() =>
      options.diffFails
        ? Promise.reject(new Error('Server-side ontology diff is not implemented'))
        : Promise.resolve({ subjects: [], baseText: 'b', workingText: 'w' }),
    ),
  };
  const dialog = {
    open: vi.fn(() => ({ afterClosed: () => of(options.confirm ?? true) })),
  };
  TestBed.configureTestingModule({
    providers: [
      OntologySession,
      ControlRegistry,
      ImportFlow,
      { provide: OntologyClient, useValue: { getWithEtag, import: importFn } },
      { provide: ONTOLOGY_DIFF_SOURCE, useValue: diffSource },
      { provide: MatDialog, useValue: dialog },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  session.apply(relabel(session.store()!, A, 'Alpha'));
  return {
    flow: TestBed.inject(ImportFlow),
    session,
    registry: TestBed.inject(ControlRegistry),
    importFn,
    getWithEtag,
    diffSource,
    dialog,
  };
}

function messagesOf(problems: unknown): string[] {
  return (problems as OntologyIssue[]).map((item) => item.message);
}

describe('ImportFlow', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('is blocked before the ontology is loaded', async () => {
    TestBed.configureTestingModule({
      providers: [OntologySession, ControlRegistry, ImportFlow, { provide: OntologyClient, useValue: {} }],
    });
    const flow = TestBed.inject(ImportFlow);
    expect(await flow.run()).toBe('blocked');
    expect(flow.problems()).not.toBeNull();
  });

  it('accepted: previews the diff with the server check, posts the working text and rebases the session', async () => {
    const { flow, session, importFn, diffSource, dialog } = await setup();
    expect(await flow.run()).toBe('accepted');
    const [base, working] = diffSource.diff.mock.calls[0] as unknown as [{ store: unknown }, unknown];
    expect(base.store).toBe(session.store());
    expect(working).toBe(session.store());
    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialog.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ data: expect.objectContaining({ check: ACCEPTED }) }),
    );
    expect(importFn).toHaveBeenCalledWith(expect.stringContaining('"Alpha"'), { ifMatch: '"1"' });
    expect(session.importRevision()).toBe(1);
    expect(session.dirty()).toBe(false);
    expect(flow.problems()).toBeNull();
  });

  it('cancel after the dry run sends nothing more', async () => {
    const { flow, session, importFn } = await setup({ confirm: false });
    expect(await flow.run()).toBe('cancelled');
    expect(importFn).toHaveBeenCalledTimes(1);
    expect(importFn.mock.calls[0][1]).toEqual({ dryRun: true });
    expect(session.dirty()).toBe(true);
  });

  it('blocked: the diff source fails and nothing is sent', async () => {
    const { flow, importFn } = await setup({ diffFails: true });
    expect(await flow.run()).toBe('blocked');
    expect(importFn).not.toHaveBeenCalled();
    expect(JSON.stringify(flow.problems())).toContain('not implemented');
  });

  it('the dry run is sent first without If-Match and then the real import with the session ETag', async () => {
    const { flow, importFn } = await setup({ etag: '"1"' });
    expect(await flow.run()).toBe('accepted');
    expect(importFn).toHaveBeenCalledTimes(2);
    const [dryText, dryOptions] = importFn.mock.calls[0];
    expect(dryText).toContain('"Alpha"');
    expect(dryOptions).toEqual({ dryRun: true });
    expect(importFn.mock.calls[1][1]).toEqual({ ifMatch: '"1"' });
  });

  it('no If-Match header option when the ETag is unknown', async () => {
    const { flow, importFn } = await setup({ etag: null });
    expect(await flow.run()).toBe('accepted');
    expect(importFn.mock.calls[0][1]?.ifMatch).toBeUndefined();
    expect(importFn.mock.calls[1][1]?.ifMatch).toBeUndefined();
  });

  it('a 422 on the dry run opens no dialog, routes issues to controls and reveals the first', async () => {
    const issues: OntologyIssue[] = [
      { severity: 'error', subjectIri: A, message: 'bad label' },
      { severity: 'error', subjectIri: null, message: 'global' },
    ];
    const { flow, session, registry, importFn, dialog } = await setup({ dryRun: rejected(issues) });
    const control = new FormControl('');
    const element = document.createElement('div');
    element.scrollIntoView = vi.fn();
    registry.register(A, control, element);
    expect(await flow.run()).toBe('rejected');
    expect(dialog.open).not.toHaveBeenCalled();
    expect(importFn).toHaveBeenCalledTimes(1);
    expect(control.errors).toEqual({ server: 'bad label' });
    expect(element.scrollIntoView).toHaveBeenCalled();
    expect(messagesOf(flow.problems())).toEqual(['global']);
    expect(session.lastRejection()).toEqual(issues);
    expect(session.dirty()).toBe(true);
  });

  it('unmatched issues stay in the banner and a positioned one is prefixed with line and column', async () => {
    const issues: OntologyIssue[] = [
      { severity: 'error', subjectIri: null, message: 'Unexpected token', line: 3, column: 7 },
      { severity: 'error', subjectIri: null, message: 'expected a dot on line 3', line: 3, column: 9 },
      { severity: 'error', subjectIri: null, message: 'global' },
    ];
    const { flow } = await setup({ dryRun: rejected(issues) });
    expect(await flow.run()).toBe('rejected');
    expect(messagesOf(flow.problems())).toEqual([
      'Line 3, column 7: Unexpected token',
      'expected a dot on line 3',
      'global',
    ]);
  });

  it('a 409 on the real import shows the stale dialog measured against the latest document, then imports with the latest ETag', async () => {
    const { flow, session, importFn, getWithEtag, dialog, diffSource } = await setup({
      etag: '"1"',
      real: [throwError(() => STALE), accepted('"3"')],
      latest: { turtle: LATEST_TTL, etag: '"3"' },
    });
    expect(await flow.run()).toBe('accepted');
    expect(getWithEtag).toHaveBeenCalledTimes(2);
    expect(dialog.open).toHaveBeenCalledTimes(2);
    expect(dialog.open).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({ data: expect.objectContaining({ stale: true, currentVersion: '3' }) }),
    );
    const [latestBase] = diffSource.diff.mock.calls[1] as unknown as [OntologyDocument];
    expect(readClasses(latestBase.store).find((c) => c.iri === A)?.label).toBe('Server');
    expect(importFn).toHaveBeenCalledTimes(3);
    expect(importFn.mock.calls[2][1]).toEqual({ ifMatch: '"3"' });
    expect(session.etag()).toBe('"3"');
    expect(session.importRevision()).toBe(1);
  });

  it('a second 409 is blocked with the banner text', async () => {
    const { flow, getWithEtag, importFn } = await setup({
      real: [throwError(() => STALE), throwError(() => STALE)],
      latest: { turtle: LATEST_TTL, etag: '"3"' },
    });
    expect(await flow.run()).toBe('blocked');
    expect(getWithEtag).toHaveBeenCalledTimes(2);
    expect(importFn).toHaveBeenCalledTimes(3);
    expect(messagesOf(flow.problems())).toEqual([STALE_AGAIN]);
  });

  it('accepted rebases the session and stores the ETag', async () => {
    const { flow, session } = await setup({ real: [accepted('"2"')] });
    expect(await flow.run()).toBe('accepted');
    expect(session.etag()).toBe('"2"');
    expect(session.importRevision()).toBe(1);
    expect(session.dirty()).toBe(false);
    expect(flow.problems()).toBeNull();
  });

  it('a transport failure is blocked with the ApiError', async () => {
    const error = { status: 500, kind: 'spring-default', title: 'Boom', issues: [] };
    const { flow, session } = await setup({ real: [throwError(() => error)] });
    expect(await flow.run()).toBe('blocked');
    expect(flow.problems()).toBe(error);
    expect(session.dirty()).toBe(true);
  });

  it('the guard still blocks text that does not parse', async () => {
    const { flow, session, importFn, dialog } = await setup();
    vi.spyOn(session, 'prepareImport').mockResolvedValue({ ok: false, error: 'Unexpected token' });
    expect(await flow.run()).toBe('blocked');
    expect(importFn).not.toHaveBeenCalled();
    expect(dialog.open).not.toHaveBeenCalled();
    expect(messagesOf(flow.problems())).toEqual(['Unexpected token']);
  });

  it('positioned lists only issues with a line', async () => {
    const issues: OntologyIssue[] = [
      { severity: 'error', subjectIri: A, message: 'bad label', line: 2, column: 1 },
      { severity: 'error', subjectIri: null, message: 'global' },
    ];
    const { flow } = await setup({ dryRun: rejected(issues) });
    await flow.run();
    expect(flow.positioned()).toEqual([issues[0]]);
  });

  it('clears the previous problems when it starts again', async () => {
    const { flow } = await setup({ confirm: false });
    await flow.run();
    expect(flow.problems()).toBeNull();
  });
});
