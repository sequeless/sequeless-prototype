import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, TypesClient, TypeSummaryResponse } from '@sequeless/core-api';
import { SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

/** Lists the concrete types, sorted by label, each linking to its object browse view. */
@Component({
  selector: 'sq-type-list',
  imports: [RouterLink, SqPageHeader, SqProblemBanner],
  template: `
    <sq-page-header title="Objects" lead="Choose a type to see its objects." />
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    } @else if (loaded() && types().length === 0) {
      <p class="sq-empty"><strong>No types yet.</strong>Types are defined in the ontology; once one exists its objects are listed here.</p>
    } @else if (!loaded()) {
      <p class="sq-hint">Loading…</p>
    } @else {
      <ul class="sq-list">
        @for (type of types(); track type.name) {
          <li><a [routerLink]="[type.name]"><strong>{{ type.label }}</strong></a></li>
        }
      </ul>
    }
  `,
  styles: `
    .sq-list { max-width: 560px; }
  `,
})
export class SqTypeList implements OnInit {
  private readonly client = inject(TypesClient);

  readonly types = signal<TypeSummaryResponse[]>([]);
  readonly loaded = signal(false);
  readonly error = signal<ApiError | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const all = await firstValueFrom(this.client.list());
      this.types.set(
        all.filter((type) => !type.abstract).sort((a, b) => a.label.localeCompare(b.label)),
      );
      this.loaded.set(true);
    } catch (err) {
      this.error.set(err as ApiError);
    }
  }
}
