/**
 * PROTOTYPE, throwaway. Type editor variant B, "Settings table + explain panel": a dense table of every
 * property and its switches on the left, and a help panel on the right that follows the focused control
 * and shows what it means, what users will see, and the Turtle it writes.
 */
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { SqImportBar } from '../import-result/import-bar';
import { DATATYPE_HELP, FLAGS, HINTS, typeEditing } from './hints';

@Component({
  selector: 'sq-proto-type-b',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar],
  host: { '(focusin)': 'focus($event)', '(mouseover)': 'focus($event)' },
  template: `
    <div class="main">
      @if (edit.cls(); as c) {
        <header>
          <input class="title" data-hint="typeLabel" [attr.data-iri]="c.iri" [value]="c.label ?? ''" (change)="edit.relabel(c.iri, $any($event.target).value)" />
          <code>{{ edit.localName(c.iri) }}</code>
          <span class="pending" data-hint="import" [class.dirty]="edit.session.dirty()">
            {{ edit.session.dirty() ? 'Unsaved changes' : 'In sync with the server' }}
          </span>
        </header>
        <div data-hint="import"><sq-import-bar /></div>
        <table>
          <thead>
            <tr>
              <th>Label</th>
              <th>Kind</th>
              <th data-hint="required" title="Required">Req.</th>
              <th data-hint="many" title="Allow several values">Many</th>
              @for (flag of flags; track flag) {
                <th [attr.data-hint]="flag">{{ hints[flag].title }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of edit.rows(); track row.view.iri) {
              <tr [class.sel]="iri() === row.view.iri" [attr.data-iri]="row.view.iri">
                <td>
                  <input data-hint="label" [value]="row.view.label ?? ''" (change)="edit.relabel(row.view.iri, $any($event.target).value)" />
                  <code>{{ row.name }}</code>
                </td>
                <td data-hint="kind">{{ row.view.kind === 'attribute' ? row.view.datatype : '→ ' + edit.localName(row.view.targetTypeIri) }}</td>
                <td data-label="Required"><input type="checkbox" data-hint="required" [checked]="row.cardinality.min >= 1" (change)="edit.setRequired(row, $any($event.target).checked)" /></td>
                <td data-label="Several values"><input type="checkbox" data-hint="many" [checked]="row.cardinality.max !== 1" (change)="edit.setMany(row, $any($event.target).checked)" /></td>
                @for (flag of flags; track flag) {
                  <td [attr.data-label]="hints[flag].title" [class.moot]="flag === 'facet' && row.cardinality.max !== 1">
                    <input type="checkbox" [attr.data-hint]="flag" [checked]="row.view[flag]" [disabled]="flag === 'readOnly' && row.view.derivation !== null" (change)="edit.setFlag(row, flag, $any($event.target).checked)" />
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
        <p class="legend">Hover or tab to a control to see what it does. A shaded cell is a switch that has no effect with the row's other settings.</p>
      }
    </div>
    <aside [class.empty]="!key() && !iri()">
      <button type="button" class="close" aria-label="Close help" (click)="key.set(''); iri.set('')">×</button>
      @if (hint(); as h) {
        <h4>{{ h.title }}</h4>
        <p>{{ h.what }}</p>
        <h5>What changes</h5>
        <p>{{ h.effect }}</p>
        <h5>What it writes</h5>
        <pre>{{ h.turtle }}</pre>
      } @else {
        <h4>Help</h4>
        <p>Hover or tab to any control. This panel explains it in plain words before you change it.</p>
      }
      @if (row(); as r) {
        <h5>{{ r.view.label ?? r.name }}: what people will see</h5>
        <ul>
          @for (line of r.consequences; track line) {
            <li>{{ line }}</li>
          }
        </ul>
        @if (r.view.kind === 'attribute') {
          <p class="dt">{{ datatypes[r.view.datatype] }}</p>
        }
        <h5>Current Turtle</h5>
        <pre>{{ edit.turtleOf(r.view.iri) }}</pre>
      }
    </aside>
  `,
  styles: `
    :host { display: grid; grid-template-columns: 1fr 340px; gap: 24px; align-items: start; }
    header { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
    .title { font-size: 22px; border: 0; border-bottom: 1px dashed var(--mat-sys-outline); background: transparent; padding: 4px 0; width: 260px; }
    .pending { margin-left: auto; font-size: 12px; padding: 3px 10px; border-radius: 999px; background: var(--mat-sys-surface-container); }
    .pending.dirty { background: var(--sq-warning-container); color: var(--sq-warning); }
    code { font-size: 11px; color: var(--mat-sys-on-surface-variant); }
    table { border-collapse: collapse; width: 100%; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--mat-sys-on-surface-variant); padding: 6px; border-bottom: 2px solid var(--mat-sys-outline-variant); cursor: help; }
    td { padding: 4px 6px; border-bottom: 1px solid var(--mat-sys-outline-variant); }
    td:first-child { display: flex; flex-direction: column; }
    td:first-child input { border: 1px solid transparent; background: transparent; font-size: 14px; padding: 3px; }
    td:first-child input:focus { border-color: var(--mat-sys-primary); outline: 0; }
    tr.sel { background: var(--mat-sys-secondary-container); }
    td.moot { background: repeating-linear-gradient(45deg, transparent 0 4px, var(--mat-sys-surface-container) 4px 8px); }
    .legend { font-size: 12px; color: var(--mat-sys-on-surface-variant); }
    aside { position: sticky; top: 8px; background: var(--mat-sys-surface-container-low); border-left: 3px solid var(--mat-sys-primary); border-radius: 0 10px 10px 0; padding: 14px 16px; font-size: 13px; min-height: 320px; }
    aside h4 { margin: 0 0 6px; font-size: 16px; }
    aside h5 { margin: 14px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--mat-sys-on-surface-variant); }
    aside p { margin: 0; }
    aside ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 3px; font-size: 12px; }
    pre { background: var(--sq-code-bg); color: var(--sq-code-fg); padding: 8px; border-radius: 6px; font-size: 11px; white-space: pre-wrap; word-break: break-word; margin: 0; }
    .dt { font-size: 12px; margin-top: 6px !important; color: var(--mat-sys-on-surface-variant); }
    .close { display: none; }
    @media (max-width: 900px) {
      :host { display: block; padding-bottom: 42vh; }
      header { flex-wrap: wrap; }
      .title { width: 100%; }
      thead, .legend { display: none; }
      table, tbody { display: block; }
      tbody tr { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; padding: 10px; margin-bottom: 8px; border: 1px solid var(--mat-sys-outline-variant); border-radius: 10px; }
      td { border: 0; padding: 0; display: flex; align-items: center; gap: 6px; font-size: 13px; }
      td:first-child { flex-basis: 100%; align-items: stretch; }
      td:first-child input { font-weight: 600; }
      td:nth-child(2) { flex-basis: 100%; font-size: 12px; color: var(--mat-sys-on-surface-variant); }
      td[data-label]::after { content: attr(data-label); }
      td.moot { background: none; opacity: 0.45; }
      aside { position: fixed; left: 8px; right: 8px; bottom: 84px; top: auto; z-index: 20; min-height: 0; max-height: 36vh; overflow: auto; border-left: 0; border-top: 3px solid var(--mat-sys-primary); border-radius: 12px; box-shadow: var(--sq-shadow-2); background: var(--sq-paper-0); }
      aside.empty { display: none; }
      .close { display: block; position: sticky; top: 0; float: right; border: 0; background: none; font-size: 20px; }
    }
  `,
})
export class ProtoTypeB {
  readonly typeIri = input.required<string>();
  protected readonly edit = typeEditing(() => this.typeIri());
  protected readonly hints = HINTS;
  protected readonly datatypes = DATATYPE_HELP;
  protected readonly flags = FLAGS;

  protected readonly key = signal('');
  protected readonly iri = signal('');
  protected readonly hint = computed(() => HINTS[this.key()] ?? null);
  protected readonly row = computed(() => this.edit.rows().find((r) => r.view.iri === this.iri()) ?? null);

  protected focus(event: Event): void {
    const target = event.target as HTMLElement;
    const key = target.closest<HTMLElement>('[data-hint]')?.dataset['hint'];
    const iri = target.closest<HTMLElement>('[data-iri]')?.dataset['iri'];
    if (key) {
      this.key.set(key);
    }
    if (iri) {
      this.iri.set(iri);
    }
  }
}
