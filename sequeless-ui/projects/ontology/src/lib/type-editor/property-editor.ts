import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  OnInit,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { readCardinality } from '@sequeless/rdf';
import type { PropertyView, QuadDelta } from '@sequeless/rdf';
import { SqField } from '@sequeless/ui-kit';

import { ControlRegistry } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';
import { diffPropertyForm, propertyFormValue, propertyToForm } from './property-form';
import type { PropertyForm } from './property-form';
import type { PropertyFormValue } from './property-form';

/** Edits one property: label, cardinality and derivation. Datatype and display hints are shown, not edited. */
@Component({
  selector: 'sq-property-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqField],
  template: `
    <section class="sq-card">
      <h3 class="sq-h3">{{ property().label || property().iri }} <small>{{ property().kind === 'attribute' ? attributeDatatype() : 'relationship to ' + relationshipTarget() }}</small></h3>
      <form [formGroup]="form" class="sq-form sq-property-editor" novalidate (change)="commit()" (submit)="$event.preventDefault()">
        <sq-field label="Label" [control]="form.controls.label">
          <input data-field="label" formControlName="label" />
        </sq-field>
        <sq-field label="How many values" [group]="true" [error]="form.errors?.['maxBelowMin'] ? 'Max must be at least min.' : ''" hint="Min 0 is optional, 1 is required. Leave max empty for a list with no limit.">
          <span class="sq-field-row range">
            <input type="number" min="0" inputmode="numeric" aria-label="Min" placeholder="Min" data-field="min" formControlName="min" />
            <span>to</span>
            <input type="number" min="0" inputmode="numeric" aria-label="Max" placeholder="Max (no limit)" data-field="max" formControlName="max" />
          </span>
        </sq-field>
        <sq-field label="Derivation" hint="Whether the server works the value out itself.">
          <select data-field="derivationKind" formControlName="derivationKind">
            <option value="none">None</option>
            <option value="plugin">Plugin</option>
            @if (property().derivation?.kind === 'rollup') {
              <option value="rollup">Rollup (clear only)</option>
            }
          </select>
        </sq-field>
        @if (form.controls.derivationKind.value === 'plugin') {
          <sq-field label="Plugin name" [control]="form.controls.pluginName">
            <input data-field="pluginName" formControlName="pluginName" />
          </sq-field>
        }
      </form>
      <dl class="sq-kv sq-property-facts">
        <div>
          <dt>Kind</dt>
          <dd>{{ property().kind === 'attribute' ? attributeDatatype() : 'relationship to ' + relationshipTarget() }}</dd>
        </div>
        <div>
          <dt>Display</dt>
          <dd>{{ hints() }}</dd>
        </div>
      </dl>
    </section>
  `,
  styles: `
    :host { display: block; margin-bottom: 12px; }
    .sq-h3 { margin-bottom: 12px; overflow-wrap: anywhere; }
    .sq-kv { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--sq-line); }
    .range > span { color: var(--sq-ink-500); font-size: var(--sq-text-sm); }
  `,
})
export class SqPropertyEditor implements OnInit {
  readonly property = input.required<PropertyView>();

  private readonly session = inject(OntologySession);
  private readonly registry = inject(ControlRegistry);

  protected form!: PropertyForm;

  private readonly destroyRef = inject(DestroyRef);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => {
      this.session.revision();
      const p = this.property();
      const store = this.session.store();
      if (store && this.form) {
        this.form.reset(propertyFormValue(p, readCardinality(store, p.domainIri, p.iri)));
      }
    });
  }

  ngOnInit(): void {
    const p = this.property();
    const store = this.session.store();
    this.form = propertyToForm(p, store ? readCardinality(store, p.domainIri, p.iri) : { min: 0, max: null });
    const label = this.form.controls.label;
    this.registry.register(p.iri, label, this.element);
    this.destroyRef.onDestroy(() => this.registry.unregister(label));
  }

  protected attributeDatatype(): string {
    const p = this.property();
    return p.kind === 'attribute' ? p.datatype : '';
  }

  protected relationshipTarget(): string {
    const p = this.property();
    return p.kind === 'relationship' ? p.targetTypeIri : '';
  }

  protected hints(): string {
    const p = this.property();
    const flags = (
      [
        ['facet', p.facet],
        ['indexed', p.indexed],
        ['searchable', p.searchable],
        ['hidden', p.hidden],
        ['read-only', p.readOnly],
      ] as const
    )
      .filter(([, on]) => on)
      .map(([name]) => name);
    if (p.group) {
      flags.unshift(`group ${p.group}` as never);
    }
    return flags.length > 0 ? flags.join(', ') : 'none';
  }

  protected commit(): void {
    const store = this.session.store();
    if (!store || this.form.invalid) {
      return;
    }
    const p = this.property();
    const cardinality = readCardinality(store, p.domainIri, p.iri);
    const deltas = diffPropertyForm(store, p, cardinality, this.form.getRawValue() as PropertyFormValue);
    if (deltas.length === 0) {
      return;
    }
    const merged: QuadDelta = {
      added: deltas.flatMap((d) => d.added),
      removed: deltas.flatMap((d) => d.removed),
    };
    this.session.apply(merged);
  }
}
