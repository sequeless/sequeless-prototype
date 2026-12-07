/*
 * Contract [CORE-REFERENCES]: a relationship value is either today's bare id string or a
 * reference object, single or in a list. referenceId and referenceIds read both forms.
 * referenceLabel and referenceLabels prefer the references map and fall back to properties.
 * Odd shapes never throw: they yield null or an empty list.
 */
import type { BusinessObjectResponse, ReferenceResponse, ReferenceValue } from './index';
import {
  asReference,
  asReferenceList,
  referenceId,
  referenceIds,
  referenceLabel,
  referenceLabels,
} from './references';

const TASK_ID = '3f1c2a8e-5b7d-4e0f-9a61-2c4d8e6f0b13';
const PROJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';
const PERSON_ID = '8a2d4f6b-1c3e-4a5b-9d7f-0e2c4a6b8d10';

const ALPHA: ReferenceResponse = { id: PROJECT_ID, type: 'Project', label: 'Alpha' };

function row(overrides: Partial<BusinessObjectResponse> = {}): BusinessObjectResponse {
  return {
    id: TASK_ID,
    type: 'Task',
    typeIri: 'https://example.org/ontology#Task',
    version: 0,
    state: null,
    properties: {},
    audit: {
      createdAt: '2026-09-28T10:15:30Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-28T10:15:30Z',
      updatedBy: 'anonymous',
    },
    ...overrides,
  };
}

describe('references', () => {
  it('asReferenceList and asReference narrow a single value and an array', () => {
    const list: ReferenceValue = [ALPHA, { id: PERSON_ID, type: 'Person', label: 'Ann' }];

    expect(asReferenceList(ALPHA)).toEqual([ALPHA]);
    expect(asReference(ALPHA)).toEqual(ALPHA);
    expect(asReferenceList(list)).toEqual(list);
    expect(asReference(list)).toEqual(ALPHA);
    expect(asReferenceList(undefined)).toEqual([]);
    expect(asReference(undefined)).toBeNull();
  });

  it('reads a reference object', () => {
    const task = row({
      properties: { belongsToProject: PROJECT_ID },
      references: { belongsToProject: ALPHA },
    });

    expect(referenceId(ALPHA)).toBe(PROJECT_ID);
    expect(referenceLabel(task, 'belongsToProject')).toBe('Alpha');
    expect(referenceLabels(task, 'belongsToProject')).toEqual(['Alpha']);
  });

  it('falls back to the bare id', () => {
    const task = row({ properties: { belongsToProject: PROJECT_ID } });

    expect(referenceId(PROJECT_ID)).toBe(PROJECT_ID);
    expect(referenceIds(PROJECT_ID)).toEqual([PROJECT_ID]);
    expect(referenceLabel(task, 'belongsToProject')).toBe(PROJECT_ID);
    expect(referenceLabels(task, 'belongsToProject')).toEqual([PROJECT_ID]);
  });

  it('uses the id when the label is null', () => {
    const unlabelled: ReferenceResponse = { id: PROJECT_ID, type: 'Project', label: null };
    const task = row({
      properties: { belongsToProject: PROJECT_ID },
      references: { belongsToProject: unlabelled },
    });

    expect(referenceLabel(task, 'belongsToProject')).toBe(PROJECT_ID);
    expect(referenceLabels(task, 'belongsToProject')).toEqual([PROJECT_ID]);
  });

  it('reads a list', () => {
    const task = row({
      properties: { assignedTo: [PERSON_ID, PROJECT_ID] },
      references: {
        assignedTo: [
          { id: PERSON_ID, type: 'Person', label: 'Ann' },
          { id: PROJECT_ID, type: 'Person', label: null },
        ],
      },
    });

    expect(referenceIds(task.references?.['assignedTo'])).toEqual([PERSON_ID, PROJECT_ID]);
    expect(referenceLabel(task, 'assignedTo')).toBe('Ann');
    expect(referenceLabels(task, 'assignedTo')).toEqual(['Ann', PROJECT_ID]);
  });

  it('returns null and [] for odd shapes', () => {
    const odd = row({
      properties: { belongsToProject: 42 },
      references: { weird: 'PROJECT' as unknown as ReferenceValue },
    });

    expect(referenceId(42)).toBeNull();
    expect(referenceId({ label: 'no id' })).toBeNull();
    expect(referenceId([ALPHA])).toBeNull();
    expect(referenceIds(42)).toEqual([]);
    expect(referenceIds(null)).toEqual([]);
    expect(referenceIds({ nope: true })).toEqual([]);
    expect(referenceLabel(odd, 'belongsToProject')).toBeNull();
    expect(referenceLabels(odd, 'belongsToProject')).toEqual([]);
    expect(referenceLabels(odd, 'weird')).toEqual([]);
    expect(referenceLabel(row(), 'missing')).toBeNull();
    expect(referenceLabels(row(), 'missing')).toEqual([]);
  });
});
