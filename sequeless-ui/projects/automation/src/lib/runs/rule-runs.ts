/**
 * Contract (runs/rule-runs.ts): `SqRuleRuns` is the Runs tab of one transition. The gap note always shows. A transition
 * not on the server shows a hint and makes no request. The list has an outcome filter, a scope toggle, paging and a
 * refresh. Only the newest answer to each query is shown.
 */
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AutomationRunsClient } from '@sequeless/core-api';
import type { ApiError, RunQuery, RunResponse, TypeDetailResponse } from '@sequeless/core-api';
import { SqNotice, SqProblemBanner } from '@sequeless/ui-kit';

import type { Rule } from '../state-machine-view/rule-model';
import { AutomationSummary } from './automation-summary';
import { agoText, outcomeText } from './runs-format';

const PAGE_SIZE = 20;
/** The summary line needs only the newest run. */
const LINE_SIZE = 1;

type OutcomeFilter = 'ALL' | 'FIRED' | 'FAILED';
type Scope = 'THIS' | 'ALL';

/** The transition whose runs are shown: its type and its name on the server. */
interface Target {
  readonly type: string;
  readonly name: string;
}

const OUTCOME_CHOICES: readonly { readonly value: OutcomeFilter; readonly label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'FIRED', label: 'Fired' },
  { value: 'FAILED', label: 'Failed' },
];

const SCOPE_CHOICES: readonly { readonly value: Scope; readonly label: string }[] = [
  { value: 'THIS', label: 'This transition' },
  { value: 'ALL', label: 'All transitions of this type' },
];

let instances = 0;

function sameTarget(a: Target | null, b: Target | null): boolean {
  return a === b || (a !== null && b !== null && a.type === b.type && a.name === b.name);
}

/** The occurredAt of the newest run, or null when no run has a readable time. */
function newestIso(runs: readonly RunResponse[]): string | null {
  let newest: string | null = null;
  let newestTime = Number.NEGATIVE_INFINITY;
  for (const run of runs) {
    const time = Date.parse(run.occurredAt);
    if (time > newestTime) {
      newestTime = time;
      newest = run.occurredAt;
    }
  }
  return newest;
}

/** A local date and time, or the text as it is when it does not parse. */
function localTime(iso: string): string {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? iso : new Date(time).toLocaleString();
}

@Component({
  selector: 'sq-rule-runs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqNotice, SqProblemBanner],
  template: `
    <p class="gap sq-hint">Runs shows transitions that fired and automatic Side effects that failed. The server keeps no record of transitions refused by a condition, or of timers that found the object in another state.</p>

    @if (!imported()) {
      <sq-notice kind="info">This transition is not on the server yet. Import it to try it and to see its runs.</sq-notice>
    } @else {
      @if (summaryLine(); as line) {
        <p class="summary">{{ line }}</p>
      }
      @if (waitingLine(); as waiting) {
        <p class="waiting">{{ waiting }}</p>
        @if (waitingDerived()) {
          <p class="sq-hint">Worked out from the states of objects and the timer length. It is not read from the scheduler.</p>
        }
      }

      <div class="controls">
        <div class="choices" role="radiogroup" aria-label="Outcome">
          @for (choice of outcomeChoices; track choice.value) {
            <label class="choice">
              <input
                type="radio"
                [attr.name]="groupId + '-outcome'"
                [checked]="filter() === choice.value"
                (change)="setFilter(choice.value)"
              />
              <span>{{ choice.label }}</span>
            </label>
          }
        </div>
        <div class="choices" role="radiogroup" aria-label="Transitions">
          @for (choice of scopeChoices; track choice.value) {
            <label class="choice">
              <input
                type="radio"
                [attr.name]="groupId + '-scope'"
                [checked]="scope() === choice.value"
                (change)="setScope(choice.value)"
              />
              <span>{{ choice.label }}</span>
            </label>
          }
        </div>
        <button type="button" class="sq-btn" (click)="refresh()">Refresh</button>
      </div>

      @if (problem(); as error) {
        <sq-problem-banner [problems]="error" />
      }

      @if (countsFailed()) {
        <p class="sq-hint">The counts could not be loaded.</p>
      }
      <ul class="runs">
        @for (run of runs(); track run.id) {
          <li [class.fired]="run.outcome === 'FIRED'" [class.failed]="run.outcome === 'FAILED'">
            <div class="head">
              <time [attr.datetime]="run.occurredAt" [attr.title]="run.occurredAt">{{ agoText(run.occurredAt) }}</time>
              <span class="sq-badge" [class.danger]="run.outcome === 'FAILED'">{{ outcomeText(run.outcome) }}</span>
            </div>
            @if (run.objectId === null) {
              <span class="object">—</span>
            } @else {
              <a class="object" [routerLink]="['/objects', typeName(), run.objectId]">{{ run.objectLabel ?? run.objectId }}</a>
            }
            @if (scope() === 'ALL') {
              <span class="transition">{{ run.transitionLabel ?? '—' }}</span>
            }
            <span class="detail">{{ detail(run) }}</span>
          </li>
        }
      </ul>

      @if (!listLoading() && !problem() && runs().length === 0) {
        <p class="sq-hint">No runs match this filter.</p>
      }
      @if (canShowMore()) {
        <button type="button" class="sq-btn quiet" [disabled]="listLoading()" (click)="showMore()">Show more</button>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
      min-width: 0;
      font-size: var(--sq-text-sm);
      line-height: 1.5;
      color: var(--sq-ink-700);
    }

    p {
      margin: 0;
    }

    .summary,
    .waiting {
      color: var(--sq-ink-900);
    }

    .summary {
      font-weight: 600;
    }

    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }

    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      min-width: 0;
    }

    .choice {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      cursor: pointer;
    }

    .runs {
      display: grid;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .runs li {
      display: grid;
      gap: 2px;
      min-width: 0;
      padding: 8px 12px;
      border-left: 3px solid var(--sq-success);
      border-radius: var(--sq-radius-sm);
      background: var(--sq-paper-100);
    }

    .runs li.failed {
      border-left-color: var(--sq-danger);
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .runs time {
      color: var(--sq-ink-500);
    }

    .object,
    .transition,
    .detail {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .object {
      font-weight: 600;
    }

    .transition,
    .detail {
      color: var(--sq-ink-500);
    }
  `,
})
export class SqRuleRuns {
  readonly rule = input.required<Rule>();
  readonly typeName = input.required<string>();
  readonly descriptor = input<TypeDetailResponse | null>(null);

  private readonly runsClient = inject(AutomationRunsClient);
  private readonly summaryService = inject(AutomationSummary);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly groupId = `sq-rule-runs-${++instances}`;
  protected readonly agoText = agoText;
  protected readonly outcomeText = outcomeText;
  protected readonly outcomeChoices = OUTCOME_CHOICES;
  protected readonly scopeChoices = SCOPE_CHOICES;

  /** The transition to query, or null when the descriptor does not list the rule's name. */
  private readonly target = computed<Target | null>(
    () => {
      const name = this.rule().name;
      const transitions = this.descriptor()?.stateMachine?.transitions ?? [];
      if (name === null || !transitions.some((t) => t.name === name)) {
        return null;
      }
      return { type: this.typeName(), name };
    },
    { equal: sameTarget },
  );

  protected readonly imported = computed(() => this.target() !== null);

  private readonly current = signal<Target | null>(null);
  protected readonly filter = signal<OutcomeFilter>('ALL');
  protected readonly scope = signal<Scope>('THIS');
  protected readonly runs = signal<readonly RunResponse[]>([]);
  protected readonly listLoading = signal(false);
  private readonly loadedPage = signal(0);
  private readonly totalPages = signal(0);
  private readonly listError = signal<ApiError | null>(null);
  /** The occurredAt of the newest run of this transition, from the one-row line query. */
  private readonly lineIso = signal<string | null>(null);
  private readonly lineError = signal<ApiError | null>(null);
  private listRequest = 0;
  private lineRequest = 0;

  /** The summary entry of this transition; null while the summary is not loaded. */
  private readonly counts = computed(() => {
    const summary = this.summaryService.summary();
    const name = this.rule().name;
    if (summary === null || name === null) {
      return null;
    }
    return summary.transitions.find((t) => t.name === name) ?? null;
  });

  protected readonly summaryLine = computed(() => {
    const counts = this.counts();
    if (counts === null) {
      return null;
    }
    const total = counts.fired + counts.failed;
    if (total === 0) {
      return 'No runs in the last 30 days.';
    }
    const iso = this.lineIso();
    const last = iso === null ? '' : `, last ${agoText(iso)}`;
    return `${total} ${total === 1 ? 'run' : 'runs'}${last}, failed ${counts.failed}`;
  });

  protected readonly waitingLine = computed(() => {
    const counts = this.counts();
    if (counts === null || counts.waiting <= 0) {
      return null;
    }
    const due = counts.nextDueAt === null ? '' : `, next due ${localTime(counts.nextDueAt)}`;
    return `${counts.waiting} waiting on this timer${due}`;
  });

  protected readonly waitingDerived = computed(() => this.summaryService.summary()?.waitingDerived === true);

  protected readonly countsFailed = computed(() => this.summaryService.error() !== null);

  /** The error to show in this pane: the list's first, else the line's. */
  protected readonly problem = computed(() => this.listError() ?? this.lineError());

  protected readonly canShowMore = computed(() => this.loadedPage() + 1 < this.totalPages());

  constructor() {
    effect(() => {
      const target = this.target();
      untracked(() => this.open(target));
    });
  }

  protected setFilter(filter: OutcomeFilter): void {
    const target = this.current();
    if (target === null || filter === this.filter()) {
      return;
    }
    this.filter.set(filter);
    this.loadList(target, 0, false);
  }

  protected setScope(scope: Scope): void {
    const target = this.current();
    if (target === null || scope === this.scope()) {
      return;
    }
    this.scope.set(scope);
    this.loadList(target, 0, false);
  }

  protected showMore(): void {
    const target = this.current();
    if (target !== null) {
      this.loadList(target, this.loadedPage() + 1, true);
    }
  }

  protected refresh(): void {
    const target = this.current();
    if (target === null) {
      return;
    }
    this.loadLine(target);
    this.loadList(target, 0, false);
    this.summaryService.refresh();
  }

  /** The detail of one run: the cause of a failure, or the state change of a fired run. */
  protected detail(run: RunResponse): string {
    if (run.outcome === 'FAILED') {
      return run.cause ?? 'Failed';
    }
    if (run.fromState === null || run.toState === null) {
      return '';
    }
    return `${this.stateLabel(run.fromState)} → ${this.stateLabel(run.toState)}`;
  }

  /** Starts again for a new target. No answer of an earlier target shows; both queries load for a non-null target. */
  private open(target: Target | null): void {
    this.current.set(target);
    this.listRequest++;
    this.lineRequest++;
    this.clearList();
    this.lineIso.set(null);
    this.lineError.set(null);
    this.listError.set(null);
    if (target !== null) {
      this.loadLine(target);
      this.loadList(target, 0, false);
    }
  }

  private clearList(): void {
    this.runs.set([]);
    this.loadedPage.set(0);
    this.totalPages.set(0);
    this.listLoading.set(false);
  }

  private loadList(target: Target, page: number, append: boolean): void {
    const request = ++this.listRequest;
    if (!append) {
      this.clearList();
    }
    this.listLoading.set(true);
    this.runsClient
      .runs(target.type, this.listQuery(target, page))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (request !== this.listRequest) {
            return;
          }
          this.runs.update((rows) => (append ? [...rows, ...result.items] : [...result.items]));
          this.loadedPage.set(page);
          this.totalPages.set(result.totalPages);
          this.listError.set(null);
          this.listLoading.set(false);
        },
        error: (error: unknown) => {
          if (request !== this.listRequest) {
            return;
          }
          this.listError.set(error as ApiError);
          this.listLoading.set(false);
        },
      });
  }

  /** The newest run of this transition, for the "last" time in the summary line. Asks for one row. */
  private loadLine(target: Target): void {
    const request = ++this.lineRequest;
    this.runsClient
      .runs(target.type, { page: 0, size: LINE_SIZE, transition: target.name })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          if (request !== this.lineRequest) {
            return;
          }
          this.lineIso.set(newestIso(result.items));
          this.lineError.set(null);
        },
        error: (error: unknown) => {
          if (request !== this.lineRequest) {
            return;
          }
          this.lineIso.set(null);
          this.lineError.set(error as ApiError);
        },
      });
  }

  /** The query for the list. The transition is left out for "All transitions", and the outcome for "All". */
  private listQuery(target: Target, page: number): RunQuery {
    const query: RunQuery = { page, size: PAGE_SIZE };
    if (this.scope() === 'THIS') {
      query.transition = target.name;
    }
    const outcome = this.filter();
    if (outcome !== 'ALL') {
      query.outcome = outcome;
    }
    return query;
  }

  /** The label of a state short name from the descriptor, or the name when there is no match. */
  private stateLabel(name: string): string {
    return this.descriptor()?.stateMachine?.states.find((s) => s.name === name)?.label || name;
  }
}
