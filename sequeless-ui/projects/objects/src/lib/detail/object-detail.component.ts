import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiError, ObjectsClient } from '@sequeless/core-api';
import { landingCrumb, openConfirm, openConflictDialog, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { OBJECT_SIGNALS_PANEL } from '../signals/object-signals';
import { buildObjectForm, formToProperties, SqObjectForm } from './object-form';
import { ObjectDetailStore } from './object-detail.store';
import { SqTransitionsPanel } from './transitions-panel';

/** View and edit one object. Concurrency conflicts are surfaced, never silently retried. */
@Component({
  selector: 'sq-object-detail',
  imports: [NgComponentOutlet, SqObjectForm, SqPageHeader, SqProblemBanner, SqTransitionsPanel],
  providers: [ObjectDetailStore],
  template: `
    @if (store.error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
    @if (store.object()) {
      <sq-page-header [title]="store.type()?.label ?? typeName()" [crumbs]="pathCrumbs()" />
      @if (store.type(); as type) {
        <section class="sq-card panel">
          <sq-object-form [type]="type" [form]="form()" />
          <div class="sq-form-actions">
            @if (editing()) {
              <button type="button" class="sq-btn primary" data-action="save" (click)="save()">Save</button>
              <button type="button" class="sq-btn" data-action="cancel" (click)="cancel()">Cancel</button>
            } @else {
              <button type="button" class="sq-btn primary" data-action="edit" (click)="edit()">Edit</button>
            }
            <button type="button" class="sq-btn danger" data-action="delete" (click)="delete()">Delete</button>
          </div>
        </section>
        <section class="sq-card panel">
          <h3 class="sq-h3">Signals</h3>
          <div class="signals"><ng-container *ngComponentOutlet="signalsPanel" /></div>
        </section>
      }
      <section class="sq-card panel">
        <h3 class="sq-h3">Transitions</h3>
        <sq-transitions-panel />
      </section>
    } @else if (!store.error()) {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    :host { display: block; padding-bottom: 48px; }
    .panel { max-width: 752px; margin-bottom: 16px; }
    .sq-form-actions { margin-top: 16px; }
  `,
})
export class SqObjectDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly objects = inject(ObjectsClient);
  private readonly dialog = inject(MatDialog);
  readonly store = inject(ObjectDetailStore);
  protected readonly signalsPanel = inject(OBJECT_SIGNALS_PANEL);

  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  protected readonly typeName = computed(() => this.params().get('type') ?? '');
  private readonly objectId = computed(() => this.params().get('id') ?? '');

  protected readonly pathCrumbs = computed(() => [
    landingCrumb('objects'),
    { label: this.store.type()?.label ?? this.typeName(), link: ['/objects', this.typeName()] },
    { label: this.objectId() },
  ]);

  readonly form = signal<FormGroup>(new FormGroup({}));
  /** View mode is `editing() === false`: the form is fully disabled and no Save or Cancel shows. */
  readonly editing = signal(false);
  private loadedProperties: Record<string, unknown> = {};

  async ngOnInit(): Promise<void> {
    await this.store.load(this.typeName(), this.objectId());
    this.resetForm();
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
    const local = formToProperties(type, this.form());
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
        message: `It is removed for good, along with its links to other objects. This cannot be undone.`,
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

  private async onSaveError(error: ApiError, local: Record<string, unknown>): Promise<void> {
    if (error.slug !== 'stale-object') {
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
