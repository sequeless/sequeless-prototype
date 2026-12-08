import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import type { AbstractControl, ValidationErrors } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { MatDialog } from '@angular/material/dialog';
import type { AttributePropertySpec, Datatype, RelationshipPropertySpec } from '@sequeless/rdf';
import { SqDialog, SqField } from '@sequeless/ui-kit';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';

export interface AddPropertyDialogData {
  kind: 'attribute' | 'relationship';
  typeIri: string;
  targets: readonly { iri: string; label: string }[];
  existingIris: readonly string[];
}

export type AddPropertyResult = AttributePropertySpec | RelationshipPropertySpec;

export const DATATYPES: readonly Datatype[] = [
  'STRING', 'BOOLEAN', 'INTEGER', 'LONG', 'DECIMAL', 'DOUBLE', 'DATE', 'TIME', 'DATE_TIME', 'DURATION', 'ANY_URI',
];

/** The part of an IRI up to and including the last '#' or '/'. */
export function namespaceOf(iri: string): string {
  const cut = Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/'));
  return cut >= 0 ? iri.slice(0, cut + 1) : iri;
}

@Component({
  selector: 'sq-add-property-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqDialog, SqField],
  template: `
    <sq-dialog [title]="'Add ' + data.kind" (dismiss)="ref.close(undefined)">
      <form class="sq-form" [formGroup]="form" novalidate (submit)="$event.preventDefault(); form.valid && add()">
        <sq-field
          label="Name"
          [control]="form.controls.name"
          hint="The name in the API and in Turtle. Letters, digits, _ and -; it cannot be changed later."
        >
          <input data-field="name" formControlName="name" autocomplete="off" autocapitalize="none" spellcheck="false" />
        </sq-field>
        <sq-field label="Label" note="(optional)" hint="The name people see on forms, columns and filters.">
          <input data-field="label" formControlName="label" />
        </sq-field>
        @if (data.kind === 'attribute') {
          <sq-field label="Datatype" hint="What kind of value it holds.">
            <select data-field="datatype" formControlName="datatype">
              @for (datatype of datatypes; track datatype) {
                <option [value]="datatype">{{ datatype }}</option>
              }
            </select>
          </sq-field>
        } @else {
          <sq-field label="Target type" hint="The type of object it points to.">
            <select data-field="target" formControlName="target">
              @for (target of data.targets; track target.iri) {
                <option [value]="target.iri">{{ target.label }}</option>
              }
            </select>
          </sq-field>
        }
        <button type="submit" hidden></button>
      </form>
      <ng-container sqDialogActions>
        <button type="button" class="sq-btn primary" data-action="add" [disabled]="form.invalid" (click)="add()">Add</button>
        <button type="button" class="sq-btn" data-action="cancel" (click)="ref.close(undefined)">Cancel</button>
      </ng-container>
    </sq-dialog>
  `,
})
export class SqAddPropertyDialog {
  protected readonly ref = inject(MatDialogRef<SqAddPropertyDialog, AddPropertyResult>);
  protected readonly data = inject<AddPropertyDialogData>(MAT_DIALOG_DATA);
  protected readonly datatypes = DATATYPES;

  private readonly namespace = namespaceOf(this.data.typeIri);

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Za-z_][A-Za-z0-9_-]*$/), (c) => this.notDuplicate(c)],
    }),
    label: new FormControl('', { nonNullable: true }),
    datatype: new FormControl<Datatype>('STRING', { nonNullable: true }),
    target: new FormControl(this.data.targets[0]?.iri ?? '', { nonNullable: true }),
  });

  private notDuplicate(control: AbstractControl): ValidationErrors | null {
    return this.data.existingIris.includes(this.namespace + control.value) ? { duplicate: true } : null;
  }

  protected add(): void {
    const { name, label, datatype, target } = this.form.getRawValue();
    const common = {
      iri: this.namespace + name,
      domainIri: this.data.typeIri,
      ...(label.trim() !== '' ? { label: label.trim() } : {}),
    };
    this.ref.close(
      this.data.kind === 'attribute'
        ? { ...common, datatype }
        : { ...common, targetTypeIri: target },
    );
  }
}

export function openAddProperty(
  dialog: MatDialog,
  data: AddPropertyDialogData,
): Observable<AddPropertyResult | undefined> {
  return dialog
    .open<SqAddPropertyDialog, AddPropertyDialogData, AddPropertyResult>(SqAddPropertyDialog, {
      data,
      width: '480px',
      maxWidth: '100vw',
    })
    .afterClosed()
    .pipe(map((result) => result ?? undefined));
}
