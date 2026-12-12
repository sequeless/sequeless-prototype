import type { Datatype } from './model';

export const SQ_NS = 'https://sequeless.org/ns/meta#';

export const SQ = {
  // Base terms for property and class metadata.
  label: 'https://sequeless.org/ns/meta#label',
  displayOrder: 'https://sequeless.org/ns/meta#displayOrder',
  displayGroup: 'https://sequeless.org/ns/meta#displayGroup',
  hidden: 'https://sequeless.org/ns/meta#hidden',
  facet: 'https://sequeless.org/ns/meta#facet',
  indexed: 'https://sequeless.org/ns/meta#indexed',
  searchable: 'https://sequeless.org/ns/meta#searchable',
  readOnly: 'https://sequeless.org/ns/meta#readOnly',
  displayLabel: 'https://sequeless.org/ns/meta#displayLabel',
  abstract: 'https://sequeless.org/ns/meta#abstract',
  // Derived properties
  derivedBy: 'https://sequeless.org/ns/meta#derivedBy',
  function: 'https://sequeless.org/ns/meta#function',
  over: 'https://sequeless.org/ns/meta#over',
  via: 'https://sequeless.org/ns/meta#via',
  of: 'https://sequeless.org/ns/meta#of',
  filter: 'https://sequeless.org/ns/meta#filter',
  property: 'https://sequeless.org/ns/meta#property',
  operator: 'https://sequeless.org/ns/meta#operator',
  value: 'https://sequeless.org/ns/meta#value',
  pluginName: 'https://sequeless.org/ns/meta#pluginName',
  // Structural classes
  Rollup: 'https://sequeless.org/ns/meta#Rollup',
  Plugin: 'https://sequeless.org/ns/meta#Plugin',
  Criterion: 'https://sequeless.org/ns/meta#Criterion',
  // sq:function individuals
  count: 'https://sequeless.org/ns/meta#count',
  sum: 'https://sequeless.org/ns/meta#sum',
  min: 'https://sequeless.org/ns/meta#min',
  max: 'https://sequeless.org/ns/meta#max',
  avg: 'https://sequeless.org/ns/meta#avg',
  // sq:operator individuals
  eq: 'https://sequeless.org/ns/meta#eq',
  ne: 'https://sequeless.org/ns/meta#ne',
  in: 'https://sequeless.org/ns/meta#in',
  lt: 'https://sequeless.org/ns/meta#lt',
  lte: 'https://sequeless.org/ns/meta#lte',
  gt: 'https://sequeless.org/ns/meta#gt',
  gte: 'https://sequeless.org/ns/meta#gte',
  contains: 'https://sequeless.org/ns/meta#contains',
  startsWith: 'https://sequeless.org/ns/meta#startsWith',
  isNull: 'https://sequeless.org/ns/meta#isNull',
  notNull: 'https://sequeless.org/ns/meta#notNull',
  // State machines and automation
  appliesTo: 'https://sequeless.org/ns/meta#appliesTo',
  initialState: 'https://sequeless.org/ns/meta#initialState',
  state: 'https://sequeless.org/ns/meta#state',
  transition: 'https://sequeless.org/ns/meta#transition',
  name: 'https://sequeless.org/ns/meta#name',
  from: 'https://sequeless.org/ns/meta#from',
  to: 'https://sequeless.org/ns/meta#to',
  trigger: 'https://sequeless.org/ns/meta#trigger',
  guard: 'https://sequeless.org/ns/meta#guard',
  guardMessage: 'https://sequeless.org/ns/meta#guardMessage',
  action: 'https://sequeless.org/ns/meta#action',
  expression: 'https://sequeless.org/ns/meta#expression',
  type: 'https://sequeless.org/ns/meta#type',
  properties: 'https://sequeless.org/ns/meta#properties',
  url: 'https://sequeless.org/ns/meta#url',
  method: 'https://sequeless.org/ns/meta#method',
  body: 'https://sequeless.org/ns/meta#body',
  message: 'https://sequeless.org/ns/meta#message',
  // Structural classes
  StateMachine: 'https://sequeless.org/ns/meta#StateMachine',
  State: 'https://sequeless.org/ns/meta#State',
  Transition: 'https://sequeless.org/ns/meta#Transition',
  SetProperty: 'https://sequeless.org/ns/meta#SetProperty',
  CreateObject: 'https://sequeless.org/ns/meta#CreateObject',
  PropertyAssignment: 'https://sequeless.org/ns/meta#PropertyAssignment',
  Webhook: 'https://sequeless.org/ns/meta#Webhook',
  Log: 'https://sequeless.org/ns/meta#Log',
  // Event-driven triggers and materialisation
  watch: 'https://sequeless.org/ns/meta#watch',
  after: 'https://sequeless.org/ns/meta#after',
  signalName: 'https://sequeless.org/ns/meta#signalName',
  materialised: 'https://sequeless.org/ns/meta#materialised',
  // sq:trigger individuals
  UserAction: 'https://sequeless.org/ns/meta#UserAction',
  OnChange: 'https://sequeless.org/ns/meta#OnChange',
  Timer: 'https://sequeless.org/ns/meta#Timer',
  ExternalSignal: 'https://sequeless.org/ns/meta#ExternalSignal',
} as const;

export const OWL = {
  Class: 'http://www.w3.org/2002/07/owl#Class',
  DatatypeProperty: 'http://www.w3.org/2002/07/owl#DatatypeProperty',
  ObjectProperty: 'http://www.w3.org/2002/07/owl#ObjectProperty',
  Restriction: 'http://www.w3.org/2002/07/owl#Restriction',
  onProperty: 'http://www.w3.org/2002/07/owl#onProperty',
  cardinality: 'http://www.w3.org/2002/07/owl#cardinality',
  minCardinality: 'http://www.w3.org/2002/07/owl#minCardinality',
  maxCardinality: 'http://www.w3.org/2002/07/owl#maxCardinality',
  inverseOf: 'http://www.w3.org/2002/07/owl#inverseOf',
  TransitiveProperty: 'http://www.w3.org/2002/07/owl#TransitiveProperty',
} as const;

export const RDF = {
  type: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type',
} as const;

export const RDFS = {
  domain: 'http://www.w3.org/2000/01/rdf-schema#domain',
  range: 'http://www.w3.org/2000/01/rdf-schema#range',
  subClassOf: 'http://www.w3.org/2000/01/rdf-schema#subClassOf',
  label: 'http://www.w3.org/2000/01/rdf-schema#label',
} as const;

export const XSD = {
  nonNegativeInteger: 'http://www.w3.org/2001/XMLSchema#nonNegativeInteger',
  string: 'http://www.w3.org/2001/XMLSchema#string',
  boolean: 'http://www.w3.org/2001/XMLSchema#boolean',
  integer: 'http://www.w3.org/2001/XMLSchema#integer',
  long: 'http://www.w3.org/2001/XMLSchema#long',
  decimal: 'http://www.w3.org/2001/XMLSchema#decimal',
  double: 'http://www.w3.org/2001/XMLSchema#double',
  date: 'http://www.w3.org/2001/XMLSchema#date',
  time: 'http://www.w3.org/2001/XMLSchema#time',
  dateTime: 'http://www.w3.org/2001/XMLSchema#dateTime',
  duration: 'http://www.w3.org/2001/XMLSchema#duration',
  anyURI: 'http://www.w3.org/2001/XMLSchema#anyURI',
} as const;

export const DATATYPE_TO_XSD: Readonly<Record<Datatype, string>> = {
  STRING: 'http://www.w3.org/2001/XMLSchema#string',
  BOOLEAN: 'http://www.w3.org/2001/XMLSchema#boolean',
  INTEGER: 'http://www.w3.org/2001/XMLSchema#integer',
  LONG: 'http://www.w3.org/2001/XMLSchema#long',
  DECIMAL: 'http://www.w3.org/2001/XMLSchema#decimal',
  DOUBLE: 'http://www.w3.org/2001/XMLSchema#double',
  DATE: 'http://www.w3.org/2001/XMLSchema#date',
  TIME: 'http://www.w3.org/2001/XMLSchema#time',
  DATE_TIME: 'http://www.w3.org/2001/XMLSchema#dateTime',
  DURATION: 'http://www.w3.org/2001/XMLSchema#duration',
  ANY_URI: 'http://www.w3.org/2001/XMLSchema#anyURI',
};

const XSD_TO_DATATYPE: Record<string, Datatype> = (() => {
  const result: Record<string, Datatype> = {};
  for (const [datatype, iri] of Object.entries(DATATYPE_TO_XSD)) {
    result[iri] = datatype as Datatype;
  }
  return result;
})();

export function xsdToDatatype(iri: string): Datatype {
  return XSD_TO_DATATYPE[iri] ?? 'STRING';
}
