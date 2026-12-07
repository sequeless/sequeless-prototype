/**
 * Contract under test (change-card-frame.ts): `SqChangeCardFrame` (selector `sq-change-card-frame`)
 * takes `dirty`, `pending` and `note`. `strong[data-change-status]` shows `pending` when dirty and
 * "No pending changes" otherwise. The host carries the class `dirty` when dirty. The default slot
 * holds the buttons.
 */
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SqChangeCardFrame } from './change-card-frame';

@Component({
  selector: 'sq-test-host',
  imports: [SqChangeCardFrame],
  template: `
    <sq-change-card-frame [dirty]="dirty()" [pending]="pending()" [note]="note()">
      <button type="button" class="apply">Import</button>
    </sq-change-card-frame>
  `,
})
class TestHost {
  readonly dirty = signal(false);
  readonly pending = signal('Changes not imported yet');
  readonly note = signal('Edits stay here until you import them.');
}

function setup(): { el: HTMLElement; host: TestHost; detect: () => void } {
  TestBed.configureTestingModule({ imports: [TestHost] });
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return {
    el: fixture.nativeElement,
    host: fixture.componentInstance,
    detect: () => fixture.detectChanges(),
  };
}

describe('SqChangeCardFrame', () => {
  it('shows No pending changes when clean', () => {
    const { el } = setup();
    const status = el.querySelector('strong[data-change-status]');
    expect(status?.textContent?.trim()).toBe('No pending changes');
    expect(el.querySelector('sq-change-card-frame')?.classList).not.toContain('dirty');
  });

  it('shows the pending text and the dirty class when dirty', () => {
    const { el, host, detect } = setup();
    host.dirty.set(true);
    host.pending.set('Two changes not imported yet');
    detect();

    expect(el.querySelector('strong[data-change-status]')?.textContent?.trim()).toBe(
      'Two changes not imported yet',
    );
    expect(el.querySelector('sq-change-card-frame')?.classList).toContain('dirty');
  });

  it('projects buttons', () => {
    const { el } = setup();
    expect(el.querySelector('.buttons .apply')?.textContent?.trim()).toBe('Import');
  });
});
