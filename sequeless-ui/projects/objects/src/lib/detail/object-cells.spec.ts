/*
 * Contract under test (lib/detail/object-cells.ts, pure): `buildSections` turns a type and an object into the
 * read view's sections. Fields keep their display order and sit under their group, with "Details" for none.
 * The title property is left out. Relationships show `references` labels as chips, with bare ids when no
 * reference is given, and the other-side references under their own marker. `formatValue` writes each value
 * as the read view shows it.
 */
import type { BusinessObjectResponse, ReferenceResponse, TypeDetailResponse } from '@sequeless/core-api';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';

import { buildSections, CHIP_LIMIT, formatValue, OTHER_SIDE_MARKER } from './object-cells';

const TYPE: TypeDetailResponse = PROJECT_TYPE_DETAIL;
const OBJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';

function objectWith(
  properties: Record<string, unknown>,
  references?: BusinessObjectResponse['references'],
): BusinessObjectResponse {
  return {
    id: OBJECT_ID,
    type: 'Project',
    typeIri: TYPE.iri,
    version: 1,
    state: 'Open',
    properties,
    audit: {
      createdAt: '2026-09-01T10:00:00Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-01T10:00:00Z',
      updatedBy: 'anonymous',
    },
    references,
  };
}

const NO_DERIVED = {};

function cellNames(sections: ReturnType<typeof buildSections>, title: string): string[] {
  return sections.find((section) => section.title === title)?.cells.map((cell) => cell.name) ?? [];
}

describe('buildSections', () => {
  it('puts ungrouped fields under Details and the General fields under General', () => {
    const sections = buildSections(TYPE, objectWith({ title: ['Apollo'] }), NO_DERIVED, 'title');

    expect(sections.map((section) => section.title)).toEqual(['Details', 'General']);
  });

  it('leaves the title property out of the sections', () => {
    const sections = buildSections(TYPE, objectWith({ title: ['Apollo'] }), NO_DERIVED, 'title');

    expect(cellNames(sections, 'General')).toEqual(['description']);
  });

  it('keeps the display order of the fields inside a section', () => {
    const sections = buildSections(TYPE, objectWith({}), NO_DERIVED, 'title');

    expect(cellNames(sections, 'Details')).toEqual([
      'hasTask',
      'status',
      'openTaskCount',
      'totalEstimatedHours',
      'owner',
    ]);
  });

  it('marks a worked-out field as computed', () => {
    const sections = buildSections(TYPE, objectWith({ openTaskCount: [3] }), NO_DERIVED, 'title');
    const cell = sections.flatMap((section) => section.cells).find((c) => c.name === 'openTaskCount');

    expect(cell?.marker).toBe('computed');
    expect(cell?.texts).toEqual(['3']);
    expect(cell?.numeric).toBe(true);
  });

  it('marks an empty field as empty', () => {
    const sections = buildSections(TYPE, objectWith({}), NO_DERIVED, 'title');
    const status = sections.flatMap((section) => section.cells).find((c) => c.name === 'status');

    expect(status?.kind).toBe('empty');
  });

  it('gives a long description the long kind', () => {
    const description = 'A description that is well over forty-eight characters long for the page.';
    const sections = buildSections(TYPE, objectWith({ description: [description] }), NO_DERIVED, 'title');
    const cell = sections.flatMap((section) => section.cells).find((c) => c.name === 'description');

    expect(cell?.kind).toBe('long');
  });

  it('shows the reference labels of a relationship as chips', () => {
    const references = { owner: { id: 'p-1', type: 'Person', label: 'Ada' } };
    const sections = buildSections(TYPE, objectWith({ owner: ['p-1'] }, references), NO_DERIVED, 'title');
    const owner = sections.flatMap((section) => section.cells).find((c) => c.name === 'owner');

    expect(owner?.kind).toBe('chips');
    expect(owner?.chips).toEqual([{ type: 'Person', id: 'p-1', text: 'Ada' }]);
  });

  it('shows an unlabelled reference as Unnamed with its type', () => {
    const references = { owner: { id: 'p-1', type: 'Person', label: null } };
    const sections = buildSections(TYPE, objectWith({ owner: ['p-1'] }, references), NO_DERIVED, 'title');
    const owner = sections.flatMap((section) => section.cells).find((c) => c.name === 'owner');

    expect(owner?.chips[0]?.text).toBe('Unnamed Person');
  });

  it('shows the bare id of a relationship with no references, linked to its target type', () => {
    const sections = buildSections(TYPE, objectWith({ owner: ['p-2'] }), NO_DERIVED, 'title');
    const owner = sections.flatMap((section) => section.cells).find((c) => c.name === 'owner');

    expect(owner?.chips).toEqual([{ type: 'Person', id: 'p-2', text: 'p-2' }]);
  });

  it('shows the references from the other side under their marker when nothing is set here', () => {
    const derived: Record<string, ReferenceResponse[]> = {
      owner: [{ id: 'p-3', type: 'Person', label: 'Grace' }],
    };
    const sections = buildSections(TYPE, objectWith({}), derived, 'title');
    const owner = sections.flatMap((section) => section.cells).find((c) => c.name === 'owner');

    expect(owner?.kind).toBe('chips');
    expect(owner?.marker).toBe(OTHER_SIDE_MARKER);
    expect(owner?.chips).toEqual([{ type: 'Person', id: 'p-3', text: 'Grace' }]);
  });

  it('keeps the chip limit at six', () => {
    expect(CHIP_LIMIT).toBe(6);
  });
});

describe('formatValue', () => {
  it('writes booleans as Yes and No', () => {
    expect(formatValue('BOOLEAN', 'true')).toBe('Yes');
    expect(formatValue('BOOLEAN', 'false')).toBe('No');
  });

  it('groups numbers and keeps up to six decimals', () => {
    expect(formatValue('DECIMAL', '1234.5')).toBe(
      new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(1234.5),
    );
  });

  it('formats a plain date in local time so it does not move a day', () => {
    expect(formatValue('DATE', '2026-09-01')).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(2026, 8, 1)),
    );
  });

  it('formats a time of day', () => {
    expect(formatValue('TIME', '13:45:00')).toBe(
      new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(new Date(2000, 0, 1, 13, 45, 0)),
    );
  });

  it('formats a date and time, and keeps a value that is not a date', () => {
    const instant = new Date('2026-09-01T10:00:00Z');
    expect(formatValue('DATE_TIME', instant.toISOString())).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(instant),
    );
    expect(formatValue('DATE_TIME', 'not a date')).toBe('not a date');
  });

  it('leaves text as it is', () => {
    expect(formatValue('STRING', 'Open')).toBe('Open');
  });
});
