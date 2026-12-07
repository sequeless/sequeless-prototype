import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  isRelationshipProperty,
  ObjectsClient,
  queryCapabilities,
  type Datatype,
  type FacetBucketResponse,
  type FilterClause,
  type FilterOperator,
  type PropertyResponse,
  type RangeResponse,
  type RelationshipPropertyResponse,
  type SuggestionItemResponse,
} from '@sequeless/core-api';
import { SqRelationshipPicker } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { readable } from './browse-text';

const SUGGESTION_DELAY_MS = 250;
const SUGGESTION_LIMIT = 10;

/** The control a property gets in the Filters menu, chosen from its facet flag, relationship and operators. */
type Control = 'buckets' | 'picker' | 'range' | 'boolean' | 'contains' | 'eq';

/**
 * The Filters menu of the results page. Every property the API reports as filterable is offered, with the control
 * its operators allow: facet buckets, a relationship picker, two bounds for an ordered value, Yes or No, a
 * contains box, or equality. Each change is a list of clauses; the page puts it in the URL.
 */
@Component({
  selector: 'sq-browse-filters',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqRelationshipPicker],
  template: `
    <details class="sq-menu" (toggle)="onToggle($event)">
      <summary>Filters{{ filters().length ? ' · ' + filters().length : '' }}</summary>
      <div class="sq-pop rail">
        @for (p of offered(); track p.name) {
          <section>
            <h4>
              {{ p.label }}
              @if (clausesOf(p.name).length) {
                <button type="button" class="sq-btn quiet sm" (click)="clear(p.name)">clear</button>
              }
            </h4>
            @switch (controlOf(p)) {
              @case ('buckets') {
                @for (b of buckets(p.name); track b.key) {
                  <label class="bucket">
                    <input type="checkbox" [checked]="b.on" (change)="toggle(p.name, b.key)" />
                    <span>{{ b.text }}</span>
                    <span class="meter"><i [style.width.%]="b.share"></i></span>
                    <small>{{ b.count }}</small>
                  </label>
                }
              }
              @case ('picker') {
                @if (single(p); as relationship) {
                  <sq-relationship-picker [property]="relationship" [control]="pickerControl(p)" />
                }
              }
              @case ('range') {
                <div class="pair">
                  <input
                    [type]="rangeType(p)"
                    [attr.aria-label]="p.label + ' from'"
                    [placeholder]="rangeHint(p.name, 'min')"
                    [value]="valueOf(p.name, 'gte')"
                    (change)="setValue(p.name, 'gte', $any($event.target).value)"
                  />
                  <span>to</span>
                  <input
                    [type]="rangeType(p)"
                    [attr.aria-label]="p.label + ' to'"
                    [placeholder]="rangeHint(p.name, 'max')"
                    [value]="valueOf(p.name, 'lte')"
                    (change)="setValue(p.name, 'lte', $any($event.target).value)"
                  />
                </div>
              }
              @case ('boolean') {
                <select [attr.aria-label]="p.label" (change)="setValue(p.name, 'eq', $any($event.target).value)">
                  <option value="">Either</option>
                  <option value="true" [selected]="valueOf(p.name, 'eq') === 'true'">Yes</option>
                  <option value="false" [selected]="valueOf(p.name, 'eq') === 'false'">No</option>
                </select>
              }
              @case ('contains') {
                <input
                  type="text"
                  placeholder="contains…"
                  [attr.aria-label]="p.label"
                  [attr.list]="'suggest-' + p.name"
                  [value]="valueOf(p.name, 'contains')"
                  (input)="suggest(p.name, $any($event.target).value)"
                  (change)="setValue(p.name, 'contains', $any($event.target).value)"
                />
                <datalist [id]="'suggest-' + p.name">
                  @for (item of suggestions(p.name); track item.value) {
                    <option [value]="item.value">{{ item.label ?? '' }}</option>
                  }
                </datalist>
                @if (approximate(p.name)) {
                  <p class="sq-hint">Suggestions come from the first 200 rows.</p>
                }
              }
              @default {
                <input
                  type="text"
                  [attr.aria-label]="p.label"
                  [value]="valueOf(p.name, 'eq')"
                  (change)="setValue(p.name, 'eq', $any($event.target).value)"
                />
              }
            }
          </section>
        }
      </div>
    </details>
  `,
})
export class SqBrowseFilters {
  /** The type whose range and suggestions are asked for. */
  readonly type = input.required<string>();
  /** Every property of the type, including the pseudo properties the page adds. Non-filterable ones are not offered. */
  readonly properties = input<readonly PropertyResponse[]>([]);
  readonly facets = input<Readonly<Record<string, readonly FacetBucketResponse[]>>>({});
  readonly filters = input<readonly FilterClause[]>([]);
  /** The whole list of clauses after a change. */
  readonly filtersChange = output<readonly FilterClause[]>();

  private readonly objects = inject(ObjectsClient);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // A picker shows the object the filters hold, so a clear or a Back restores its empty state.
    effect(() => {
      this.filters();
      untracked(() => this.syncPickers());
    });
  }

  protected readonly offered = computed(() => this.properties().filter((p) => filterableOf(p)));
  private readonly ranges = signal<Readonly<Record<string, RangeResponse>>>({});
  private readonly suggested = signal<Readonly<Record<string, { items: readonly SuggestionItemResponse[]; approximate: boolean }>>>({});
  private readonly pickers = new Map<string, FormControl<string | null>>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private menuOpened = false;

  /** Asks for the ranges of the ordered properties once the menu is opened. */
  protected onToggle(event: Event): void {
    if (!(event.target instanceof HTMLDetailsElement) || !event.target.open || this.menuOpened) {
      return;
    }
    this.menuOpened = true;
    for (const p of this.offered()) {
      if (this.controlOf(p) === 'range') {
        void firstValueFrom(this.objects.range(this.type(), p.name))
          .then((range) => this.ranges.update((all) => ({ ...all, [p.name]: range })))
          .catch(() => undefined);
      }
    }
  }

  protected controlOf(p: PropertyResponse): Control {
    if (p.facet) {
      return 'buckets';
    }
    if (isRelationshipProperty(p)) {
      return 'picker';
    }
    const operators = operatorsOf(p);
    if (operators.includes('gte')) {
      return 'range';
    }
    if (datatypeOf(p) === 'BOOLEAN') {
      return 'boolean';
    }
    if (operators.includes('contains')) {
      return 'contains';
    }
    return 'eq';
  }

  protected rangeType(p: PropertyResponse): string {
    const datatype = datatypeOf(p);
    if (datatype === 'DATE') {
      return 'date';
    }
    return datatype === 'DATE_TIME' ? 'datetime-local' : 'number';
  }

  protected rangeHint(name: string, end: 'min' | 'max'): string {
    const bound = this.ranges()[name]?.[end];
    return bound ?? (end === 'min' ? 'from' : 'to');
  }

  protected approximate(name: string): boolean {
    return this.suggested()[name]?.approximate ?? false;
  }

  protected suggestions(name: string): readonly SuggestionItemResponse[] {
    return this.suggested()[name]?.items ?? [];
  }

  /** Asks for the values that start with the text, after a short pause in typing. */
  protected suggest(name: string, text: string): void {
    clearTimeout(this.timers.get(name));
    this.timers.set(
      name,
      setTimeout(() => {
        void firstValueFrom(this.objects.suggestions(this.type(), name, { q: text, limit: SUGGESTION_LIMIT }))
          .then((result) =>
            this.suggested.update((all) => ({
              ...all,
              [name]: { items: result.items, approximate: result.approximate },
            })),
          )
          .catch(() => undefined);
      }, SUGGESTION_DELAY_MS),
    );
  }

  protected clausesOf(name: string): readonly FilterClause[] {
    return this.filters().filter((c) => c.property === name);
  }

  protected valueOf(name: string, op: FilterOperator): string {
    const clause = this.clausesOf(name).find((c) => c.op === op);
    const value = clause?.value;
    return typeof value === 'string' ? value : '';
  }

  /** The buckets with their checked state, keyed by the id a clause uses (the label-free value when no id). */
  protected buckets(name: string) {
    const selected = new Set(this.selectedKeys(name));
    const list = this.facets()[name] ?? [];
    const max = Math.max(1, ...list.map((b) => b.count));
    return list.map((b) => {
      const key = b.id ?? b.value;
      return {
        key,
        text: b.label ?? readable(b.value),
        count: b.count,
        on: selected.has(key),
        share: (b.count / max) * 100,
      };
    });
  }

  /** Toggles one bucket: one selected id gives eq, several give in, none removes the clause. */
  protected toggle(name: string, key: string): void {
    const selected = new Set(this.selectedKeys(name));
    if (!selected.delete(key)) {
      selected.add(key);
    }
    const values = [...selected];
    const clauses: FilterClause[] =
      values.length === 0
        ? []
        : values.length === 1
          ? [{ property: name, op: 'eq', value: values[0] }]
          : [{ property: name, op: 'in', value: values }];
    this.replace(name, clauses);
  }

  /** A relationship picker that writes one eq clause with the chosen object id. */
  protected pickerControl(p: PropertyResponse): FormControl<string | null> {
    let control = this.pickers.get(p.name);
    if (!control) {
      control = new FormControl<string | null>(this.valueOf(p.name, 'eq') || null);
      control.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((id) => this.setValue(p.name, 'eq', id ?? ''));
      this.pickers.set(p.name, control);
    }
    return control;
  }

  /** A single-valued copy of a relationship, for the picker; null for anything that is not a relationship. */
  protected single(p: PropertyResponse): RelationshipPropertyResponse | null {
    return isRelationshipProperty(p) ? { ...p, cardinalityMax: 1 } : null;
  }

  protected setValue(name: string, op: FilterOperator, value: string): void {
    const others = this.filters().filter((c) => !(c.property === name && c.op === op));
    const next = value.trim() === '' ? others : [...others, { property: name, op, value: value.trim() }];
    this.filtersChange.emit(next);
  }

  protected clear(name: string): void {
    this.replace(name, []);
  }

  /** Writes each picker's value from the clauses, without emitting: the picker shows the filters, it does not change them. */
  private syncPickers(): void {
    for (const [name, control] of this.pickers) {
      const id = this.valueOf(name, 'eq') || null;
      if (control.value !== id) {
        control.setValue(id, { emitEvent: false });
      }
    }
  }

  private selectedKeys(name: string): string[] {
    return this.clausesOf(name).flatMap((c) => (c.op === 'eq' || c.op === 'in' ? [c.value].flat() : [])).filter(
      (v): v is string => typeof v === 'string',
    );
  }

  private replace(name: string, clauses: readonly FilterClause[]): void {
    this.filtersChange.emit([...this.filters().filter((c) => c.property !== name), ...clauses]);
  }
}

/** The datatype of an attribute; undefined for a relationship. */
export function datatypeOf(p: PropertyResponse): Datatype | undefined {
  return p.kind === 'attribute' ? p.datatype : undefined;
}

/** A property the API reports as filterable; the capabilities it derives from the type stand in when absent. */
export function filterableOf(p: PropertyResponse): boolean {
  return p.filterable ?? queryCapabilities(p).filterable;
}

/** The operators a property offers; none when the descriptor does not say, so only equality is offered. */
export function operatorsOf(p: PropertyResponse): readonly FilterOperator[] {
  return p.operators ?? [];
}
