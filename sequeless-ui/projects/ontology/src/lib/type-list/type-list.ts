import { ChangeDetectionStrategy, Component, effect, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TypesClient } from '@sequeless/core-api';
import type { ApiError, TypeSummaryResponse } from '@sequeless/core-api';
import { SqChangeCardFrame, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { SqImportBar } from '../import-result/import-bar';
import { OntologySession } from '../session/ontology-session';

/** Every type of the schema (abstract ones too), the entry point to the per-type editor. */
@Component({
  selector: 'sq-ontology-type-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqChangeCardFrame, SqPageHeader, SqProblemBanner, SqImportBar],
  template: `
    <sq-page-header title="Ontology" lead="The types of object and their fields. Choose one to edit it.">
      <a sqActions class="sq-btn" data-action="raw-turtle" [routerLink]="['raw']">Raw Turtle</a>
    </sq-page-header>
    <sq-change-card-frame class="sq-ontology-toolbar" [dirty]="session.dirty()"><sq-import-bar /></sq-change-card-frame>
    @if (session.loadError(); as loadError) {
      <sq-problem-banner [problems]="loadError" />
    }
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    } @else if (loaded() && types().length === 0) {
      <p class="sq-empty"><strong>No types yet.</strong>Paste a schema in Raw Turtle and import it to add the first one.</p>
    } @else if (!loaded()) {
      <p class="sq-hint">Loading…</p>
    } @else {
      <ul class="sq-list">
        @for (type of types(); track type.name) {
          <li>
            <a [attr.data-type]="type.name" [routerLink]="[type.name]">
              <strong class="sq-type-label">{{ type.label }}</strong>
              @if (type.abstract) {
                <em class="sq-badge">abstract</em>
              }
            </a>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .sq-list { max-width: 560px; }
    em { font-style: normal; }
  `,
})
export class SqOntologyTypeList implements OnInit {
  private readonly client = inject(TypesClient);
  protected readonly session = inject(OntologySession);

  readonly types = signal<TypeSummaryResponse[]>([]);
  readonly loaded = signal(false);
  readonly error = signal<ApiError | null>(null);

  constructor() {
    let first = true;
    effect(() => {
      this.session.importRevision();
      if (first) {
        first = false;
        return;
      }
      void this.refresh();
    });
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([this.session.ensureLoaded(), this.refresh()]);
  }

  private async refresh(): Promise<void> {
    try {
      const all = await firstValueFrom(this.client.list());
      this.types.set([...all].sort((a, b) => a.label.localeCompare(b.label)));
      this.error.set(null);
    } catch (error) {
      this.error.set(error as ApiError);
    } finally {
      this.loaded.set(true);
    }
  }
}
