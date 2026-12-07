import type {
  AttributePropertyResponse,
  BusinessObjectResponse,
  PropertyResponse,
  StateMachineResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';

import type { BrowseExtraColumn } from '../browse-slots';
import { readable } from '../browse-text';

/** The name of the state pseudo property: the Filters, Sort and facets requests use it. */
export const STATE_PROPERTY_NAME = 'state';

const STATE_TITLE = 'The state of each object. Sort by state in the Sort menu.';

/**
 * The state as one more property. It has no IRI, so no type declares it. The API types the state as a string
 * (assumption A-STATE): filters take the short state names.
 */
const STATE_PROPERTY: AttributePropertyResponse = {
  kind: 'attribute',
  iri: '',
  name: STATE_PROPERTY_NAME,
  label: 'State',
  order: -1,
  group: null,
  hidden: false,
  facet: true,
  indexed: false,
  searchable: false,
  readOnly: true,
  cardinalityMin: 0,
  cardinalityMax: 1,
  datatype: 'STRING',
  derivation: null,
  filterable: true,
  sortable: true,
  operators: ['eq', 'ne', 'in', 'isnull', 'notnull'],
};

/** The state pseudo property, present only when the type has a state machine. */
export function stateProperties(type: TypeDetailResponse | null): readonly PropertyResponse[] {
  return type?.stateMachine ? [STATE_PROPERTY] : [];
}

/** True for the pseudo state property, which has an empty IRI. */
export function isStateProperty(property: PropertyResponse): boolean {
  return property.iri === '' && property.name === STATE_PROPERTY_NAME;
}

/** The label of a state short name, from the state list. An unknown name is shown in readable form. */
export function stateLabel(machine: StateMachineResponse | null | undefined, name: string): string {
  return machine?.states.find((state) => state.name === name)?.label ?? readable(name);
}

/** The text of a row's state; empty when the row has no state. */
export function stateText(row: BusinessObjectResponse, machine: StateMachineResponse): string {
  return row.state === null || row.state === undefined ? '' : stateLabel(machine, row.state);
}

/** The State column: shown for a type with a state machine, after the normal columns. */
export function stateColumns(type: TypeDetailResponse | null): readonly BrowseExtraColumn[] {
  const machine = type?.stateMachine;
  if (!machine) {
    return [];
  }
  return [
    {
      key: STATE_PROPERTY_NAME,
      label: 'State',
      title: STATE_TITLE,
      sortable: false,
      text: (row) => stateText(row, machine),
    },
  ];
}
