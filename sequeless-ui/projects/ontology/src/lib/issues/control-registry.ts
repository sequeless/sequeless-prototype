import type { AbstractControl } from '@angular/forms';
import type { EditorDiagnostic, OntologyIssue } from '@sequeless/core-api';

/** Maps the subject IRI a form control edits to that control, so a 422 report can be routed back onto it. */
export class ControlRegistry {
  private readonly controls = new Map<string, AbstractControl[]>();
  private readonly elements = new Map<AbstractControl, HTMLElement>();

  /** `element`, when given, is what `reveal(control)` scrolls into view. */
  register(subjectIri: string, control: AbstractControl, element?: HTMLElement): void {
    if (element) {
      this.elements.set(control, element);
    }
    const existing = this.controls.get(subjectIri);
    if (existing) {
      existing.push(control);
    } else {
      this.controls.set(subjectIri, [control]);
    }
  }

  clear(): void {
    this.controls.clear();
    this.elements.clear();
  }

  /** Forget a control, e.g. when its form is destroyed. */
  unregister(control: AbstractControl): void {
    this.elements.delete(control);
    for (const [iri, list] of this.controls) {
      const rest = list.filter((c) => c !== control);
      if (rest.length === 0) {
        this.controls.delete(iri);
      } else {
        this.controls.set(iri, rest);
      }
    }
  }

  reveal(control: AbstractControl): void {
    this.elements.get(control)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /**
   * Sets `{server: messages}` on every control registered for an issue's subject. Issues with a
   * null/empty/unregistered subject are returned as `unmatched`.
   */
  routeIssues(issues: readonly OntologyIssue[]): {
    matchedFirst: AbstractControl | null;
    unmatched: OntologyIssue[];
  } {
    const messages = new Map<string, string[]>();
    const unmatched: OntologyIssue[] = [];
    let matchedFirst: AbstractControl | null = null;
    for (const issue of issues) {
      const controls = issue.subjectIri ? this.controls.get(issue.subjectIri) : undefined;
      if (!issue.subjectIri || !controls) {
        unmatched.push(issue);
        continue;
      }
      matchedFirst ??= controls[0];
      messages.set(issue.subjectIri, [...(messages.get(issue.subjectIri) ?? []), issue.message]);
    }
    for (const [iri, list] of messages) {
      for (const control of this.controls.get(iri) ?? []) {
        control.setErrors({ server: list.join('; ') });
      }
    }
    return { matchedFirst, unmatched };
  }
}

function severityOf(value: string): EditorDiagnostic['severity'] {
  const lower = value.toLowerCase();
  return lower === 'warning' || lower === 'info' ? lower : 'error';
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/**
 * Turns issues into editor diagnostics. An issue with a line sits at that line and column. Other issues sit
 * at the first occurrence of their subject IRI in `text`, or at offset 0.
 */
export function issuesToDiagnostics(text: string, issues: readonly OntologyIssue[]): EditorDiagnostic[] {
  const lines = text.split('\n');
  return issues.map((issue) => {
    const { from, to } =
      issue.line != null
        ? spanAt(text, lines, issue.line, issue.column ?? 1)
        : subjectSpan(text, issue.subjectIri);
    return { from, to, message: issue.message, severity: severityOf(issue.severity) };
  });
}

function subjectSpan(text: string, subjectIri: string | null): { from: number; to: number } {
  const at = subjectIri ? text.indexOf(subjectIri) : -1;
  return at >= 0 && subjectIri ? { from: at, to: at + subjectIri.length } : { from: 0, to: 0 };
}

/**
 * The span of the word at a 1-based line and column. The span clamps the line to the last line and the column to
 * the line length. A word is a run of non-space characters, or the one space at the column. An empty line gives
 * an empty span.
 */
function spanAt(text: string, lines: readonly string[], line: number, column: number): { from: number; to: number } {
  const row = clamp(line, 1, lines.length) - 1;
  let lineStart = 0;
  for (let i = 0; i < row; i++) {
    lineStart += lines[i].length + 1;
  }
  const content = lines[row];
  const from = lineStart + clamp(column, 1, Math.max(content.length, 1)) - 1;
  const lineEnd = lineStart + content.length;
  let to = from;
  while (to < lineEnd && !/\s/.test(text[to])) {
    to++;
  }
  return { from, to: to === from && from < lineEnd ? from + 1 : to };
}
