/**
 * PROTOTYPE, throwaway. Type editor variant A, "Inline guidance": one column, every control carries its own
 * hint, and each property reads back as a plain sentence with the consequences of its current settings.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { SqImportBar } from '../import-result/import-bar';
import { DATATYPE_HELP, FLAGS, HINTS, typeEditing } from './hints';

@Component({
  selector: 'sq-proto-type-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar],
  template: `
    <div class="notice">
      <strong>{{ edit.session.dirty() ? 'You have changes that are not imported yet.' : 'No pending changes.' }}</strong>
      {{ hints['import'].what }} {{ hints['import'].effect }}
      <sq-import-bar />
    </div>

    @if (edit.cls(); as c) {
      <section>
        <h3>Type</h3>
        <label class="field">
          <span>Label</span>
          <input [value]="c.label ?? ''" (change)="edit.relabel(c.iri, $any($event.target).value)" />
          <small>{{ hints['typeLabel'].what }} {{ hints['typeLabel'].effect }}</small>
        </label>
        <p class="facts">
          API name <code>{{ edit.localName(c.iri) }}</code> · IRI <code>{{ c.iri }}</code> ·
          {{ c.abstract ? 'Abstract: no objects of this type can be created, only of its sub-types.' : 'Concrete: objects can be created.' }}
          <em>The name, abstract flag and super-types can only be changed in the Turtle tab today.</em>
        </p>
      </section>

      <section>
        <h3>Properties <small>({{ edit.rows().length }} declared on this type)</small></h3>
        @for (row of edit.rows(); track row.view.iri) {
          <details>
            <summary>
              <strong>{{ row.view.label ?? row.name }}</strong>
              <code>{{ row.name }}</code>
              <span>{{ row.sentence }}</span>
            </summary>
            <div class="body">
              <div>
                <label class="field">
                  <span>Label</span>
                  <input [value]="row.view.label ?? ''" (change)="edit.relabel(row.view.iri, $any($event.target).value)" />
                  <small>{{ hints['label'].what }}</small>
                </label>
                <p class="facts">
                  @if (row.view.kind === 'attribute') {
                    Datatype <code>{{ row.view.datatype }}</code> — {{ datatypes[row.view.datatype] }}
                  } @else {
                    Links to <code>{{ edit.localName(row.view.targetTypeIri) }}</code>.
                  }
                  <em>Fixed after creation: changing it would invalidate stored values.</em>
                </p>
                <label class="toggle">
                  <input type="checkbox" [checked]="row.cardinality.min >= 1" (change)="edit.setRequired(row, $any($event.target).checked)" />
                  <span><b>Required</b> {{ hints['required'].effect }}</span>
                </label>
                <label class="toggle">
                  <input type="checkbox" [checked]="row.cardinality.max !== 1" (change)="edit.setMany(row, $any($event.target).checked)" />
                  <span><b>Allow several values</b> {{ hints['many'].effect }}</span>
                </label>
                @for (flag of flags; track flag) {
                  <label class="toggle" [class.off]="flag === 'facet' && row.cardinality.max !== 1">
                    <input type="checkbox" [checked]="row.view[flag]" [disabled]="flag === 'readOnly' && row.view.derivation !== null" (change)="edit.setFlag(row, flag, $any($event.target).checked)" />
                    <span>
                      <b>{{ hints[flag].title }}</b> {{ hints[flag].what }} {{ hints[flag].effect }}
                      @if (flag === 'facet' && row.cardinality.max !== 1) {
                        <i>Has no effect while several values are allowed.</i>
                      }
                    </span>
                  </label>
                }
              </div>
              <aside>
                <h5>What people will see</h5>
                <ul>
                  @for (line of row.consequences; track line) {
                    <li>{{ line }}</li>
                  }
                </ul>
              </aside>
            </div>
          </details>
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; max-width: 980px; }
    .notice { background: var(--sq-warning-container); border-radius: 10px; padding: 12px 16px; margin-bottom: 16px; font-size: 13px; }
    .notice strong { display: block; }
    section { margin-bottom: 24px; }
    h3 small { font-weight: 400; color: var(--mat-sys-on-surface-variant); }
    .field { display: grid; gap: 4px; max-width: 520px; margin-bottom: 8px; }
    .field span { font-size: 12px; font-weight: 600; }
    .field input { padding: 8px; font-size: 14px; border: 1px solid var(--mat-sys-outline); border-radius: 6px; }
    small, .facts { color: var(--mat-sys-on-surface-variant); font-size: 12px; }
    .facts em { display: block; }
    code { background: var(--mat-sys-surface-container); padding: 1px 4px; border-radius: 4px; font-size: 12px; }
    details { border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; margin-bottom: 8px; }
    details[open] { border-color: var(--mat-sys-primary); }
    summary { padding: 10px 12px; cursor: pointer; display: flex; gap: 10px; align-items: baseline; }
    summary span { color: var(--mat-sys-on-surface-variant); font-size: 12px; margin-left: auto; }
    .body { display: grid; grid-template-columns: 1fr 280px; gap: 24px; padding: 4px 16px 16px; }
    .toggle { display: grid; grid-template-columns: 20px 1fr; gap: 8px; padding: 6px 0; font-size: 13px; border-top: 1px dashed var(--mat-sys-outline-variant); }
    .toggle b { display: block; }
    .toggle span { color: var(--mat-sys-on-surface-variant); }
    .toggle b { color: var(--mat-sys-on-surface); }
    .toggle i { color: var(--mat-sys-error); display: block; }
    aside { background: var(--mat-sys-surface-container-low); border-radius: 8px; padding: 12px; font-size: 12px; align-self: start; }
    aside h5 { margin: 0 0 6px; }
    aside ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    @media (max-width: 900px) {
      .body { grid-template-columns: 1fr; gap: 12px; padding: 4px 12px 12px; }
      summary { flex-wrap: wrap; gap: 4px 10px; }
      summary span { margin-left: 0; flex-basis: 100%; }
      .field { max-width: none; }
      .facts code { word-break: break-all; }
    }
  `,
})
export class ProtoTypeA {
  readonly typeIri = input.required<string>();
  protected readonly edit = typeEditing(() => this.typeIri());
  protected readonly hints = HINTS;
  protected readonly datatypes = DATATYPE_HELP;
  protected readonly flags = FLAGS;
}
