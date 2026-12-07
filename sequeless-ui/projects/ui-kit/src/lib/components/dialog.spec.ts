/**
 * Contract under test (components/dialog.ts): `SqDialog` (selector `sq-dialog`) renders a title, the body and the
 * `[sqDialogActions]` footer, and on a phone a Back button that emits `dismiss` when the dialog is closable.
 * `openConfirm` asks one question through a Material dialog and resolves `true` only for the confirm button.
 */
import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { firstValueFrom } from 'rxjs';
import { ConfirmDialogData, openConfirm, SqDialog } from './dialog';

@Component({
  imports: [SqDialog],
  template: `
    <sq-dialog title="Add field" [closable]="closable" (dismiss)="dismissed = dismissed + 1">
      <p class="content">Body text</p>
      <ng-container sqDialogActions><button type="button" class="sq-btn primary">Save</button></ng-container>
    </sq-dialog>
  `,
})
class Host {
  closable = true;
  dismissed = 0;
}

describe('SqDialog', () => {
  let fixture: ComponentFixture<Host>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host] });
    fixture = TestBed.createComponent(Host);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('renders the title, body and actions slots', () => {
    expect(element.querySelector('strong')?.textContent).toContain('Add field');
    expect(element.querySelector('.body .content')?.textContent).toContain('Body text');
    expect(element.querySelector('footer button')?.textContent).toContain('Save');
  });

  it('Back emits dismiss when closable', () => {
    element.querySelector<HTMLButtonElement>('[data-action="back"]')!.click();

    expect(fixture.componentInstance.dismissed).toBe(1);
  });

  it('no Back when closable is false', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [Host] });
    const closed = TestBed.createComponent(Host);
    closed.componentInstance.closable = false;
    closed.detectChanges();

    expect(closed.nativeElement.querySelector('[data-action="back"]')).toBeNull();
  });
});

@Component({
  imports: [],
  template: '',
})
class Opener {
  readonly dialog = inject(MatDialog);
}

describe('openConfirm', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Opener], providers: [provideNoopAnimations()] });
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.replaceChildren());
  });

  const data: ConfirmDialogData = { title: 'Delete this Task?', message: 'It cannot be undone.', confirm: 'Delete' };

  /** Opens the question, then acts on the one button the test names, once it has rendered in the overlay. */
  async function answer(action: string, dangerous = false): Promise<boolean> {
    const opener = TestBed.createComponent(Opener).componentInstance;
    const result = new Promise<boolean>((resolve) => {
      openConfirm(opener.dialog, { ...data, danger: dangerous }).subscribe(resolve);
    });
    await firstValueFrom(TestBed.inject(MatDialog).openDialogs[0]!.afterOpened());
    TestBed.tick();
    const button = document.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    if (action === 'dismiss') {
      document.querySelector<HTMLButtonElement>('[data-action="back"]')?.click();
    } else {
      button!.click();
    }
    return result;
  }

  it('openConfirm resolves true on confirm', async () => {
    await expect(answer('confirm')).resolves.toBe(true);
  });

  it('resolves false on cancel and on dismissal', async () => {
    await expect(answer('cancel')).resolves.toBe(false);
    await expect(answer('dismiss')).resolves.toBe(false);
  });

  it('danger shows the danger button', async () => {
    const opener = TestBed.createComponent(Opener).componentInstance;
    openConfirm(opener.dialog, { ...data, danger: true }).subscribe();
    await firstValueFrom(TestBed.inject(MatDialog).openDialogs[0]!.afterOpened());
    TestBed.tick();

    expect(document.querySelector('[data-action="confirm"]')?.classList).toContain('danger');
  });

  it('a confirm that is not dangerous is the primary button, not the danger one', async () => {
    const opener = TestBed.createComponent(Opener).componentInstance;
    openConfirm(opener.dialog, data).subscribe();
    await firstValueFrom(TestBed.inject(MatDialog).openDialogs[0]!.afterOpened());
    TestBed.tick();

    const confirm = document.querySelector('[data-action="confirm"]');
    expect(confirm?.classList).toContain('primary');
    expect(confirm?.classList).not.toContain('danger');
  });
});
