import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { addAttributeProperty, addRelationshipProperty, readClasses, readProperties } from '@sequeless/rdf';
import type { AttributePropertySpec, RelationshipPropertySpec } from '@sequeless/rdf';
import { firstValueFrom } from 'rxjs';

import { OntologySession } from '../session/ontology-session';
import { openAddProperty } from './add-property-dialog';
import { SqPropertyEditor } from './property-editor';

/** The properties declared on a type, one editor each, plus the actions that add new ones. */
@Component({
  selector: 'sq-property-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqPropertyEditor],
  template: `
    <h3 class="sq-h2">Fields <small>{{ properties().length }}</small></h3>
    @for (property of properties(); track property.iri) {
      <sq-property-editor [property]="property" />
    } @empty {
      <p class="sq-empty"><strong>No fields of its own yet.</strong>Add an attribute for a value, or a relationship for a link to another object.</p>
    }
    <div class="sq-actions sq-property-actions">
      <button type="button" class="sq-btn" data-action="add-attribute" (click)="add('attribute')">+ Add attribute</button>
      <button type="button" class="sq-btn" data-action="add-relationship" (click)="add('relationship')">+ Add relationship</button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .sq-h2 { margin: 0 0 8px; }
    .sq-actions { margin-top: 12px; }
  `,
})
export class SqPropertyList {
  readonly typeIri = input.required<string>();

  private readonly session = inject(OntologySession);
  private readonly dialog = inject(MatDialog);

  protected readonly properties = computed(() => {
    this.session.revision();
    const store = this.session.store();
    return store ? readProperties(store).filter((p) => p.domainIri === this.typeIri()) : [];
  });

  protected async add(kind: 'attribute' | 'relationship'): Promise<void> {
    const store = this.session.store();
    if (!store) {
      return;
    }
    const result = await firstValueFrom(
      openAddProperty(this.dialog, {
        kind,
        typeIri: this.typeIri(),
        targets: readClasses(store).map((c) => ({ iri: c.iri, label: c.label ?? c.iri })),
        existingIris: readProperties(store).map((p) => p.iri),
      }),
    );
    if (!result) {
      return;
    }
    this.session.apply(
      kind === 'attribute'
        ? addAttributeProperty(store, result as AttributePropertySpec)
        : addRelationshipProperty(store, result as RelationshipPropertySpec),
    );
  }
}
