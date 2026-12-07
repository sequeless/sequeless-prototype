/**
 * The reading view of the automation editor (`?view=rules`): every transition is one card that reads top to bottom as
 * When, Only if, Otherwise, Then, and the Side effects in their order. Nothing here is an input; each card links to the
 * editor with that transition selected.
 */
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { triggerPhrase, type Rule } from './rule-model';

interface Sentence {
  readonly key: string;
  readonly rule: Rule;
  readonly phrase: string;
  readonly automatic: boolean;
  /** Objects in the from state, or null when the counts are not shown. */
  readonly count: number | null;
}

@Component({
  selector: 'sq-rule-sentences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @for (s of sentences(); track s.key) {
      <article class="sq-card rule" [class.auto]="s.automatic">
        <header>
          <h3>{{ s.rule.label }}</h3>
          <span class="sq-badge" [class.accent]="s.automatic">{{ s.automatic ? 'automatic' : 'manual' }}</span>
          <a
            class="edit"
            [routerLink]="[]"
            [queryParams]="{ transition: s.rule.name }"
            [attr.aria-label]="'Edit ' + s.rule.label"
          >Edit</a>
        </header>
        <dl>
          <dt>When</dt>
          <dd>
            {{ s.phrase }}
            @if (s.count !== null) {
              <small class="context">{{ s.count }} {{ s.count === 1 ? 'object' : 'objects' }} in {{ s.rule.fromLabel }}</small>
            }
          </dd>
          @if (s.rule.guard) {
            <dt>Only if</dt>
            <dd><code>{{ s.rule.guard }}</code></dd>
          }
          @if (s.rule.guardMessage) {
            <dt>Otherwise</dt>
            <dd>{{ s.rule.guardMessage }}</dd>
          }
          <dt>Then</dt>
          <dd>
            Move to {{ s.rule.toLabel }}
            <small class="context">from {{ s.rule.fromLabel }}</small>
            @if (s.rule.actions.length) {
              and, in this order:
              <ol>
                @for (a of s.rule.actions; track $index) {
                  <li><span class="sq-badge">{{ a.label }}</span> {{ a.summary }}</li>
                }
              </ol>
            } @else {
              and do nothing else.
            }
          </dd>
        </dl>
      </article>
    } @empty {
      <p class="sq-empty">
        No transitions yet.
        <a [routerLink]="[]" [queryParams]="{ view: null }" queryParamsHandling="merge">Open the editor</a>
      </p>
    }
  `,
  styles: `
    .rule { display: grid; gap: 8px; }
    .rule.auto { border-left: 3px solid var(--sq-brand-600); }
    .rule header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .rule h3 { flex: 1 1 auto; margin: 0; font-size: 1rem; }
    .edit { margin-left: auto; }
    .context { margin-left: 6px; color: var(--sq-ink-500); }
    dl { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 6px 12px; margin: 0; }
    dt { color: var(--sq-ink-500); }
    dd { margin: 0; overflow-wrap: anywhere; }
    ol { display: grid; gap: 4px; margin: 6px 0 0; padding-left: 20px; }
    @media (max-width: 600px) {
      dl { grid-template-columns: minmax(0, 1fr); }
    }
  `,
})
export class SqRuleSentences {
  readonly rules = input.required<readonly Rule[]>();
  /** Objects per state, keyed by state IRI. Null hides the count lines. */
  readonly counts = input<ReadonlyMap<string, number> | null>(null);

  protected readonly sentences = computed<readonly Sentence[]>(() => {
    const counts = this.counts();
    return this.rules().map((rule, index) => ({
      key: rule.name ?? `transition-${index}`,
      rule,
      phrase: triggerPhrase(rule.trigger),
      automatic: rule.trigger.kind !== 'USER_ACTION',
      count: counts?.get(rule.fromIri) ?? null,
    }));
  });
}
