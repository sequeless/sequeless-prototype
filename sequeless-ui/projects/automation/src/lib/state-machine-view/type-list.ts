import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TypesClient } from '@sequeless/core-api';
import type { ApiError, TypeSummaryResponse } from '@sequeless/core-api';
import { SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

/** The entry point: every concrete type, each linking to its state-machine view. */
@Component({
  selector: 'sq-automation-type-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqPageHeader, SqProblemBanner],
  template: `
    <sq-page-header title="Automation" lead="Choose a type to see its states and what moves an object between them." />
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    } @else if (loaded() && types().length === 0) {
      <p class="sq-empty"><strong>No types yet.</strong>Types are defined in the ontology; once one exists its rules are listed here.</p>
    } @else if (!loaded()) {
      <p class="sq-hint">Loading…</p>
    } @else {
      <ul class="sq-list">
        @for (type of types(); track type.name) {
          <li><a [attr.data-type]="type.name" [routerLink]="[type.name]"><strong>{{ type.label }}</strong></a></li>
        }
      </ul>
    }
  `,
  styles: `
    .sq-list { max-width: 560px; }
  `,
})
export class SqAutomationTypeList implements OnInit {
  private readonly client = inject(TypesClient);

  readonly types = signal<TypeSummaryResponse[]>([]);
  readonly loaded = signal(false);
  readonly error = signal<ApiError | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const all = await firstValueFrom(this.client.list());
      this.types.set(all.filter((t) => !t.abstract).sort((a, b) => a.label.localeCompare(b.label)));
    } catch (error) {
      this.error.set(error as ApiError);
    } finally {
      this.loaded.set(true);
    }
  }
}
