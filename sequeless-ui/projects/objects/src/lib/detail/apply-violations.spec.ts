/*
 * Contract under test (lib/detail/apply-violations.ts, pure): `applyViolations(form, error)` sets a `server`
 * error on the control each violation names. Create and detail share it. Violations without a property, or
 * naming no control, change nothing here.
 */
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import type { ApiError } from '@sequeless/core-api';

import { applyViolations } from './apply-violations';

function badRequest(violations: ApiError['violations']): ApiError {
  return {
    status: 400,
    kind: 'problem',
    title: 'Bad request',
    detail: null,
    slug: 'validation',
    violations,
    issues: [],
    expectedVersion: null,
    transitionName: null,
    typeIri: null,
    signalName: null,
    raw: null,
  };
}

describe('applyViolations', () => {
  it('sets a server error with the message on the control the violation names', () => {
    const form = new FormGroup({ status: new FormControl('Closed'), title: new FormControl('Apollo') });

    applyViolations(form, badRequest([{ property: 'status', propertyIri: null, message: 'not allowed' }]));

    expect(form.get('status')!.errors).toEqual({ server: 'not allowed' });
    expect(form.get('title')!.errors).toBeNull();
  });

  it('sets the error on a list control too', () => {
    const form = new FormGroup({ tags: new FormArray([new FormControl('a')]) });

    applyViolations(form, badRequest([{ property: 'tags', propertyIri: null, message: 'too many' }]));

    expect(form.get('tags')!.errors).toEqual({ server: 'too many' });
  });

  it('leaves violations without a property for the banner', () => {
    const form = new FormGroup({ status: new FormControl('Closed') });

    applyViolations(form, badRequest([{ property: null, propertyIri: null, message: 'whole object' }]));

    expect(form.get('status')!.errors).toBeNull();
  });

  it('ignores a violation that names no control', () => {
    const form = new FormGroup({ status: new FormControl('Closed') });

    applyViolations(form, badRequest([{ property: 'missing', propertyIri: null, message: 'unknown' }]));

    expect(form.controls).not.toHaveProperty('missing');
    expect(form.get('status')!.errors).toBeNull();
  });
});
