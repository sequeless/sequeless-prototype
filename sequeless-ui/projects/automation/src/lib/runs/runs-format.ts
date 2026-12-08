/**
 * Contract (runs/runs-format.ts): pure wording for the Runs and Try it panes. `agoText` gives a relative time,
 * `outcomeText` names an outcome and `describeApiAction` words one Side effect of a dry run. Nothing here stores state.
 */
import type { ActionResponse } from '@sequeless/core-api';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const OUTCOME_TEXT = { FIRED: 'Fired', FAILED: 'Failed' } as const;

/** A relative time such as "12 min ago". An ISO time that does not parse is returned as it is. */
export function agoText(iso: string, now: Date = new Date()): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return iso;
  }
  const elapsed = now.getTime() - time;
  if (elapsed < MINUTE_MS) {
    return 'under 1 min ago';
  }
  if (elapsed < HOUR_MS) {
    return `${Math.floor(elapsed / MINUTE_MS)} min ago`;
  }
  if (elapsed < DAY_MS) {
    return `${Math.floor(elapsed / HOUR_MS)} h ago`;
  }
  return `${Math.floor(elapsed / DAY_MS)} d ago`;
}

/** The label of a run outcome. */
export function outcomeText(outcome: 'FIRED' | 'FAILED'): string {
  return OUTCOME_TEXT[outcome];
}

/** One Side effect of a dry run, worded for the Try it pane. */
export function describeApiAction(action: ActionResponse): string {
  switch (action.kind) {
    case 'LOG':
      return `Write a log line: "${action.message}"`;
    case 'WEBHOOK':
      return `${action.method} ${action.url}`;
    case 'SET_PROPERTY':
      return `${action.property} = ${action.expression ?? String(action.value)}`;
    case 'CREATE_OBJECT': {
      const count = action.properties.length;
      const article = /^[aeiou]/i.test(action.type) ? 'an' : 'a';
      return `Create ${article} ${action.type} with ${count} ${count === 1 ? 'field' : 'fields'}`;
    }
  }
}
