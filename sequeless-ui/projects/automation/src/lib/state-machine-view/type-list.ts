import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TypesClient } from '@sequeless/core-api';
import type {
  ApiError,
  StateMachineResponse,
  TypeDetailResponse,
  TypeSummaryResponse,
} from '@sequeless/core-api';
import {
  scrollPageToTop,
  SqLandingCard,
  SqLandingGrid,
  SqPageHeader,
  SqProblemBanner,
} from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

/** A card for a type that has a state machine. */
interface Machine {
  name: string;
  label: string;
  states: readonly { name: string; label: string; initial: boolean }[];
  initial: string;
  transitions: number;
  manual: number;
  automatic: number;
  /** The line on conditions, for example "1 of the 4 transitions has a condition." */
  guardLine: string;
}

/** A card under "Types without rules". `failed` marks a description that could not be read. */
interface Plain {
  name: string;
  label: string;
  failed: boolean;
}

interface View {
  /** The number of concrete types. Zero means there are no types at all. */
  total: number;
  machines: readonly Machine[];
  without: readonly Plain[];
}

function toMachine(name: string, label: string, sm: StateMachineResponse): Machine {
  const states = [...sm.states]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((s) => ({ name: s.name, label: s.label, initial: s.name === sm.initialState }));
  const manual = sm.transitions.filter((t) => t.trigger === 'USER_ACTION').length;
  const guarded = sm.transitions.filter((t) => t.hasGuard).length;
  const total = sm.transitions.length;
  return {
    name,
    label,
    states,
    initial: states.find((s) => s.initial)?.label ?? 'no state',
    transitions: total,
    manual,
    automatic: total - manual,
    guardLine:
      guarded > 0
        ? `${guarded} of the ${total} transitions ${guarded === 1 ? 'has' : 'have'} a condition.`
        : 'No transition has a condition.',
  };
}

/**
 * The landing page of /automation: one card per concrete type with a state machine, then the types
 * without one. A type whose description cannot be read shows only in the second group.
 */
@Component({
  selector: 'sq-automation-type-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqLandingCard, SqLandingGrid, SqPageHeader, SqProblemBanner],
  template: `
    <sq-page-header
      title="Automation"
      lead="The rules that move an object from one state to the next: who may do it, under which condition, and what happens by itself on a timer, a change or a signal. Pick a type to read and edit its rules."
    />
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    } @else if (result(); as view) {
      @if (view.total === 0) {
        <p class="sq-hint">No types available.</p>
      } @else {
        <sq-landing-grid>
          @for (m of view.machines; track m.name) {
            <sq-landing-card [title]="m.label" [link]="['/automation', m.name]">
              <span sqCardBadge class="sq-badge accent">state machine</span>
              <dl class="sq-stats">
                <div>
                  <dt>States</dt>
                  <dd>{{ m.states.length }}</dd>
                </div>
                <div>
                  <dt>Transitions</dt>
                  <dd>{{ m.transitions }}</dd>
                </div>
                <div>
                  <dt>By a person</dt>
                  <dd>{{ m.manual }}</dd>
                </div>
                <div>
                  <dt>Automatic</dt>
                  <dd>{{ m.automatic }}</dd>
                </div>
              </dl>
              <ol class="sq-tags" aria-label="States in order">
                @for (s of m.states; track s.name; let last = $last) {
                  <li
                    class="sq-badge"
                    [class.brand]="s.initial"
                    [class.outline]="!s.initial"
                    [attr.title]="s.initial ? 'Where a new object starts' : null"
                  >
                    {{ s.label }}
                  </li>
                  @if (!last) {
                    <li class="arrow" aria-hidden="true">→</li>
                  }
                }
              </ol>
              <p class="sq-line dim">New objects start in {{ m.initial }}. {{ m.guardLine }}</p>
              <div class="sq-actions">
                <a class="sq-btn primary" [attr.data-type]="m.name" [routerLink]="['/automation', m.name]">Open rules</a>
              </div>
            </sq-landing-card>
          } @empty {
            <p class="sq-hint">No type has a state machine yet.</p>
          }
        </sq-landing-grid>
      }

      @if (view.without.length) {
        <h2 class="sq-h2">Types without rules</h2>
        <p class="sq-hint">
          These have no state machine, so their objects have no state and nothing happens by itself.
          One is added in the ontology: a state machine that applies to the type, with its states and
          transitions (<a [routerLink]="['/ontology/raw']" [queryParams]="{ view: 'code' }">Edit as Turtle</a>),
          then "Review &amp; import".
        </p>
        <sq-landing-grid>
          @for (t of view.without; track t.name) {
            <sq-landing-card [title]="t.label">
              <p class="sq-line dim">{{ t.failed ? 'Could not be read.' : 'No state machine.' }}</p>
            </sq-landing-card>
          }
        </sq-landing-grid>
      }
    } @else {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    .arrow {
      color: var(--sq-ink-300);
    }
  `,
})
export class SqAutomationTypeList {
  private readonly types = inject(TypesClient);

  protected readonly result = signal<View | null>(null);
  protected readonly error = signal<ApiError | null>(null);

  constructor() {
    scrollPageToTop();
    void this.load();
  }

  private async load(): Promise<void> {
    let all: readonly TypeSummaryResponse[];
    try {
      all = await firstValueFrom(this.types.list());
    } catch (err) {
      this.error.set(err as ApiError);
      return;
    }
    const concrete = all
      .filter((type) => !type.abstract)
      .sort((a, b) => a.label.localeCompare(b.label));
    const described = await Promise.all(concrete.map((type) => this.describeOne(type)));

    const machines: Machine[] = [];
    const without: Plain[] = [];
    for (const { type, detail } of described) {
      if (detail?.stateMachine) {
        machines.push(toMachine(type.name, type.label, detail.stateMachine));
      } else {
        without.push({ name: type.name, label: type.label, failed: detail === null });
      }
    }
    this.result.set({ total: concrete.length, machines, without });
  }

  /** A failed description is `detail: null`; it marks only this type. */
  private async describeOne(
    type: TypeSummaryResponse,
  ): Promise<{ type: TypeSummaryResponse; detail: TypeDetailResponse | null }> {
    try {
      return { type, detail: await firstValueFrom(this.types.describe(type.name)) };
    } catch {
      return { type, detail: null };
    }
  }
}
