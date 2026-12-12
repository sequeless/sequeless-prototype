/*
 * Contract [CORE-PROBLEM-EXT]: problemErrors reads the `errors` list of an invalid-filter or
 * invalid-expression problem. currentOntologyVersion reads `currentVersion` of a stale-ontology
 * problem. Both read ApiError.raw and return [] or null for any other error.
 */
import { HttpErrorResponse } from '@angular/common/http';

import { toApiError } from './api-error';
import { currentOntologyVersion, problemErrors } from './problem-extensions';

function problem(slug: string, body: Record<string, unknown>, status = 400) {
  return toApiError(
    new HttpErrorResponse({
      status,
      statusText: 'Error',
      error: { type: `https://sequeless.org/problems/${slug}`, title: slug, ...body },
    }),
  );
}

describe('problem extensions', () => {
  describe('problemErrors', () => {
    it('reads the items of an invalid-filter problem, with nulls for unknown positions', () => {
      const error = problem('invalid-filter', {
        errors: [
          { message: 'Unexpected end of input', offset: 9, line: null, column: null, length: 0 },
          { message: 'Unknown field foo', offset: null, line: null, column: null, length: null },
        ],
      });

      expect(problemErrors(error)).toEqual([
        { message: 'Unexpected end of input', offset: 9, line: null, column: null, length: 0 },
        { message: 'Unknown field foo', offset: null, line: null, column: null, length: null },
      ]);
    });

    it('reads line and column of an invalid-expression problem', () => {
      const error = problem(
        'invalid-expression',
        { errors: [{ message: 'Bad token', line: 2, column: 4 }] },
        422,
      );

      expect(problemErrors(error)).toEqual([
        { message: 'Bad token', offset: null, line: 2, column: 4, length: null },
      ]);
    });

    it('returns [] for any other problem and for a problem without an errors list', () => {
      const other = problem('stale-object', { errors: [{ message: 'x' }] }, 409);

      expect(problemErrors(other)).toEqual([]);
      expect(problemErrors(problem('invalid-filter', {}))).toEqual([]);
    });

    it('returns [] for a legacy message error', () => {
      const error = toApiError(
        new HttpErrorResponse({
          status: 400,
          statusText: 'Bad Request',
          error: { message: 'bad' },
        }),
      );

      expect(problemErrors(error)).toEqual([]);
    });
  });

  describe('currentOntologyVersion', () => {
    it('reads currentVersion of a stale-ontology problem as a string', () => {
      const numeric = problem('stale-ontology', { currentVersion: 7 }, 409);
      const textual = problem('stale-ontology', { currentVersion: '8' }, 409);

      expect(currentOntologyVersion(numeric)).toBe('7');
      expect(currentOntologyVersion(textual)).toBe('8');
    });

    it('returns null for another problem or a stale-ontology problem without a version', () => {
      const otherSlug = problem('stale-object', { currentVersion: 7 }, 409);

      expect(currentOntologyVersion(otherSlug)).toBeNull();
      expect(currentOntologyVersion(problem('stale-ontology', {}, 409))).toBeNull();
    });
  });
});
