/**
 * Contract (runs/guard-check.ts): `SqGuardCheck` checks the condition text 400 ms after typing stops. It shows that the
 * condition is valid, each diagnostic with its place, the unknown properties, or that the check could not run. Text over
 * 2000 characters is not sent. It never blocks typing and owns no textarea. Only the newest answer is shown.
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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TypesClient } from '@sequeless/core-api';
import type { ExpressionDiagnosticResponse, ExpressionValidationResponse } from '@sequeless/core-api';
import { SqNotice } from '@sequeless/ui-kit';

const DEBOUNCE_MS = 400;
const MAX_LENGTH = 2000;

type CheckView =
  | { readonly kind: 'too-long' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'answer'; readonly answer: ExpressionValidationResponse };

interface DiagnosticLine {
  readonly error: boolean;
  readonly word: 'Error' | 'Warning';
  readonly text: string;
}

function diagnosticLine(diagnostic: ExpressionDiagnosticResponse): DiagnosticLine {
  const place =
    diagnostic.line !== null && diagnostic.column !== null
      ? `Line ${diagnostic.line}, column ${diagnostic.column}: `
      : '';
  return {
    error: diagnostic.severity === 'ERROR',
    word: diagnostic.severity === 'ERROR' ? 'Error' : 'Warning',
    text: `${place}${diagnostic.message}`,
  };
}

@Component({
  selector: 'sq-guard-check',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqNotice],
  template: `
    @if (failed()) {
      <sq-notice kind="error">The check could not run.</sq-notice>
    } @else if (tooLong()) {
      <p class="sq-hint">The condition is longer than 2000 characters, so it is not checked here.</p>
    } @else if (answer()) {
      @if (valid()) {
        <p class="sq-hint">The condition is valid.</p>
      }
      @if (diagnostics().length) {
        <ul class="diagnostics">
          @for (line of diagnostics(); track $index) {
            <li>
              <span class="sq-badge" [class.danger]="line.error" [class.attention]="!line.error">{{ line.word }}</span>
              <span>{{ line.text }}</span>
            </li>
          }
        </ul>
      }
      @if (unknownText()) {
        <sq-notice kind="attention">Unknown properties: {{ unknownText() }}.</sq-notice>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      font-size: var(--sq-text-sm);
      line-height: 1.5;
      color: var(--sq-ink-700);
    }

    p {
      margin: 0;
    }

    .diagnostics {
      display: grid;
      gap: 4px;
      margin: 0 0 12px;
      padding: 0;
      list-style: none;
    }

    .diagnostics li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: baseline;
      gap: 8px;
      overflow-wrap: anywhere;
    }
  `,
})
export class SqGuardCheck {
  readonly expression = input.required<string>();
  readonly typeName = input.required<string>();

  private readonly types = inject(TypesClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly view = signal<CheckView | null>(null);
  private latestRequest = 0;

  protected readonly answer = computed(() => {
    const view = this.view();
    return view?.kind === 'answer' ? view.answer : null;
  });
  protected readonly failed = computed(() => this.view()?.kind === 'failed');
  protected readonly tooLong = computed(() => this.view()?.kind === 'too-long');
  protected readonly diagnostics = computed(() =>
    (this.answer()?.diagnostics ?? []).map(diagnosticLine),
  );
  protected readonly unknownText = computed(() => (this.answer()?.unknownProperties ?? []).join(', '));
  protected readonly valid = computed(() => {
    const answer = this.answer();
    return (
      answer !== null &&
      answer.valid &&
      answer.diagnostics.length === 0 &&
      answer.unknownProperties.length === 0
    );
  });

  constructor() {
    effect((onCleanup) => {
      const text = this.expression();
      const type = this.typeName();
      const timer = setTimeout(() => this.check(text, type), DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  private check(text: string, type: string): void {
    const request = ++this.latestRequest;
    if (text.trim() === '') {
      this.view.set(null);
      return;
    }
    if (text.length > MAX_LENGTH) {
      this.view.set({ kind: 'too-long' });
      return;
    }
    this.types
      .validateExpression(type, text)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (answer) => this.settle(request, { kind: 'answer', answer }),
        error: () => this.settle(request, { kind: 'failed' }),
      });
  }

  /** Shows an answer only when no later request has been sent since. */
  private settle(request: number, view: CheckView): void {
    if (request === this.latestRequest) {
      this.view.set(view);
    }
  }
}
