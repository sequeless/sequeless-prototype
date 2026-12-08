/*
 * Contract [ONT-SHARED-CONTROLS]: SqHowMany writes a field's cardinality through typeEditing; SqFieldSettings writes the
 * label, the flags and the order, shows what a field does for people, and registers its label control with the
 * ControlRegistry so a server error for the field's IRI lands on it; SqCardPreview draws a type's sample card.
 */
import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OntologyClient } from '@sequeless/core-api';
import type { OntologyIssue } from '@sequeless/core-api';
import { readProperties } from '@sequeless/rdf';
import { of } from 'rxjs';

import { ControlRegistry } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';
import { FIXTURE_TTL, SCORE, TASK, TITLE } from '../testing/fixture';
import { typeEditing } from './hints';
import { SqCardPreview, SqFieldSettings, SqHowMany } from './field-controls';

/** The fixture with a functional score and a hidden total. */
const TTL = `${FIXTURE_TTL}
ex:score a owl:FunctionalProperty .
ex:total sq:hidden true .
`;

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      OntologySession,
      ControlRegistry,
      { provide: OntologyClient, useValue: { load: () => of(TTL), getWithEtag: () => of({ turtle: TTL, etag: null }) } },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  return session;
}

const labelOf = (session: OntologySession, iri: string) => readProperties(session.store()!).find((p) => p.iri === iri)?.label;

@Component({
  imports: [SqHowMany],
  template: `<sq-how-many [row]="row()" [edit]="edit" [compact]="compact()" />`,
})
class HowManyHost {
  readonly edit = typeEditing(() => TASK);
  readonly iri = signal(TITLE);
  readonly compact = signal(false);
  readonly row = computed(() => this.edit.rows().find((r) => r.view.iri === this.iri())!);
}

@Component({
  imports: [SqFieldSettings],
  template: `<sq-field-settings [row]="row()" [edit]="edit" />`,
})
class SettingsHost {
  readonly edit = typeEditing(() => TASK);
  readonly iri = signal(TITLE);
  readonly row = computed(() => this.edit.rows().find((r) => r.view.iri === this.iri())!);
}

@Component({
  imports: [SqCardPreview],
  template: `<sq-card-preview [card]="edit.card()" />`,
})
class CardHost {
  readonly edit = typeEditing(() => TASK);
}

function query<T extends Element>(fixture: { nativeElement: HTMLElement }, selector: string): T {
  const found = (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
  if (!found) {
    throw new Error(`no element ${selector}`);
  }
  return found;
}

describe('shared field controls', () => {
  afterEach(() => TestBed.resetTestingModule());

  describe('SqHowMany', () => {
    it('how many: choosing a preset writes the cardinality', async () => {
      await setup();
      const fixture = TestBed.createComponent(HowManyHost);
      fixture.detectChanges();
      const select = query<HTMLSelectElement>(fixture, 'select[data-cardinality]');
      expect(select.value).toBe('1..many');
      select.value = '0..1';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(fixture.componentInstance.edit.rows().find((r) => r.name === 'title')?.range).toBe('0..1');
    });

    it('custom range rejects a maximum below the minimum and writes nothing', async () => {
      const session = await setup();
      const fixture = TestBed.createComponent(HowManyHost);
      fixture.detectChanges();
      const select = query<HTMLSelectElement>(fixture, 'select[data-cardinality]');
      select.value = 'custom';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const min = query<HTMLInputElement>(fixture, 'input[data-min]');
      const max = query<HTMLInputElement>(fixture, 'input[data-max]');
      min.value = '3';
      max.value = '2';
      max.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(query(fixture, '[data-field-error]').textContent).toContain('The maximum must be at least 3');
      expect(session.canUndo()).toBe(false);
      expect(fixture.componentInstance.edit.rows().find((r) => r.name === 'title')?.range).toBe('1..many');
    });

    it('functional field disables list presets', async () => {
      await setup();
      const fixture = TestBed.createComponent(HowManyHost);
      fixture.componentInstance.iri.set(SCORE);
      fixture.detectChanges();
      const option = (value: string) => query<HTMLOptionElement>(fixture, `option[value="${value}"]`);
      expect(option('0..many').disabled).toBe(true);
      expect(option('1..many').disabled).toBe(true);
      expect(option('0..1').disabled).toBe(false);
      expect(option('1..1').disabled).toBe(false);
      expect(query(fixture, '.sq-field').textContent).toContain('One value at most');
    });
  });

  describe('SqFieldSettings', () => {
    it('field settings: relabel writes on change and ignores an empty label', async () => {
      const session = await setup();
      const fixture = TestBed.createComponent(SettingsHost);
      fixture.detectChanges();
      const input = query<HTMLInputElement>(fixture, 'input[data-label]');
      expect(input.value).toBe('Title');
      // Typing fires `input` (the form control follows it) and leaving the field fires `change` (the write).
      const type = (text: string) => {
        input.value = text;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('change'));
      };
      type('Heading');
      expect(labelOf(session, TITLE)).toBe('Heading');
      type('  ');
      expect(labelOf(session, TITLE)).toBe('Heading');
    });

    it('readOnly flag is disabled for a derived field', async () => {
      await setup();
      const fixture = TestBed.createComponent(SettingsHost);
      fixture.detectChanges();
      expect(query<HTMLInputElement>(fixture, 'input[data-flag="readOnly"]').disabled).toBe(false);
      fixture.componentInstance.iri.set(SCORE);
      fixture.detectChanges();
      expect(query<HTMLInputElement>(fixture, 'input[data-flag="readOnly"]').disabled).toBe(true);
    });

    it('registers the label control with the registry and shows a server error', async () => {
      await setup();
      const registry = TestBed.inject(ControlRegistry);
      const fixture = TestBed.createComponent(SettingsHost);
      fixture.detectChanges();
      const issue: OntologyIssue = { severity: 'error', subjectIri: TITLE, message: 'The label is taken' };
      expect(registry.routeIssues([issue]).unmatched).toEqual([]);
      fixture.detectChanges();
      const error = query(fixture, '[data-field-error]');
      expect(error.textContent).toContain('The label is taken');
      expect(error.getAttribute('role')).toBe('alert');
      const input = query(fixture, 'input[data-label]');
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toContain(error.id);
    });

    it('unregisters on destroy', async () => {
      await setup();
      const registry = TestBed.inject(ControlRegistry);
      const fixture = TestBed.createComponent(SettingsHost);
      fixture.detectChanges();
      fixture.destroy();
      const issue: OntologyIssue = { severity: 'error', subjectIri: TITLE, message: 'Gone' };
      expect(registry.routeIssues([issue]).unmatched).toEqual([issue]);
    });

    it('unregisters the old field when the row changes', async () => {
      await setup();
      const registry = TestBed.inject(ControlRegistry);
      const fixture = TestBed.createComponent(SettingsHost);
      fixture.detectChanges();
      fixture.componentInstance.iri.set(SCORE);
      fixture.detectChanges();
      const oldIssue: OntologyIssue = { severity: 'error', subjectIri: TITLE, message: 'Old field' };
      expect(registry.routeIssues([oldIssue]).unmatched).toEqual([oldIssue]);
      const newIssue: OntologyIssue = { severity: 'error', subjectIri: SCORE, message: 'New field' };
      const routed = registry.routeIssues([newIssue]);
      expect(routed.unmatched).toEqual([]);
      expect(routed.matchedFirst).not.toBeNull();
    });

    it('keeps a server error through an unrelated edit', async () => {
      await setup();
      const registry = TestBed.inject(ControlRegistry);
      const fixture = TestBed.createComponent(SettingsHost);
      fixture.detectChanges();
      registry.routeIssues([{ severity: 'error', subjectIri: TITLE, message: 'The label is taken' }]);
      fixture.detectChanges();
      expect(query(fixture, '[data-field-error]').textContent).toContain('The label is taken');
      const score = fixture.componentInstance.edit.rows().find((r) => r.name === 'score')!;
      fixture.componentInstance.edit.setFlag(score, 'hidden', true);
      fixture.detectChanges();
      expect(query(fixture, '[data-field-error]').textContent).toContain('The label is taken');
    });
  });

  describe('SqCardPreview', () => {
    it('card preview renders title, lines and hidden names', async () => {
      await setup();
      const fixture = TestBed.createComponent(CardHost);
      fixture.detectChanges();
      const preview = query(fixture, '[data-preview]');
      expect(preview.querySelector('strong')?.textContent).toBe('Example title');
      const lines = [...preview.querySelectorAll('dt')].map((dt) => dt.textContent);
      expect(lines).toEqual(['Score', 'Parent']);
      expect(query(fixture, '.sq-hint').textContent).toContain('Hidden, so not on the card: Total.');
    });
  });
});
