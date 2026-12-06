import { Component, computed, effect, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import {
  FacetBucketResponse,
  FilterClause,
  FilterOperator,
  isRelationshipProperty,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { SqRelationshipPicker } from '@sequeless/ui-kit';

import { facetableProperties, operatorsFor, visibleColumns } from './browse-columns';
import { FilterErrors } from './violation-mapping';

const VALUELESS_OPERATORS: readonly FilterOperator[] = ['isnull', 'notnull'];

/**
 * Facets, active-filter chips, the add-filter form, the range control and the relationship picker for one
 * object type. Presentational: the filters come in as an input and every change leaves through
 * `filtersChange`; it never touches the URL (the browse view owns that).
 */
@Component({
  selector: 'sq-filter-panel',
  imports: [SqRelationshipPicker],
  template: `
    @for (name of facetNames(); track name) {
      <div class="facet" [attr.data-facet]="name">
        <span class="sq-label">{{ name }}</span>
        <div class="sq-pills" role="group" [attr.aria-label]="name">
          @for (bucket of facetBuckets(name); track bucket.value) {
            <button
              type="button"
              class="sq-pill"
              [class.on]="selectedFacetValues(name).includes(bucket.value)"
              [attr.aria-pressed]="selectedFacetValues(name).includes(bucket.value)"
              [attr.data-value]="bucket.value"
              (click)="toggleFacet(name, bucket.value)"
            >
              {{ bucket.value }} <span class="sq-badge">{{ bucket.count }}</span>
            </button>
          }
        </div>
      </div>
    }

    @if (filters().length) {
      <div class="sq-chips active">
        @for (clause of filters(); track $index) {
          <span class="sq-chip" [class.bad]="errors().byIndex.get($index)" [attr.data-filter-index]="$index">
            {{ clause.property }} {{ clause.op }} {{ clause.value }}
            <button type="button" data-remove [attr.aria-label]="'Remove filter ' + clause.property" (click)="removeFilter($index)">×</button>
          </span>
          @if (errors().byIndex.get($index); as message) {
            <span class="sq-error" role="alert">{{ message }}</span>
          }
        }
      </div>
    }

    <details class="sq-card sq-more add">
      <summary>Add a filter <small>any field, any operator, or a range</small></summary>
      <div class="add-filter">
        <label class="sq-field">
          <span>Field</span>
          <select data-add-property [value]="newProperty()" (change)="onPropertyChange(valueOf($event))">
            @for (column of columns(); track column.name) {
              <option [value]="column.name" [selected]="column.name === newProperty()">{{ column.name }}</option>
            }
          </select>
        </label>
        <label class="sq-field">
          <span>Operator</span>
          <select data-add-operator [value]="newOperator()" (change)="onOperatorChange(valueOf($event))">
            @for (op of newOperators(); track op) {
              <option [value]="op" [selected]="op === newOperator()">{{ op }}</option>
            }
          </select>
        </label>
        @if (relationshipProperty(); as property) {
          <sq-relationship-picker [property]="property" [control]="relationshipControl" data-add-relationship />
        } @else {
          <label class="sq-field">
            <span>Value</span>
            <input data-add-value [value]="newValue()" (input)="newValue.set(valueOf($event))" />
          </label>
        }
        <div class="sq-actions">
          <button type="button" class="sq-btn primary" data-add-filter [disabled]="!canAddFilter()" (click)="addCustomFilter()">Add filter</button>
        </div>
        @if (canAddRange()) {
          <div class="sq-field" role="group" aria-label="Range">
            <span class="sq-field-label">Or a range of {{ newProperty() }}</span>
            <span class="sq-field-row">
              <input aria-label="From" placeholder="From" data-range-from [value]="rangeFrom()" (input)="rangeFrom.set(valueOf($event))" />
              <span>to</span>
              <input aria-label="To" placeholder="To" data-range-to [value]="rangeTo()" (input)="rangeTo.set(valueOf($event))" />
              <button type="button" class="sq-btn" data-add-range [disabled]="!canSubmitRange()" (click)="addRange()">Add range</button>
            </span>
          </div>
        }
      </div>
    </details>
  `,
  styles: `
    :host { display: block; min-width: 0; margin-bottom: 12px; }
    .facet { display: grid; gap: 4px; margin-bottom: 12px; }
    .active { margin-bottom: 12px; }
    .sq-chip.bad { border-color: var(--sq-danger); background: var(--sq-danger-container); color: var(--sq-danger); }
    .add { max-width: 560px; }
    .add-filter { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  `,
})
export class SqFilterPanel {
  readonly type = input.required<TypeDetailResponse>();
  readonly filters = input<readonly FilterClause[]>([]);
  readonly facets = input<Record<string, readonly FacetBucketResponse[]>>({});
  readonly errors = input<FilterErrors>({ byIndex: new Map(), unmatched: [] });
  readonly filtersChange = output<readonly FilterClause[]>();

  readonly newProperty = signal('');
  readonly newOperator = signal<FilterOperator>('eq');
  readonly newValue = signal('');
  readonly rangeFrom = signal('');
  readonly rangeTo = signal('');

  readonly columns = computed(() => visibleColumns(this.type()));
  readonly facetNames = computed(() => facetableProperties(this.type()));
  readonly newOperators = computed<readonly FilterOperator[]>(() => {
    const column = this.columns().find((c) => c.name === this.newProperty());
    return column ? operatorsFor(column) : [];
  });
  /** The chosen property when it is a relationship; `in` needs a multi-select picker, so it is shown unbounded. */
  readonly relationshipProperty = computed<RelationshipPropertyResponse | null>(() => {
    const column = this.columns().find((c) => c.name === this.newProperty());
    if (column === undefined || !isRelationshipProperty(column)) {
      return null;
    }
    return this.newOperator() === 'in' ? { ...column, cardinalityMax: null } : column;
  });
  readonly relationshipControl = new FormControl<string[]>([], { nonNullable: true });
  private readonly relationshipValue = toSignal(this.relationshipControl.valueChanges, {
    initialValue: this.relationshipControl.value,
  });
  /** The picker holds a bare id for a single-valued property and an array for a repeatable one. */
  private readonly relationshipIds = computed<readonly string[]>(() => {
    const value: unknown = this.relationshipValue();
    if (Array.isArray(value)) {
      return value as string[];
    }
    return typeof value === 'string' && value.length > 0 ? [value] : [];
  });
  readonly canAddFilter = computed(() => {
    if (VALUELESS_OPERATORS.includes(this.newOperator())) {
      return true;
    }
    return this.relationshipProperty() !== null
      ? this.relationshipIds().length > 0
      : this.newValue().length > 0;
  });
  readonly canAddRange = computed(() => this.newOperators().includes('gte'));
  readonly canSubmitRange = computed(() => this.rangeFrom().length > 0 && this.rangeTo().length > 0);

  constructor() {
    // The add-filter form starts on the first column and that column's first operator.
    effect(() => {
      const first = this.columns()[0];
      if (first && this.newProperty() === '') {
        this.newProperty.set(first.name);
        this.newOperator.set(operatorsFor(first)[0] ?? 'eq');
      }
    });
  }

  facetBuckets(name: string): readonly FacetBucketResponse[] {
    return this.facets()[name] ?? [];
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  onPropertyChange(name: string): void {
    const column = this.columns().find((c) => c.name === name);
    this.newProperty.set(name);
    this.relationshipControl.setValue([]);
    this.newOperator.set(column ? (operatorsFor(column)[0] ?? 'eq') : 'eq');
  }

  onOperatorChange(value: string): void {
    const op = this.newOperators().find((candidate) => candidate === value);
    if (op !== undefined) {
      this.newOperator.set(op);
    }
  }

  selectedFacetValues(name: string): string[] {
    return this.filters()
      .filter((c) => c.property === name && c.op === 'eq')
      .map((c) => String(c.value));
  }

  /** A pill press: adds or drops one value of the facet, then emits as the listbox did. */
  toggleFacet(name: string, value: string): void {
    const now = this.selectedFacetValues(name);
    this.onFacetChange(name, now.includes(value) ? now.filter((v) => v !== value) : [...now, value]);
  }

  /** The listbox is the selection source: the eq clauses for this facet mirror what is selected. */
  onFacetChange(name: string, values: readonly string[]): void {
    const others = this.filters().filter((c) => !(c.property === name && c.op === 'eq'));
    const selected = values.map((value): FilterClause => ({ property: name, op: 'eq', value }));
    this.filtersChange.emit([...others, ...selected]);
  }

  addCustomFilter(): void {
    if (!this.canAddFilter()) {
      return;
    }
    const op = this.newOperator();
    const value = this.newValue();
    if (VALUELESS_OPERATORS.includes(op)) {
      this.addClauses([{ property: this.newProperty(), op }]);
    } else if (this.relationshipProperty() !== null) {
      const ids = this.relationshipIds();
      this.addClauses([{ property: this.newProperty(), op, value: op === 'eq' ? ids[0] : ids.join(',') }]);
      this.relationshipControl.setValue([]);
    } else {
      this.addClauses([{ property: this.newProperty(), op, value }]);
      this.newValue.set('');
    }
  }

  /** A range is one control that emits the gte and lte pair on the same property. */
  addRange(): void {
    const property = this.newProperty();
    this.addClauses([
      { property, op: 'gte', value: this.rangeFrom() },
      { property, op: 'lte', value: this.rangeTo() },
    ]);
    this.rangeFrom.set('');
    this.rangeTo.set('');
  }

  removeFilter(index: number): void {
    this.filtersChange.emit(this.filters().filter((_, i) => i !== index));
  }

  private addClauses(clauses: readonly FilterClause[]): void {
    this.filtersChange.emit([...this.filters(), ...clauses]);
  }
}
