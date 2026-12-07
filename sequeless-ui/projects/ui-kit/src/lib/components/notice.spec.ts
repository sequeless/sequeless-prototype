/**
 * Contract under test (notice.ts): `SqNotice` (selector `sq-notice`) takes `kind` (info, attention,
 * success or error; default info), `title` and `summary`. The host carries the class `k-<kind>` and
 * role `alert` for error, `note` otherwise. With `summary` set, the projected text folds behind a
 * "more" button (on phones, by CSS); the button toggles `aria-expanded` and the host `open` class.
 */
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SqNotice, type SqNoticeKind } from './notice';

@Component({
  selector: 'sq-test-host',
  imports: [SqNotice],
  template: `
    <sq-notice [kind]="kind()" [title]="title()" [summary]="summary()">
      The rest of the text
      <button sqNoticeActions type="button">Undo</button>
    </sq-notice>
  `,
})
class TestHost {
  readonly kind = signal<SqNoticeKind>('info');
  readonly title = signal('');
  readonly summary = signal('');
}

function setup(): { fixture: ComponentFixture<TestHost>; host: TestHost } {
  TestBed.configureTestingModule({ imports: [TestHost] });
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return { fixture, host: fixture.componentInstance };
}

function notice(root: HTMLElement): HTMLElement {
  return root.querySelector('sq-notice') as HTMLElement;
}

describe('SqNotice', () => {
  it('renders the title and projected text', () => {
    const { fixture, host } = setup();
    host.title.set('Saved');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('strong')?.textContent?.trim()).toBe('Saved');
    expect(el.querySelector('p')?.textContent).toContain('The rest of the text');
    expect(el.querySelector('sq-notice button')?.textContent?.trim()).toBe('Undo');
  });

  it('sets role alert only for error', () => {
    const { fixture, host } = setup();
    const roles: Record<SqNoticeKind, string> = {
      info: 'note',
      attention: 'note',
      success: 'note',
      error: 'alert',
    };
    for (const kind of Object.keys(roles) as SqNoticeKind[]) {
      host.kind.set(kind);
      fixture.detectChanges();
      expect(notice(fixture.nativeElement).getAttribute('role')).toBe(roles[kind]);
    }
  });

  it('adds the k- class for each kind', () => {
    const { fixture, host } = setup();
    for (const kind of ['info', 'attention', 'success', 'error'] as SqNoticeKind[]) {
      host.kind.set(kind);
      fixture.detectChanges();
      const el = notice(fixture.nativeElement);
      expect(el.classList).toContain(`k-${kind}`);
      expect(el.className.split(' ').filter((c) => c.startsWith('k-'))).toEqual([`k-${kind}`]);
    }
  });

  it('folds the rest behind more when summary is set', () => {
    const { fixture, host } = setup();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('button.more')).toBeNull();
    expect(notice(el).classList).not.toContain('folds');

    host.summary.set('First sentence.');
    fixture.detectChanges();

    expect(el.querySelector('.sum')?.textContent?.trim()).toBe('First sentence.');
    expect(el.querySelector('button.more')).not.toBeNull();
    expect(notice(el).classList).toContain('folds');
  });

  it('more toggles aria-expanded', () => {
    const { fixture, host } = setup();
    host.summary.set('First sentence.');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const more = el.querySelector('button.more') as HTMLButtonElement;
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(notice(el).classList).not.toContain('open');

    more.click();
    fixture.detectChanges();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(notice(el).classList).toContain('open');

    more.click();
    fixture.detectChanges();
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(notice(el).classList).not.toContain('open');
  });
});
