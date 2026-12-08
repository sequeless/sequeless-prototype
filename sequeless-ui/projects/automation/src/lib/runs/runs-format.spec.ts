/**
 * Contract (runs/runs-format.ts): relative times at minute, hour and day scale, the outcome labels, and the wording of
 * every Side effect kind a dry run can return.
 */
import type { ActionResponse } from '@sequeless/core-api';

import { agoText, describeApiAction, outcomeText } from './runs-format';

const NOW = new Date('2026-12-08T12:00:00Z');

function agoIso(ms: number): string {
  return new Date(NOW.getTime() - ms).toISOString();
}

it('agoText gives minutes, hours and days', () => {
  expect(agoText(agoIso(30_000), NOW)).toBe('under 1 min ago');
  expect(agoText(agoIso(12 * 60_000), NOW)).toBe('12 min ago');
  expect(agoText(agoIso(59 * 60_000 + 59_000), NOW)).toBe('59 min ago');
  expect(agoText(agoIso(3 * 60 * 60_000), NOW)).toBe('3 h ago');
  expect(agoText(agoIso(23 * 60 * 60_000 + 59 * 60_000), NOW)).toBe('23 h ago');
  expect(agoText(agoIso(2 * 24 * 60 * 60_000), NOW)).toBe('2 d ago');
  expect(agoText('not a date', NOW)).toBe('not a date');
});

it('outcomeText', () => {
  expect(outcomeText('FIRED')).toBe('Fired');
  expect(outcomeText('FAILED')).toBe('Failed');
});

it('describeApiAction for each kind (LOG, WEBHOOK, SET_PROPERTY with value and with expression, CREATE_OBJECT singular and plural)', () => {
  const log: ActionResponse = { kind: 'LOG', message: 'Order shipped' };
  const webhook: ActionResponse = { kind: 'WEBHOOK', url: 'https://hooks.example.org/a', method: 'POST', body: null };
  const setValue: ActionResponse = { kind: 'SET_PROPERTY', property: 'status', value: 'Done', expression: null };
  const setExpression: ActionResponse = {
    kind: 'SET_PROPERTY',
    property: 'closedOn',
    value: null,
    expression: 'now()',
  };
  const createOne: ActionResponse = {
    kind: 'CREATE_OBJECT',
    type: 'Invoice',
    properties: [{ property: 'number', value: 1, expression: null }],
  };
  const createMany: ActionResponse = {
    kind: 'CREATE_OBJECT',
    type: 'Invoice',
    properties: [
      { property: 'number', value: 1, expression: null },
      { property: 'amount', value: 0, expression: null },
    ],
  };

  expect(describeApiAction(log)).toBe('Write a log line: "Order shipped"');
  expect(describeApiAction(webhook)).toBe('POST https://hooks.example.org/a');
  expect(describeApiAction(setValue)).toBe('status = Done');
  expect(describeApiAction(setExpression)).toBe('closedOn = now()');
  expect(describeApiAction(createOne)).toBe('Create an Invoice with 1 field');
  expect(describeApiAction(createMany)).toBe('Create an Invoice with 2 fields');
  expect(describeApiAction({ ...createMany, type: 'Task' })).toBe('Create a Task with 2 fields');
});
