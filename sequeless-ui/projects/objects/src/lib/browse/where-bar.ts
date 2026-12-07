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
import { SqNotice } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

/** How long typing waits before the completion is asked for. */
const ASK_DELAY_MS = 250;
const SUGGESTION_LIMIT = 20;

/**
 * The "where" line: a filter expression typed in words. The API completes it (suggestions and error positions);
 * the text is applied, as the `filter` parameter, only when the API says the whole text parses, or when it is empty.
 * The browser never parses the expression itself.
 */
@Component({
  selector: 'sq-where-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqNotice],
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
    } @else {
      @if (answer()?.error; as error) {
        <sq-notice kind="error" data-where-error>{{ error.message }}</sq-notice>
      }
      @for (problem of errors(); track $index) {
        <sq-notice kind="error">{{ problem.message }}</sq-notice>
      }
    }
  `,
})
export class SqWhereBar {
  readonly type = input.required<string>();
  /** The filter text the URL holds. A change from outside the field replaces the text when the field is not focused. */
  readonly value = input('');
  /** Problems the last browse reported for the filter, shown under the bar. */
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
