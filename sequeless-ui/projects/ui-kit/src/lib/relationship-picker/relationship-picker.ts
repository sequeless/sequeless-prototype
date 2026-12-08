/**
 * `SqRelationshipPicker` (selector `sq-relationship-picker`) is one relationship field on `sq-field`: the chosen
 * objects as chips, a native search box, and a listbox of the matches for what is typed.
 *
 * Cardinality (via `isRepeatable` in `../util/validators`) decides the shape: a single-valued relationship holds the
 * bare target id string in the `FormControl`; a repeatable one holds a `string[]`. Option labels are resolved with
 * `pickLabel` from `../util/labels`. A chip shows the label of the chosen option, or else the label `lookup.labelFor`
 * gives for the id (asked once per id); until that answer comes, or without a `labelFor`, it shows the id.
 */
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { FormControl } from '@angular/forms';
import { SqField } from '../components/field';
import {
  type BusinessObjectResponse,
  type RelationshipPropertyResponse,
  type TypeDetailResponse,
} from '@sequeless/core-api';
import type { Observable } from 'rxjs';
import { Subscription } from 'rxjs';
import { RELATIONSHIP_LOOKUP, type RelationshipLookup } from './relationship-lookup';
import { pickLabel } from '../util/labels';
import { isRepeatable } from '../util/validators';

interface DebounceTimerHandle {
  id: number;
}

function scheduleTimer(delay: number, fn: () => void): DebounceTimerHandle {
  const id = setTimeout(fn, delay) as unknown as number;
  return { id };
}

function cancelTimer(handle: DebounceTimerHandle | null): void {
  if (handle) {
    clearTimeout(handle.id);
  }
}

@Component({
  selector: 'sq-relationship-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqField],
  template: `
    <sq-field [label]="property().label" [control]="control()" [hint]="hintText()">
      <!-- What is chosen: a chip per object. A repeatable chip has a remove button; a single value has a clear button when it is not required. -->
      @if (isRepeatable() && currentIds().length) {
        <span class="sq-chips">
          @for (id of currentIds(); track id) {
            <span class="sq-chip" [attr.data-id]="id" [attr.data-missing]="isMissing(id) ? '' : null">
              {{ labelForId(id) }}
              <button type="button" data-action="remove-chip" [attr.aria-label]="'Remove ' + labelForId(id)" [disabled]="isDisabled()" (click)="remove(id)">×</button>
            </span>
          }
        </span>
      } @else if (singleId(); as id) {
        <span class="sq-chips">
          <span class="sq-chip" [attr.data-id]="id" [attr.data-missing]="isMissing(id) ? '' : null">
            {{ labelForId(id) }}
            @if (!isRequiredField()) {
              <button type="button" data-action="clear" [attr.aria-label]="'Clear ' + labelForId(id)" [disabled]="isDisabled()" (click)="clear()">×</button>
            }
          </span>
        </span>
      }
      <input
        #searchInput
        type="search"
        autocomplete="off"
        [placeholder]="'Search ' + targetLabel() + '…'"
        [disabled]="isDisabled()"
        [attr.data-field]="property().name"
        (input)="onInput($event)"
      />
    </sq-field>
    <!-- The matches, under the box: choose one. -->
    @if (searched() && !searchResults().length) {
      <p class="sq-hint none" data-no-matches aria-live="polite">Nothing matches. Clear the box to see the first few.</p>
    }
    @if (searchResults().length) {
      <ul class="sq-list results sq-relationship-picker-results" role="listbox" [attr.aria-label]="'Matches for ' + property().label">
        @for (obj of searchResults(); track obj.id) {
          <li role="presentation"><button type="button" role="option" aria-selected="false" [attr.data-option]="obj.id" (click)="select(obj)">{{ optionLabel(obj) }}</button></li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .results { margin-top: 4px; max-height: 264px; overflow-y: auto; }
    .none { margin-top: 4px; }
  `,
})
export class SqRelationshipPicker {
  readonly property = input.required<RelationshipPropertyResponse>();
  readonly control = input.required<FormControl<unknown>>();

  readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('searchInput');

  readonly targetType = signal<TypeDetailResponse | null>(null);
  readonly loadedIri = signal<string | null>(null);
  readonly searchResults = signal<readonly BusinessObjectResponse[]>([]);
  /** A search has come back since the box was last used, so an empty list means no matches. */
  protected readonly searched = signal(false);
  /** Labels of the ids this picker knows: from a chosen option, or from `lookup.labelFor`. */
  private readonly labels = signal<ReadonlyMap<string, string>>(new Map());
  /** Ids that `lookup.labelFor` reported as not found. */
  private readonly missing = signal<ReadonlySet<string>>(new Set());
  /** Ids already asked of `lookup.labelFor`, so each id is asked once. */
  private readonly requested = new Set<string>();

  readonly isRepeatable = computed(() => isRepeatable(this.property()));

  /**
   * Signal that mirrors `control.value`. We subscribe to `control.valueChanges` so that this
   * signal is written whenever the FormControl's value changes, which in turn makes
   * `currentIds` (a computed over this signal) react to `setValue()` calls made from `select()`
   * and `remove()` without Angular's plain `FormControl.value` getter being invalidated.
   */
  private readonly currentValue = signal<unknown>(null);

  /**
   * Whether the control is disabled. `control.disabled` is not a signal, so OnPush would not redraw on
   * `disable()` or `enable()`; this mirrors it on every status change, as `currentValue` mirrors the value.
   */
  protected readonly isDisabled = signal(false);

  readonly currentIds = computed<readonly string[]>(() => {
    const value = this.currentValue();
    return Array.isArray(value) ? (value as readonly string[]) : [];
  });

  /** The one chosen id of a single-valued relationship, to show it; '' when there is none. */
  protected readonly singleId = computed(() => {
    const value = this.currentValue();
    return !this.isRepeatable() && typeof value === 'string' ? value : '';
  });
  protected readonly isRequiredField = computed(() => this.property().cardinalityMin >= 1);
  protected readonly targetLabel = computed(() => this.targetType()?.label ?? 'objects');
  protected readonly hintText = computed(() =>
    this.isRepeatable() ? 'Type to search, then choose. You can choose several.' : 'Type to search, then choose one.',
  );

  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  // Optional: without a lookup the picker renders its chips but cannot search or label options.
  private readonly lookup: RelationshipLookup | null = inject(RELATIONSHIP_LOOKUP, { optional: true });
  private debounce: DebounceTimerHandle | null = null;
  private searchSub: Subscription | null = null;
  private targetTypeSub: Subscription | null = null;
  private valueChangesSub: Subscription | null = null;
  private statusChangesSub: Subscription | null = null;
  private readonly labelSubs = new Subscription();

  constructor() {
    // Load the target type once per iri, to build option/chip labels via pickLabel.
    effect(() => {
      const iri = this.property().targetTypeIri;
      if (this.loadedIri() === iri) {
        return;
      }
      if (this.lookup === null) {
        this.loadedIri.set(iri);
        return;
      }
      const stream: Observable<TypeDetailResponse> = this.lookup.targetType(iri);
      this.targetTypeSub?.unsubscribe();
      this.targetTypeSub = stream.subscribe({
        next: (detail) => {
          this.targetType.set(detail);
          this.loadedIri.set(iri);
        },
        error: () => {
          this.loadedIri.set(iri);
        },
      });
    });

    // Mirror the FormControl's value and its disabled state into signals, so the chip grid and the
    // disabled attributes redraw under OnPush when setValue, remove, disable() or enable() is called.
    effect(() => {
      const control = this.control();
      this.valueChangesSub?.unsubscribe();
      this.statusChangesSub?.unsubscribe();
      this.currentValue.set(control.value);
      this.isDisabled.set(control.disabled);
      this.valueChangesSub = control.valueChanges.subscribe((next) => {
        this.currentValue.set(next);
      });
      this.statusChangesSub = control.statusChanges.subscribe(() => {
        this.isDisabled.set(control.disabled);
      });
    });

    // A value set before any interaction has no label yet: ask for each of its ids once.
    effect(() => {
      const ids = [...this.currentIds(), this.singleId()].filter((id) => id !== '');
      untracked(() => {
        this.askForLabels(ids);
      });
    });

    this.destroyRef.onDestroy(() => {
      this.cancelSearch();
      this.targetTypeSub?.unsubscribe();
      this.targetTypeSub = null;
      this.valueChangesSub?.unsubscribe();
      this.valueChangesSub = null;
      this.statusChangesSub?.unsubscribe();
      this.statusChangesSub = null;
      this.labelSubs.unsubscribe();
    });
  }

  onInput(event: Event): void {
    const el = event.target as HTMLInputElement | null;
    if (!el) {
      return;
    }
    const term = el.value;
    cancelTimer(this.debounce);
    this.debounce = scheduleTimer(300, () => {
      this.debounce = null;
      const lookup = this.lookup;
      if (lookup === null) {
        return;
      }
      const iri = this.property().targetTypeIri;
      const stream: Observable<readonly BusinessObjectResponse[]> = lookup.search(iri, term);
      this.searchSub?.unsubscribe();
      this.searchSub = stream.subscribe({
        next: (results) => {
          this.searchResults.set(results);
          this.searched.set(true);
        },
      });
    });
  }

  select(obj: BusinessObjectResponse): void {
    if (this.isRepeatable()) {
      const current = (this.control().value as readonly string[] | null) ?? [];
      if (!current.includes(obj.id)) {
        this.control().setValue([...current, obj.id]);
      }
    } else {
      this.control().setValue(obj.id);
    }
    // The chosen option carries its label, so the chip needs no labelFor request.
    if (!this.labels().has(obj.id)) {
      this.labels.update((labels) => new Map(labels).set(obj.id, this.optionLabel(obj)));
    }
    this.cancelSearch();
    this.clearSearchInput();
    this.searchResults.set([]);
    this.searched.set(false);
  }

  private clearSearchInput(): void {
    this.searchInput().nativeElement.value = '';
  }

  /** Drops the pending debounced search and any search in flight, so an old term cannot refill the list. */
  private cancelSearch(): void {
    cancelTimer(this.debounce);
    this.debounce = null;
    this.searchSub?.unsubscribe();
    this.searchSub = null;
  }

  remove(id: string): void {
    if (!this.isRepeatable()) {
      return;
    }
    const current = (this.control().value as readonly string[] | null) ?? [];
    this.control().setValue(current.filter((existing) => existing !== id));
  }

  /** Empties a single-valued relationship; a required one can only be replaced. */
  clear(): void {
    if (this.isRepeatable() || this.isRequiredField()) {
      return;
    }
    this.control().setValue(null);
    this.control().markAsDirty();
  }

  labelForId(id: string): string {
    return this.labels().get(id) ?? id;
  }

  /** True when `lookup.labelFor` said the object for this id does not exist (its chip shows the id). */
  isMissing(id: string): boolean {
    return this.missing().has(id) && !this.labels().has(id);
  }

  optionLabel(obj: BusinessObjectResponse): string {
    const detail = this.targetType();
    if (detail) {
      return pickLabel(obj, detail);
    }
    return obj.id;
  }

  private askForLabels(ids: readonly string[]): void {
    const lookup = this.lookup;
    if (lookup?.labelFor === undefined) {
      return;
    }
    const iri = this.property().targetTypeIri;
    for (const id of ids) {
      if (this.requested.has(id) || this.labels().has(id)) {
        continue;
      }
      this.requested.add(id);
      this.labelSubs.add(
        lookup.labelFor(iri, id).subscribe({
          next: (label) => {
            if (label === null) {
              this.missing.update((missing) => new Set(missing).add(id));
            } else {
              this.labels.update((labels) => new Map(labels).set(id, label));
            }
          },
          error: () => {
            // The id stays as its own text; it is not marked missing, since nothing said the object is gone.
          },
        }),
      );
    }
  }
}
