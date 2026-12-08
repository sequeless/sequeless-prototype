import { NgComponentOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiError, ObjectsClient } from '@sequeless/core-api';
import {
  openConfirm,
  openConflictDialog,
  scrollPageToTop,
  SqCrumb,
  SqPageHeader,
  SqProblemBanner,
} from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { OBJECT_SIGNALS_PANEL } from '../signals/object-signals';
import { applyViolations } from './apply-violations';
import { buildSections, Cell, Chip, CHIP_LIMIT, Section } from './object-cells';
import { buildObjectForm, formToProperties, SqObjectForm } from './object-form';
import { ObjectDetailStore } from './object-detail.store';
import { objectTitle } from './object-title';
import { SqObjectRelated } from './related/object-related';
import { resultsLink, ResultsLink, savedResultsUrl } from './results-link';
import { SqTransitionsPanel } from './transitions-panel';

const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * View and edit one object. The view is the fields under their groups, with the actions at the top and a
 * folded "More" part for signals and delete. Concurrency conflicts are surfaced, never silently retried.
 * Opening another id on the same route loads that object and starts in view mode.
 */
@Component({
  selector: 'sq-object-detail',
  imports: [
    NgComponentOutlet,
    RouterLink,
    SqObjectForm,
    SqObjectRelated,
    SqPageHeader,
    SqProblemBanner,
    SqTransitionsPanel,
  ],
  providers: [ObjectDetailStore],
  template: `
    @if (store.error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
    @if (store.object(); as object) {
      @if (store.type(); as type) {
        <sq-page-header [title]="title().text" [crumbs]="crumbs()">
          @if (stateLabel(); as state) {
            <span sqTitleExtra class="sq-badge state" title="Current state">{{ state }}</span>
          }
          <p class="sq-hint audit">
            <span>Created {{ when(object.audit.createdAt) }} by {{ object.audit.createdBy }}</span>
            @if (object.audit.updatedAt !== object.audit.createdAt) {
              <span>Updated {{ when(object.audit.updatedAt) }} by {{ object.audit.updatedBy }}</span>
            }
            <span>Version {{ object.version }}</span>
          </p>
        </sq-page-header>

        <div class="sq-actions actions">
          @if (editing()) {
            <p class="sq-hint mode">Editing: nothing is stored until you save.</p>
          } @else {
            <button type="button" class="sq-btn primary" data-action="edit" (click)="edit()">Edit</button>
            <sq-transitions-panel />
          }
        </div>

        @if (editing()) {
          <section class="sq-card panel editing">
            <h3 class="sq-h3">Edit {{ type.label }}</h3>
            <sq-object-form [type]="type" [form]="form()" />
            <div class="sq-form-actions">
              <button type="button" class="sq-btn primary" data-action="save" (click)="save()">Save</button>
              <button type="button" class="sq-btn" data-action="cancel" (click)="cancel()">Cancel</button>
            </div>
          </section>
        } @else {
          @for (section of sections(); track section.title) {
            <section class="sq-card panel">
              <h3 class="sq-h3">{{ section.title }}</h3>
              <dl class="sq-kv rows">
                @for (cell of section.cells; track cell.name) {
                  <div class="cell" [class.long]="cell.kind === 'long'" [class.wide]="cell.kind === 'chips' && cell.chips.length > 2">
                    <dt>
                      {{ cell.label }}
                      @if (cell.marker) {
                        <span class="sq-badge" [attr.title]="cell.markerTitle">{{ cell.marker }}</span>
                      }
                    </dt>
                    <dd [class.num]="cell.numeric">
                      @switch (cell.kind) {
                        @case ('empty') {
                          <span class="dash" aria-label="No value">–</span>
                        }
                        @case ('chips') {
                          <span class="sq-chips">
                            @for (chip of shownChips(cell); track chip.type + ':' + chip.id) {
                              <a class="sq-chip" [routerLink]="['/objects', chip.type, chip.id]">{{ chip.text }}<i aria-hidden="true">›</i></a>
                            }
                          </span>
                          @if (cell.chips.length > chipLimit && !expanded().has(cell.name)) {
                            <button type="button" class="sq-btn quiet" data-action="show-all" (click)="expand(cell.name)">Show all {{ cell.chips.length }}</button>
                          }
                        }
                        @default {
                          @for (text of cell.texts; track $index) {
                            <span class="value">{{ text }}</span>
                          }
                        }
                      }
                    </dd>
                  </div>
                }
              </dl>
            </section>
          }
        }

        <sq-object-related id="sq-object-related" [typeName]="typeName()" [objectId]="object.id" />

        <details class="sq-card sq-more more">
          <summary>More <small>signals and delete</small></summary>
          <h4 class="sq-label">Signals</h4>
          <p class="sq-hint">Send this object a signal its type listens for in its current state. Refresh reads the object again.</p>
          <div class="signals"><ng-container *ngComponentOutlet="signalsPanel" /></div>
          <h4 class="sq-label">Delete</h4>
          <p class="sq-hint">Removes this {{ type.label }} for good. You are asked to confirm.</p>
          <button type="button" class="sq-btn danger" data-action="delete" (click)="delete()">Delete this {{ type.label }}</button>
        </details>
      }
    } @else if (!store.error()) {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; padding-bottom: 48px; }
    .audit { display: flex; flex-wrap: wrap; gap: 0 16px; margin: 8px 0 0; }
    .actions { margin-bottom: 16px; }
    .mode { flex: 1 1 100%; margin: 0; }
    .panel { margin-bottom: 16px; }
    .panel > .sq-h3 { margin-bottom: 4px; }
    dl.sq-kv > .cell.long, dl.sq-kv > .cell.wide { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    dt .sq-badge { margin-left: 4px; }
    .value { display: block; white-space: pre-line; }
    .value + .value { margin-top: 4px; }
    .dash { color: var(--sq-ink-300); }
    .sq-btn.quiet { align-self: flex-start; margin-top: 4px; }
    .more { margin-bottom: 16px; }
    .more .sq-label { margin: 0 0 4px; }
    .more .sq-hint { margin-bottom: 12px; }
    .signals { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 24px; font-size: var(--sq-text-sm); color: var(--sq-ink-700); }

    @media (min-width: 901px) {
      .panel > .sq-h3 { margin-bottom: 16px; }
      .editing { max-width: 720px; }
      dl.sq-kv.rows { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
      dl.sq-kv > .cell { display: block; padding: 0; border: 0; }
      dl.sq-kv > .cell.long { grid-column: 1 / -1; max-width: 80ch; }
      dl.sq-kv > .cell.wide { grid-column: 1 / -1; }
      dt { margin-bottom: 4px; }
    }
  `,
})
export class SqObjectDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly objects = inject(ObjectsClient);
  private readonly dialog = inject(MatDialog);
  readonly store = inject(ObjectDetailStore);
  protected readonly signalsPanel = inject(OBJECT_SIGNALS_PANEL);

  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  protected readonly typeName = computed(() => this.params().get('type') ?? '');
  private readonly objectId = computed(() => this.params().get('id') ?? '');

  protected readonly chipLimit = CHIP_LIMIT;
  readonly form = signal<FormGroup>(new FormGroup({}));
  /** View mode is `editing() === false`: the form is fully disabled and no Save or Cancel shows. */
  readonly editing = signal(false);
  /** Relationship cells whose chips are all shown, by field name. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  private loadedProperties: Record<string, unknown> = {};

  /** The title and the property it came from; the id until the object is loaded. */
  protected readonly title = computed(() => {
    const type = this.store.type();
    const object = this.store.object();
    return type && object ? objectTitle(type, object) : { text: this.objectId(), property: null };
  });

  protected readonly stateLabel = computed(() => {
    const type = this.store.type();
    const object = this.store.object();
    if (!type?.stateMachine || !object?.state) {
      return null;
    }
    const states = type.stateMachine.states;
    return states.find((s) => s.name === object.state || s.iri === object.state)?.label ?? object.state;
  });

  protected readonly sections = computed<Section[]>(() => {
    const type = this.store.type();
    const object = this.store.object();
    if (!type || !object) {
      return [];
    }
    return buildSections(type, object, this.store.derived(), this.title().property);
  });

  /** The Type crumb goes back to the results page the visit came from, with its query. */
  private readonly results = computed<ResultsLink>(() => {
    const typeName = this.typeName();
    return resultsLink(typeName, savedResultsUrl(typeName), (url) => this.router.parseUrl(url));
  });

  protected readonly crumbs = computed<SqCrumb[]>(() => {
    const results = this.results();
    return [
      { label: 'Objects', link: ['/objects'] },
      { label: this.store.type()?.label ?? this.typeName(), link: results.link, queryParams: results.queryParams },
      { label: this.title().text },
    ];
  });

  constructor() {
    // Runs for the first id and again whenever the route brings another one. A reused component would
    // otherwise keep the previous object on screen.
    effect(() => {
      const typeName = this.typeName();
      const id = this.objectId();
      untracked(() => void this.open(typeName, id));
    });
  }

  edit(): void {
    this.editing.set(true);
    this.rebuildForm(this.loadedProperties);
  }

  cancel(): void {
    this.editing.set(false);
    this.resetForm();
  }

  async save(): Promise<void> {
    const type = this.store.type();
    if (type === null) {
      return;
    }
    const form = this.form();
    form.markAllAsTouched();
    const local = formToProperties(type, form);
    try {
      await firstValueFrom(this.objects.update(this.typeName(), this.objectId(), local));
      await this.store.refetch();
      this.editing.set(false);
      this.resetForm();
    } catch (err) {
      await this.onSaveError(err as ApiError, local);
    }
  }

  async delete(): Promise<void> {
    const label = this.store.type()?.label ?? this.typeName();
    const sure = await firstValueFrom(
      openConfirm(this.dialog, {
        title: `Delete this ${label}?`,
        message: 'It is removed for good, along with its links to other objects. This cannot be undone.',
        confirm: `Delete this ${label}`,
        danger: true,
      }),
      { defaultValue: false },
    );
    if (!sure) {
      return;
    }
    try {
      await firstValueFrom(this.objects.delete(this.typeName(), this.objectId()));
    } catch (err) {
      this.store.error.set(err as ApiError);
      return;
    }
    await this.router.navigate(['..'], { relativeTo: this.route });
  }

  protected shownChips(cell: Cell): readonly Chip[] {
    return this.expanded().has(cell.name) ? cell.chips : cell.chips.slice(0, CHIP_LIMIT);
  }

  protected expand(name: string): void {
    this.expanded.update((names) => new Set([...names, name]));
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
  }

  private async open(typeName: string, id: string): Promise<void> {
    scrollPageToTop();
    this.editing.set(false);
    this.expanded.set(new Set());
    await this.store.load(typeName, id);
    this.resetForm();
  }

  private async onSaveError(error: ApiError, local: Record<string, unknown>): Promise<void> {
    if (error.slug !== 'stale-object') {
      if (error.status === 400) {
        applyViolations(this.form(), error);
      }
      this.store.error.set(error);
      return;
    }

    const server = await this.store.refetch();
    const resolution = await firstValueFrom(
      openConflictDialog(this.dialog, {
        local,
        server: server?.properties ?? {},
        base: this.loadedProperties,
      }),
      { defaultValue: undefined },
    );

    if (resolution?.action === 'reapply') {
      // The refetch above recorded the fresh ETag, so this save carries the current version.
      this.rebuildForm(resolution.value);
      await this.save();
    } else if (resolution?.action === 'discard') {
      this.resetForm();
    }
    // A dismissed dialog keeps the user's edits in the form for another attempt.
  }

  private resetForm(): void {
    this.loadedProperties = this.store.object()?.properties ?? {};
    this.rebuildForm(this.loadedProperties);
  }

  private rebuildForm(initial: Record<string, unknown>): void {
    const type = this.store.type();
    if (type !== null) {
      const form = buildObjectForm(type, initial);
      if (!this.editing()) {
        // The single place view mode is enforced: every rebuild outside edit mode is disabled.
        form.disable();
      }
      this.form.set(form);
    }
  }
}
