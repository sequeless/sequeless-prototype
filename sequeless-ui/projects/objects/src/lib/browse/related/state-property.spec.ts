/*
 * Contract [OBJ-BROWSE-STATE] (browse/related/state-property.ts): the state is one more property for a type with a
 * state machine. Its text is the label the state list gives.
 */
import type { BusinessObjectResponse, TypeDetailResponse } from '@sequeless/core-api';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';
import { describe, expect, it } from 'vitest';

import { isStateProperty, stateColumns, stateLabel, stateProperties, stateText } from './state-property';

const TYPE: TypeDetailResponse = PROJECT_TYPE_DETAIL;

function row(state: string | null): BusinessObjectResponse {
  return {
    id: 'p1',
    type: 'Project',
    typeIri: TYPE.iri,
    version: 1,
    state,
    properties: {},
    audit: { createdAt: '', createdBy: '', updatedAt: '', updatedBy: '' },
  };
}

describe('stateProperties', () => {
  it('builds the pseudo property only with a state machine', () => {
    const [property] = stateProperties(TYPE);

    expect(stateProperties(TYPE)).toHaveLength(1);
    expect(property).toMatchObject({
      kind: 'attribute',
      iri: '',
      name: 'state',
      label: 'State',
      order: -1,
      hidden: false,
      facet: true,
      readOnly: true,
      cardinalityMin: 0,
      cardinalityMax: 1,
      datatype: 'STRING',
      filterable: true,
      sortable: true,
    });
    expect(property.operators).toEqual(['eq', 'ne', 'in', 'isnull', 'notnull']);
    expect(isStateProperty(property)).toBe(true);
    expect(stateProperties({ ...TYPE, stateMachine: null })).toEqual([]);
    expect(stateProperties(null)).toEqual([]);
  });

  it('adds no State column for a type without a state machine', () => {
    expect(stateColumns({ ...TYPE, stateMachine: null })).toEqual([]);
    expect(stateColumns(TYPE)).toHaveLength(1);
  });
});

describe('state text', () => {
  it('takes the label from the state list', () => {
    expect(stateLabel(TYPE.stateMachine, 'OnHold')).toBe('On Hold');
    expect(stateText(row('Active'), TYPE.stateMachine!)).toBe('Active');
  });

  it('shows the readable form of a name missing from the list, and nothing for no state', () => {
    expect(stateLabel(TYPE.stateMachine, 'in-progress')).toBe('In progress');
    expect(stateText(row(null), TYPE.stateMachine!)).toBe('');
  });

  it('the State column is not sortable and names the Sort menu', () => {
    const [column] = stateColumns(TYPE);

    expect(column.sortable).toBe(false);
    expect(column.title).toContain('Sort');
    expect(column.text(row('Closed'))).toBe('Closed');
  });
});
