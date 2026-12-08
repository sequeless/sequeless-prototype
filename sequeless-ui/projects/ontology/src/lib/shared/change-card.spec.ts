/*
 * Contract [ONT-SHARED-CHANGE-CARD]: SqChangeCard shows the real SqImportBar inside SqChangeCardFrame. The frame is
 * dirty while the session has edits that are not imported, and clean again after undo.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { OntologyClient } from '@sequeless/core-api';
import { relabel } from '@sequeless/rdf';
import { of } from 'rxjs';

import { ImportFlow } from '../import-result/import-flow';
import { OntologySession } from '../session/ontology-session';
import { FIXTURE_TTL, TASK } from '../testing/fixture';
import { SqChangeCard } from './change-card';

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      OntologySession,
      {
        provide: OntologyClient,
        useValue: { load: () => of(FIXTURE_TTL), getWithEtag: () => of({ turtle: FIXTURE_TTL, etag: null }) },
      },
      { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  const fixture = TestBed.createComponent(SqChangeCard);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const frame = el.querySelector('sq-change-card-frame') as HTMLElement;
  return { session, fixture, el, frame };
}

describe('SqChangeCard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shows the import bar inside the frame', async () => {
    const { frame } = await setup();
    expect(frame.querySelector('sq-import-bar [data-action="import"]')).not.toBeNull();
    expect(frame.querySelector('[data-action="undo"]')).not.toBeNull();
  });

  it('marks the frame dirty after an edit and clean after undo', async () => {
    const { session, fixture, el, frame } = await setup();
    expect(frame.classList).not.toContain('dirty');
    expect(el.querySelector('[data-change-status]')?.textContent).toContain('No pending changes');

    session.apply(relabel(session.store()!, TASK, 'Work'));
    fixture.detectChanges();
    expect(frame.classList).toContain('dirty');
    expect(el.querySelector('[data-change-status]')?.textContent).toContain('Changes not imported yet');

    session.undo();
    fixture.detectChanges();
    expect(frame.classList).not.toContain('dirty');
  });
});
