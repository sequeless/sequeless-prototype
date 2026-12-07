/*
 * Contract under test (lib/detail/object-title.ts, pure): `objectTitle(type, object)` takes the first
 * visible attribute that holds a value, else `name`, `title` or `label`, else the object id. Relationships
 * are skipped. The result names the property it came from, or null for a fallback.
 */
import type { BusinessObjectResponse, TypeDetailResponse } from '@sequeless/core-api';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';

import { objectTitle } from './object-title';

const TYPE: TypeDetailResponse = PROJECT_TYPE_DETAIL;
const OBJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';

function objectWith(properties: Record<string, unknown>): BusinessObjectResponse {
  return {
    id: OBJECT_ID,
    type: 'Project',
    typeIri: TYPE.iri,
    version: 1,
    state: null,
    properties,
    audit: {
      createdAt: '2026-09-01T10:00:00Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-01T10:00:00Z',
      updatedBy: 'anonymous',
    },
  };
}

describe('objectTitle', () => {
  it('uses the value of the first visible attribute and names its property', () => {
    const title = objectTitle(TYPE, objectWith({ title: ['Apollo'], status: 'Open' }));

    expect(title).toEqual({ text: 'Apollo', property: 'title' });
  });

  it('moves on to the next visible attribute when the first one is empty', () => {
    const title = objectTitle(TYPE, objectWith({ title: [], status: 'Open' }));

    expect(title).toEqual({ text: 'Open', property: 'status' });
  });

  it('reads a number as text', () => {
    const title = objectTitle(TYPE, objectWith({ title: [42] }));

    expect(title.text).toBe('42');
  });

  it('falls back to name, title or label when no visible attribute has a value', () => {
    const title = objectTitle(TYPE, objectWith({ title: [], status: '', name: 'Acme' }));

    expect(title).toEqual({ text: 'Acme', property: null });
  });

  it('falls back to the object id when nothing has a value', () => {
    const title = objectTitle(TYPE, objectWith({}));

    expect(title).toEqual({ text: OBJECT_ID, property: null });
  });
});
