import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ObjectsClient, type FilterCompletionResponse, type ProblemErrorItem } from '@sequeless/core-api';
import { firstValueFrom } from 'rxjs';

/** How long typing waits before the completion is asked for. */
const ASK_DELAY_MS = 250;
const SUGGESTION_LIMIT = 20;

/** A message about the filter, to be shown under the bar: the where line's own parse error, or a browse problem. */
export interface WhereNotice {
  readonly message: string;
  /** True for the where line's own parse error. */
  readonly parse: boolean;
}

/**
 * The "where" line: a filter expression typed in words. The API completes it (suggestions and error positions);
 * the text is applied, as the `filter` parameter, only when the API says the whole text parses, or when it is empty.
 * The browser never parses the expression itself.
 */
@Component({
  selector: 'sq-where-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="where">
      <span>where</span>
      <input
        #box
        data-where
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        placeholder="status is 'open' and priority >= 3"
        [value]="text()"
        (input)="typed(box.value, box)"
        (keydown)="key($event, box)"
        (focus)="focused.set(true)"
        (blur)="focused.set(false)"
      />
      @if (text()) {
        <button type="button" class="clear" aria-label="Clear the filter" (click)="clear(box)">×</button>
      }
    </label>
    @if (suggestionsOpen()) {
      <ul class="suggest" data-suggestions>
        @for (s of answer()?.suggestions ?? []; track $index; let i = $index) {
          <li [class.active]="i === active()" (mousedown)="$event.preventDefault(); pick(i, box)">
            <code class="sq-code">{{ s.text }}</code>
            <span>{{ s.kind }}{{ s.detail ? ' · ' + s.detail : '' }}</span>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }

    /* The where half of the one bar: a label, its input and the clear button. A rule divides it from find. */
    .where { display: flex; align-items: center; gap: 8px; padding: 0 12px; min-width: 0; border-top: 1px solid var(--sq-line); }
    .where:focus-within { background: var(--sq-brand-50); }
    .where span { font-weight: 600; font-size: var(--sq-text-sm); color: var(--sq-brand-700); }
    .where input { flex: 1; min-width: 0; min-height: 40px; border: 0 !important; box-shadow: none !important; background: transparent; padding: 0; font-family: var(--sq-font-mono); }
    .clear { border: 0 !important; background: none !important; font-size: var(--sq-text-lg); padding: 0 8px; }

    /* What may come next while typing: hung under the whole bar, and taking no room in the flow. */
    .suggest { list-style: none; margin: 4px 0 0; padding: 4px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); box-shadow: var(--sq-shadow-2); background: var(--sq-paper-0); max-height: 44vh; overflow: auto; position: absolute; top: 100%; left: 0; right: 0; z-index: 25; }
    .suggest li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 12px; border-radius: var(--sq-radius-sm); cursor: pointer; }
    .suggest li.active { background: var(--sq-brand-100); }
    .suggest span { color: var(--sq-ink-500); font-size: var(--sq-text-sm); }

    @media (min-width: 901px) {
      .where { border-top: 0; border-left: 1px solid var(--sq-line); }
      .suggest { right: auto; min-width: 440px; }
    }
  `,
})
export class SqWhereBar {
  readonly type = input.required<string>();
  /** The filter text the URL holds. A change from outside the field replaces the text when the field is not focused. */
  readonly value = input('');
  /** Problems the last browse reported for the filter. They are shown under the bar, through `notices`. */
  readonly errors = input<readonly ProblemErrorItem[]>([]);
  /** The filter text to apply: complete, or empty. Emitted once per change. */
  readonly applied = output<string>();

  private readonly objects = inject(ObjectsClient);

  protected readonly text = signal('');
  protected readonly focused = signal(false);
  protected readonly answer = signal<FilterCompletionResponse | null>(null);
  protected readonly active = signal(0);
  protected readonly suggestionsOpen = computed(
    () => this.focused() && (this.answer()?.suggestions.length ?? 0) > 0,
  );

  /**
   * The messages to show under the bar: the where line's own parse error, then the browse's problems. None while
   * suggestions are open. The page renders them, below the bar and outside its border.
   */
  readonly notices = computed<readonly WhereNotice[]>(() => {
    if (this.suggestionsOpen()) {
      return [];
    }
    const parse = this.answer()?.error;
    return [
      ...(parse ? [{ message: parse.message, parse: true }] : []),
      ...this.errors().map((problem) => ({ message: problem.message, parse: false })),
    ];
  });
  /** Whether the API reports that the text does not parse. The page marks the bar invalid while it is true. */
  readonly invalid = computed(() => !!this.answer()?.error);

  private timer: ReturnType<typeof setTimeout> | undefined;
  private sequence = 0;

  constructor() {
    effect(() => {
      const value = this.value();
      untracked(() => {
        if (!this.focused()) {
          this.text.set(value);
          this.answer.set(null);
        }
      });
    });
  }

  protected typed(value: string, box: HTMLInputElement): void {
    this.text.set(value);
    this.active.set(0);
    // The answer described the text before this change; it is not offered for picking any more.
    this.answer.set(null);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.ask(value, box.selectionStart ?? value.length), ASK_DELAY_MS);
  }

  protected clear(box: HTMLInputElement): void {
    box.value = '';
    this.typed('', box);
    box.focus();
  }

  protected key(event: KeyboardEvent, box: HTMLInputElement): void {
    const count = this.answer()?.suggestions.length ?? 0;
    if (!count || !this.suggestionsOpen()) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((i) => (i + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
    } else if (event.key === 'Tab' || event.key === 'Enter') {
      event.preventDefault();
      this.pick(this.active(), box);
    }
  }

  /** Replaces the text between the answer's offsets with the suggestion, and places the caret after it. */
  protected pick(index: number, box: HTMLInputElement): void {
    const answer = this.answer();
    const suggestion = answer?.suggestions[index];
    if (!answer || !suggestion) {
      return;
    }
    const next = this.text().slice(0, answer.replaceFrom) + suggestion.insert + this.text().slice(answer.replaceTo);
    box.value = next;
    box.setSelectionRange(answer.replaceFrom + suggestion.insert.length, answer.replaceFrom + suggestion.insert.length);
    this.typed(next, box);
    box.focus();
  }

  private async ask(expression: string, cursor: number): Promise<void> {
    const sequence = ++this.sequence;
    if (expression.trim() === '') {
      // Clearing never needs the API: the empty filter is applied as it is.
      this.emit('');
      return;
    }
    let answer: FilterCompletionResponse;
    try {
      answer = await firstValueFrom(
        this.objects.filterCompletion(this.type(), { expression, cursor, limit: SUGGESTION_LIMIT }),
      );
    } catch {
      return;
    }
    // A later ask, or text typed since this one was sent, makes this answer stale.
    if (sequence !== this.sequence || expression !== this.text()) {
      return;
    }
    this.answer.set(answer);
    if (answer.error === null && answer.complete) {
      this.emit(expression.trim());
    }
  }

  /** Emits a filter text that differs from the one the URL holds. */
  private emit(text: string): void {
    if (text !== this.value().trim()) {
      this.applied.emit(text);
    }
  }
}
