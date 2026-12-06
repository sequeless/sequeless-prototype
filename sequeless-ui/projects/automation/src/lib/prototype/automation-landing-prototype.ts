/**
 * PROTOTYPE, throwaway. Question: what should the page behind "Automation" in the menu look like?
 * With no `?variant=` the route shows today's SqAutomationTypeList, untouched. `?variant=A` is a landing page:
 * one card per type that has a state machine on the server (states, transitions, how many run by themselves,
 * the states in order), and a quieter list of the types that have none. Everything is what the server says
 * (GET /api/types and one describe per type). Task has no state machine on the server: its card says that the
 * rules editor adds a demo one in the browser, and invents no numbers for it.
 */
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TypesClient } from '@sequeless/core-api';
import type { TypeDetailResponse } from '@sequeless/core-api';
import { injectVariant, PROTO_LANDING_STYLES, rememberLanding, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { SqAutomationTypeList } from '../state-machine-view/type-list';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Current page' },
  { key: 'A', name: 'Landing cards' },
];
/** The type the automation editor variants give a made-up state machine, in the browser only. */
const DEMO_TYPE = 'Task';

interface Machine {
  name: string;
  label: string;
  states: { label: string; initial: boolean }[];
  transitions: number;
  manual: number;
  automatic: number;
  guarded: number;
}

@Component({
  selector: 'sq-proto-automation-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <header class="lead">
      <h2>Automation</h2>
      <p>
        The rules that move an object from one state to the next: who may do it, under which condition, and what happens
        by itself on a timer, a change or a signal. Pick a type to read and edit its rules.
      </p>
    </header>
    @if (loaded()) {
      <div class="grid">
        @for (m of machines(); track m.name) {
          <article class="card">
            <div class="chead">
              <h3><a [routerLink]="['/automation', m.name]" [queryParams]="{ variant: 'B' }">{{ m.label }}</a></h3>
              <span class="badge accent">state machine</span>
            </div>
            <dl class="stats">
              <div><dt>States</dt><dd>{{ m.states.length }}</dd></div>
              <div><dt>Transitions</dt><dd>{{ m.transitions }}</dd></div>
              <div><dt>By a person</dt><dd>{{ m.manual }}</dd></div>
              <div><dt>Automatic</dt><dd>{{ m.automatic }}</dd></div>
            </dl>
            <ol class="pills strip" aria-label="States in order">
              @for (s of m.states; track s.label; let last = $last) {
                <li class="pill" [class.first]="s.initial" [attr.title]="s.initial ? 'Where a new object starts' : null">{{ s.label }}</li>
                @if (!last) {
                  <li class="arrow" aria-hidden="true">→</li>
                }
              }
            </ol>
            <p class="line dim">
              New objects start in {{ initial(m) }}.
              {{ m.guarded ? m.guarded + ' of the ' + m.transitions + ' transitions ' + (m.guarded === 1 ? 'has' : 'have') + ' a condition.' : 'No transition has a condition.' }}
            </p>
            <div class="acts">
              <a class="act primary" [routerLink]="['/automation', m.name]" [queryParams]="{ variant: 'B' }">Open rules</a>
            </div>
          </article>
        } @empty {
          <p class="wait">No type has a state machine yet.</p>
        }
      </div>

      @if (without().length) {
        <h3 class="sub">Types without rules</h3>
        <p class="subnote">
          These have no state machine, so their objects have no state and nothing happens by itself. One is added in the
          ontology: a state machine that applies to the type, with its states and transitions
          (<a [routerLink]="['/ontology/raw']" [queryParams]="{ variant: 'A' }">Edit as Turtle</a>), then "Review &amp; import".
        </p>
        <div class="grid">
          @for (t of without(); track t.name) {
            <article class="card quiet">
              <div class="chead">
                <h3>{{ t.label }}</h3>
                @if (t.name === demoType) {
                  <span class="badge warn">demo rules available</span>
                }
              </div>
              @if (t.name === demoType) {
                <p class="line">
                  No state machine on the server. The rules editor adds a made-up one for {{ t.label }} in this browser only,
                  as an unsaved edit, so there is a richer example to judge. Nothing about it is counted here.
                </p>
                <div class="acts">
                  <a class="act" [routerLink]="['/automation', t.name]" [queryParams]="{ variant: 'B' }">Open the demo rules</a>
                </div>
              } @else {
                <p class="line dim">No state machine.</p>
              }
            </article>
          }
        </div>
      }
    } @else {
      <p class="wait">{{ failed() ? 'The list of types could not be read.' : 'Loading…' }}</p>
    }
  `,
  styles: [
    PROTO_LANDING_STYLES,
    `
    .strip .pill.first { border-color: var(--sq-brand-600); background: var(--sq-brand-50); color: var(--sq-brand-700); font-weight: 600; }
    .arrow { color: var(--sq-ink-300); }
    .subnote a { color: var(--sq-brand-700); }
    `,
  ],
})
export class ProtoAutomationLanding {
  private readonly types = inject(TypesClient);
  protected readonly demoType = DEMO_TYPE;
  protected readonly machines = signal<readonly Machine[]>([]);
  protected readonly without = signal<readonly TypeDetailResponse[]>([]);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    void this.load();
  }

  protected initial(m: Machine): string {
    return m.states.find((s) => s.initial)?.label ?? 'no state';
  }

  private async load(): Promise<void> {
    try {
      const all = (await firstValueFrom(this.types.list())).filter((t) => !t.abstract).sort((a, b) => a.label.localeCompare(b.label));
      const details = await Promise.all(all.map((t) => firstValueFrom(this.types.describe(t.name))));
      this.machines.set(
        details.flatMap((t) => {
          const sm = t.stateMachine;
          if (!sm) {
            return [];
          }
          const manual = sm.transitions.filter((x) => x.trigger === 'USER_ACTION').length;
          return [
            {
              name: t.name,
              label: t.label,
              states: [...sm.states].sort((a, b) => a.displayOrder - b.displayOrder).map((s) => ({ label: s.label, initial: s.name === sm.initialState })),
              transitions: sm.transitions.length,
              manual,
              automatic: sm.transitions.length - manual,
              guarded: sm.transitions.filter((x) => x.hasGuard).length,
            },
          ];
        }),
      );
      this.without.set(details.filter((t) => !t.stateMachine));
      this.loaded.set(true);
    } catch {
      this.failed.set(true);
    }
  }
}

@Component({
  selector: 'sq-automation-landing-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqAutomationTypeList, ProtoAutomationLanding, SqPrototypeSwitcher],
  template: `
    @if (variant() === 'A') {
      <sq-proto-automation-landing />
    } @else {
      <sq-automation-type-list />
    }
    <sq-prototype-switcher [variants]="variants" question="Automation landing" />
  `,
})
export class SqAutomationLandingPrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant();

  constructor() {
    effect(() => rememberLanding('automation', this.variant() === 'A' ? 'A' : ''));
  }
}
