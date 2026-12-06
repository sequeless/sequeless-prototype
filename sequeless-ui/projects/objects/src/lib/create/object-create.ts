import { Component, computed, inject, signal, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ApiError,
  CreateObjectRequest,
  ObjectsClient,
  TypeDetailResponse,
  TypesClient,
} from '@sequeless/core-api';
import { landingCrumb, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { buildObjectForm, formToProperties, SqObjectForm } from '../detail/object-form';

/** Creates one object of the routed type from the same dynamic form the detail view uses. */
@Component({
  selector: 'sq-object-create',
  imports: [RouterLink, SqObjectForm, SqPageHeader, SqProblemBanner],
  template: `
    <sq-page-header [title]="'New ' + (type()?.label ?? typeName())" [crumbs]="crumbs()" lead="Fill in what you know. Fields marked * need a value before it can be created." />
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
    @if (type(); as type) {
      <form class="sq-card panel" novalidate (submit)="$event.preventDefault(); save()">
        <sq-object-form [type]="type" [form]="form()" />
        <div class="sq-form-actions">
          <button type="submit" class="sq-btn primary" data-action="create">Create</button>
          <a class="sq-btn" data-action="cancel" [routerLink]="['/objects', typeName()]">Cancel</a>
        </div>
      </form>
    } @else if (!error()) {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    :host { display: block; padding-bottom: 48px; }
    .panel { max-width: 752px; }
    .sq-form-actions { margin-top: 16px; }
  `,
})
export class SqObjectCreate implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);

  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  protected readonly typeName = () => this.params().get('type') ?? '';

  readonly type = signal<TypeDetailResponse | null>(null);
  readonly form = signal<FormGroup>(new FormGroup({}));
  readonly error = signal<ApiError | null>(null);
  protected readonly crumbs = computed(() => [
    landingCrumb('objects'),
    { label: this.type()?.label ?? this.typeName(), link: ['/objects', this.typeName()] },
    { label: 'New' },
  ]);

  async ngOnInit(): Promise<void> {
    try {
      const type = await firstValueFrom(this.types.describe(this.typeName()));
      this.type.set(type);
      this.form.set(buildObjectForm(type));
    } catch (err) {
      this.error.set(err as ApiError);
    }
  }

  async save(): Promise<void> {
    const type = this.type();
    if (type === null) {
      return;
    }
    const form = this.form();
    const body: CreateObjectRequest = { properties: formToProperties(type, form) };
    this.error.set(null);
    try {
      const created = await firstValueFrom(this.objects.create(this.typeName(), body));
      await this.router.navigate(['/objects', this.typeName(), created.id]);
    } catch (err) {
      const error = err as ApiError;
      this.error.set(error);
      if (error.status === 400) {
        this.markViolations(form, error);
      }
    }
  }

  private markViolations(form: FormGroup, error: ApiError): void {
    for (const violation of error.violations) {
      if (violation.property !== null) {
        form.get(violation.property)?.setErrors({ server: violation.message });
      }
    }
  }
}
