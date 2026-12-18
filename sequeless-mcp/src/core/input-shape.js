/**
 * Input schemas and input splitting for one operation (D34, S7). Descriptions never hold an IRI:
 * a type is named by its local name.
 */
import { XSD } from './vocab.js';

/** Scalar schemas of the xsd types the MCP advertises. */
const XSD_SCHEMAS = {
  string: { type: 'string' },
  integer: { type: 'integer' },
  long: { type: 'integer' },
  decimal: { type: 'number' },
  double: { type: 'number' },
  boolean: { type: 'boolean' },
  date: { type: 'string', format: 'date' },
  time: { type: 'string', format: 'time' },
  dateTime: { type: 'string', format: 'date-time' },
  duration: { type: 'string', format: 'duration' },
  anyURI: { type: 'string', format: 'uri' },
};

/** The text after the last '#' or '/' of an IRI. */
function localName(iri) {
  const cut = Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/'));
  return cut >= 0 ? iri.slice(cut + 1) : iri;
}

/** A copy of the schema for a known xsd range, with the description when given; null otherwise. */
function knownDatatype(range, description) {
  if (!range.startsWith(XSD)) return null;
  const local = range.slice(XSD.length);
  if (!Object.hasOwn(XSD_SCHEMAS, local)) return null;
  return description ? { ...XSD_SCHEMAS[local], description } : { ...XSD_SCHEMAS[local] };
}

/**
 * Inside a nested object a datatype or link value is a list when api:multiple is true and a bare
 * scalar when it is false, as the server requires. With no api:multiple it may be either (D34).
 */
function wrap(scalar, nested, multiple) {
  if (!nested) return scalar;
  if (multiple === true) return { type: 'array', items: scalar };
  if (multiple === false) return scalar;
  return { anyOf: [scalar, { type: 'array', items: scalar }] };
}

/**
 * The object schema of a nested class; its required list holds the writable required properties.
 * @param {import('./types.js').ClassModel} cls
 * @param {Set<string>} path class ids on the current path, including this one
 * @param {string} [description]
 */
function objectSchema(cls, path, description) {
  const writable = cls.properties.filter((property) => property.writable);
  const properties = Object.fromEntries(
    writable.map((property) => [property.name, propertySchema(property, true, path)]),
  );
  const schema = { type: 'object', properties, additionalProperties: false };
  if (description) schema.description = description;
  const required = writable.filter((property) => property.required).map((property) => property.name);
  if (required.length > 0) schema.required = required;
  return schema;
}

/** A class-kind property: a nested object, or the D20 description when the class is already on the path. */
function classSchema(property, path) {
  const cls = property.rangeClass;
  if (!cls) return { description: `A value of type ${localName(property.range ?? '')}.` };
  if (path.has(cls.id)) return { description: `A value of type ${cls.title}.` };
  return objectSchema(cls, new Set(path).add(cls.id), property.title);
}

/**
 * The schema of one property.
 * @param {import('./types.js').PropertyModel} property
 * @param {boolean} nested true inside a nested object
 * @param {Set<string>} path class ids on the current path (D20)
 * @returns {object}
 */
function propertySchema(property, nested, path) {
  const range = property.range ?? '';
  switch (property.kind) {
    case 'class':
      return classSchema(property, path);
    case 'link': {
      const target = property.rangeTitle || localName(range);
      return wrap({ type: 'string', description: `The id of a ${target}.` }, nested, property.multiple);
    }
    case 'datatype': {
      const scalar = knownDatatype(range, property.title)
        ?? { description: `A value of type ${localName(range)}.` };
      return wrap(scalar, nested, property.multiple);
    }
    default: {
      const name = property.rangeTitle || localName(range);
      return { description: `A value of type ${name}.` };
    }
  }
}

/**
 * The JSON Schema for the input of one operation: template variables first, then the writable
 * properties of the expected class. Top-level envelope keys keep plain schemas (D34).
 * @param {import('./types.js').Operation} op
 * @returns {import('./types.js').InputShape}
 */
export function inputShape(op) {
  const properties = {};
  const required = [];
  for (const mapping of op.mappings) {
    properties[mapping.variable] = { type: 'string', description: mapping.description };
    if (mapping.required) required.push(mapping.variable);
  }
  if (op.expects) {
    const path = new Set([op.expects.id]);
    for (const property of op.expects.properties) {
      if (!property.writable) continue;
      properties[property.name] = propertySchema(property, false, path);
      if (property.required) required.push(property.name);
    }
  }
  const shape = { type: 'object', properties, additionalProperties: false };
  if (required.length > 0) shape.required = required;
  return shape;
}

function fail(title) {
  return { ok: false, error: { title } };
}

/**
 * Splits a caller's input into template variables and a body. Values pass through unchanged (D34).
 * Only required variables and unknown keys are checked; the server validates the body.
 * @param {import('./types.js').Operation} op
 * @param {Record<string, unknown>} input
 */
export function splitInput(op, input) {
  const given = input ?? {};
  const has = (key) => Object.hasOwn(given, key) && given[key] !== undefined && given[key] !== null;
  const variableNames = new Set(op.mappings.map((mapping) => mapping.variable));
  const variableEntries = [];
  for (const mapping of op.mappings) {
    if (has(mapping.variable)) {
      const value = given[mapping.variable];
      // A URL parser removes a '.' or '..' segment, encoded or not, so the request would reach another resource.
      if (value === '.' || value === '..') {
        return fail(`The input ${mapping.variable} cannot be . or ..`);
      }
      variableEntries.push([mapping.variable, value]);
    } else if (mapping.required) {
      return fail(`The input ${mapping.variable} is required.`);
    }
  }
  const writable = op.expects
    ? new Set(op.expects.properties.filter((property) => property.writable).map((property) => property.name))
    : null;
  const bodyEntries = [];
  for (const key of Object.keys(given)) {
    if (variableNames.has(key)) continue;
    if (writable?.has(key)) {
      bodyEntries.push([key, given[key]]);
      continue;
    }
    return fail(`The input ${key} is not accepted.`);
  }
  return {
    ok: true,
    variables: Object.fromEntries(variableEntries),
    body: writable ? Object.fromEntries(bodyEntries) : null,
  };
}
