/*
 * Contract [ONT-SERVER-CHECK]: SqServerCheck shows the dry-run answer: the type count and consistency, then each
 * warning with its subject. With `stale` it warns that the server holds a newer version. With neither it renders
 * nothing.
 */
import { TestBed } from '@angular/core/testing';
import type { OntologyImportResponse } from '@sequeless/core-api';

import { SqServerCheck } from './server-check';

const CHECK: OntologyImportResponse = {
  accepted: true,
  typeCount: 4,
  consistent: true,
  issues: [],
  dryRun: true,
};

function render(inputs: {
  check?: OntologyImportResponse | null;
  stale?: boolean;
  currentVersion?: string | number | null;
}): HTMLElement {
  const fixture = TestBed.createComponent(SqServerCheck);
  fixture.componentRef.setInput('check', inputs.check ?? null);
  fixture.componentRef.setInput('stale', inputs.stale ?? false);
  fixture.componentRef.setInput('currentVersion', inputs.currentVersion ?? null);
  fixture.detectChanges();
  return fixture.nativeElement;
}

/** The visible text of an element, with its whitespace collapsed. */
function textOf(element: Element | null): string | undefined {
  return element?.textContent?.replace(/\s+/g, ' ').trim();
}

describe('SqServerCheck', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('success shows type count and consistency', () => {
    const el = render({ check: CHECK });
    expect(textOf(el.querySelector('[data-check] p'))).toBe(
      'The server checked this ontology without changing anything: 4 types, consistent.',
    );
    expect(el.querySelector('[data-warning]')).toBeNull();
  });

  it('warnings list their subjects', () => {
    const el = render({
      check: {
        ...CHECK,
        issues: [
          { severity: 'warning', subjectIri: 'http://ex.org/A', message: 'no label' },
          { severity: 'info', subjectIri: null, message: 'unused prefix' },
        ],
      },
    });
    const warnings = [...el.querySelectorAll('[data-warning]')].map((item) => textOf(item));
    expect(warnings).toEqual(['http://ex.org/A no label', 'No subject unused prefix']);
  });

  it('stale shows the version and the replace warning', () => {
    const el = render({ stale: true, currentVersion: 3 });
    expect(textOf(el.querySelector('[data-stale] p'))).toBe(
      "The ontology changed on the server. Someone imported version 3 after you loaded it. The changes below are measured against that version. Importing replaces the server's ontology with your document, including anything they changed.",
    );
  });

  it('stale without a version says a newer version was imported', () => {
    const el = render({ stale: true });
    expect(textOf(el.querySelector('[data-stale] p'))).toContain('Someone imported a newer version after you loaded it.');
  });

  it('nothing renders without a check', () => {
    const el = render({});
    expect(el.querySelector('.sq-server-check')).toBeNull();
    expect(textOf(el)).toBe('');
  });
});
