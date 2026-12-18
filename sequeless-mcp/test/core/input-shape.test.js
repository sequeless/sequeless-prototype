import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inputShape, splitInput } from '../../src/core/input-shape.js';

const XSD = 'http://www.w3.org/2001/XMLSchema#';
const REF = 'https://example.test/ns#';

function prop(overrides) {
  return {
    name: 'field',
    title: '',
    writable: true,
    required: false,
    kind: 'datatype',
    range: `${XSD}string`,
    rangeClass: null,
    rangeTitle: null,
    ...overrides,
  };
}

function klass(id, title, properties) {
  return { id, title, properties };
}

function op(overrides) {
  return {
    name: 'Thing.add',
    title: 'Add a Thing',
    description: 'Add the Thing.',
    method: 'POST',
    template: 'https://example.test/things',
    mappings: [],
    expects: null,
    returns: null,
    outcomes: [],
    readOnly: false,
    destructive: false,
    ...overrides,
  };
}

test('no variables and no body gives an empty object schema', () => {
  assert.deepEqual(inputShape(op({})), { type: 'object', properties: {}, additionalProperties: false });
});

test('an expected class with no writable properties gives an empty object schema', () => {
  const expects = klass('api:Thing.AddRequest', 'Thing add request', [prop({ name: 'hidden', writable: false })]);
  assert.deepEqual(inputShape(op({ expects })), { type: 'object', properties: {}, additionalProperties: false });
});

test('template variables are strings with their descriptions and are required when marked', () => {
  const shape = inputShape(op({
    mappings: [
      { variable: 'id', description: 'The id of the Thing.', required: true },
      { variable: 'expand', description: '', required: false },
    ],
  }));
  assert.deepEqual(shape, {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'The id of the Thing.' },
      expand: { type: 'string', description: '' },
    },
    required: ['id'],
    additionalProperties: false,
  });
});

test('top-level writable properties are plain schemas, required per the flag, read-only ones are left out', () => {
  const expects = klass('api:Thing.EditRequest', 'Thing edit request', [
    prop({ name: 'version', title: 'Version', required: true, range: `${XSD}long` }),
    prop({ name: 'readonlyThing', title: 'Read only', writable: false }),
  ]);
  const shape = inputShape(op({ expects }));
  assert.deepEqual(shape.properties, { version: { type: 'integer', description: 'Version' } });
  assert.deepEqual(shape.required, ['version']);
});

test('each xsd type maps to its scalar schema', () => {
  const cases = [
    ['string', { type: 'string' }],
    ['integer', { type: 'integer' }],
    ['long', { type: 'integer' }],
    ['decimal', { type: 'number' }],
    ['double', { type: 'number' }],
    ['boolean', { type: 'boolean' }],
    ['date', { type: 'string', format: 'date' }],
    ['time', { type: 'string', format: 'time' }],
    ['dateTime', { type: 'string', format: 'date-time' }],
    ['duration', { type: 'string', format: 'duration' }],
    ['anyURI', { type: 'string', format: 'uri' }],
  ];
  for (const [local, schema] of cases) {
    const expects = klass('api:T.AddRequest', 'T add request', [
      prop({ name: 'p', title: 'T', range: `${XSD}${local}` }),
    ]);
    assert.deepEqual(inputShape(op({ expects })).properties.p, { ...schema, description: 'T' }, local);
  }
});

test('an unknown datatype is described by its local name, never by its IRI', () => {
  const expects = klass('api:T.AddRequest', 'T add request', [
    prop({ name: 'rating', title: 'Rating', range: `${XSD}gYear` }),
  ]);
  const schema = inputShape(op({ expects })).properties.rating;
  assert.deepEqual(schema, { description: 'A value of type gYear.' });
});

test('a link is a string described as the id of its target, with the local-name fallback', () => {
  const expects = klass('api:T.AddRequest', 'T add request', [
    prop({ name: 'owner', title: 'Owner', kind: 'link', range: `${REF}User`, rangeTitle: 'User' }),
    prop({ name: 'sponsor', title: 'Sponsor', kind: 'link', range: `${REF}Org`, rangeTitle: null }),
  ]);
  const props = inputShape(op({ expects })).properties;
  assert.deepEqual(props.owner, { type: 'string', description: 'The id of a User.' });
  assert.deepEqual(props.sponsor, { type: 'string', description: 'The id of a Org.' });
});

test('an other-kind property is described by its range title', () => {
  const expects = klass('api:T.AddRequest', 'T add request', [
    prop({ name: 'widget', title: 'Widget', kind: 'other', range: `${REF}Widget`, rangeTitle: 'Widget' }),
  ]);
  assert.deepEqual(inputShape(op({ expects })).properties.widget, { description: 'A value of type Widget.' });
});

test('a nested class is an object with writable properties; datatype and link values take a scalar or an array', () => {
  const details = prop({
    name: 'details',
    title: 'Details',
    kind: 'class',
    range: 'api:T.Properties',
    rangeClass: klass('api:T.Properties', 'T properties', [
      prop({ name: 'label', title: 'Label', required: true, range: `${XSD}string` }),
      prop({ name: 'owner', title: 'Owner', kind: 'link', range: `${REF}User`, rangeTitle: 'User' }),
      prop({ name: 'hidden', title: 'Hidden', writable: false, range: `${XSD}string` }),
    ]),
  });
  const expects = klass('api:T.AddRequest', 'T add request', [details]);
  const schema = inputShape(op({ expects })).properties.details;
  assert.deepEqual(schema, {
    type: 'object',
    description: 'Details',
    properties: {
      label: {
        anyOf: [
          { type: 'string', description: 'Label' },
          { type: 'array', items: { type: 'string', description: 'Label' } },
        ],
      },
      owner: {
        anyOf: [
          { type: 'string', description: 'The id of a User.' },
          { type: 'array', items: { type: 'string', description: 'The id of a User.' } },
        ],
      },
    },
    required: ['label'],
    additionalProperties: false,
  });
});

test('a nested unknown datatype is wrapped too, with its local name', () => {
  const details = prop({
    name: 'details',
    title: 'Details',
    kind: 'class',
    range: 'api:T.Properties',
    rangeClass: klass('api:T.Properties', 'T properties', [
      prop({ name: 'rating', title: 'Rating', range: `${XSD}gYear` }),
    ]),
  });
  const expects = klass('api:T.AddRequest', 'T add request', [details]);
  const rating = inputShape(op({ expects })).properties.details.properties.rating;
  const described = { description: 'A value of type gYear.' };
  assert.deepEqual(rating, { anyOf: [described, { type: 'array', items: described }] });
});

test('a class already on the path follows D20 and stops the recursion', () => {
  const self = klass('api:Node.EditRequest', 'Node edit request', []);
  self.properties.push(prop({
    name: 'parent',
    title: 'Parent',
    kind: 'class',
    range: 'api:Node.EditRequest',
    rangeClass: self,
  }));
  const shape = inputShape(op({ expects: self }));
  assert.deepEqual(shape.properties.parent, { description: 'A value of type Node edit request.' });
});

test('splitInput gives the variables and the body, passing values through unchanged', () => {
  const details = { label: 'x', tags: ['a', 'b'] };
  const expects = klass('api:T.EditRequest', 'T edit request', [
    prop({ name: 'version', title: 'Version', required: true, range: `${XSD}long` }),
    prop({ name: 'details', title: 'Details', kind: 'class', range: 'api:T.Properties', rangeClass: klass('api:T.Properties', 'T properties', []) }),
  ]);
  const thing = op({
    mappings: [{ variable: 'id', description: 'The id of the Thing.', required: true }],
    expects,
  });
  const result = splitInput(thing, { id: 'a1', version: 3, details });
  assert.equal(result.ok, true);
  assert.deepEqual(result.variables, { id: 'a1' });
  assert.deepEqual(result.body, { version: 3, details });
  assert.equal(result.body.details, details);
});

test('splitInput with no body keys gives an empty body when the class is expected', () => {
  const expects = klass('api:T.FireRequest', 'Fire request', [
    prop({ name: 'expectedVersion', title: 'Expected version', required: true, range: `${XSD}long` }),
  ]);
  const thing = op({ mappings: [{ variable: 'id', description: '', required: true }], expects });
  assert.deepEqual(splitInput(thing, { id: 'a1' }), { ok: true, variables: { id: 'a1' }, body: {} });
});

test('splitInput gives a null body when no class is expected', () => {
  const thing = op({ mappings: [{ variable: 'id', description: '', required: true }] });
  assert.deepEqual(splitInput(thing, { id: 'a1' }), { ok: true, variables: { id: 'a1' }, body: null });
});

test('splitInput names a missing required variable', () => {
  const thing = op({ mappings: [{ variable: 'id', description: '', required: true }] });
  assert.deepEqual(splitInput(thing, {}), { ok: false, error: { title: 'The input id is required.' } });
});

test('splitInput names an unknown key', () => {
  const thing = op({ mappings: [{ variable: 'id', description: '', required: true }] });
  assert.deepEqual(splitInput(thing, { id: 'a1', foo: 1 }), {
    ok: false,
    error: { title: 'The input foo is not accepted.' },
  });
});

test('splitInput does not check required body keys; the server does', () => {
  const expects = klass('api:T.EditRequest', 'T edit request', [
    prop({ name: 'version', title: 'Version', required: true, range: `${XSD}long` }),
  ]);
  assert.deepEqual(splitInput(op({ expects }), {}), { ok: true, variables: {}, body: {} });
});

test('the input shape lists template variables before body properties', () => {
  const expects = klass('api:T.EditRequest', 'T edit request', [
    prop({ name: 'version', title: 'Version', required: true, range: `${XSD}long` }),
    prop({ name: 'title', title: 'Title' }),
  ]);
  const shape = inputShape(op({
    mappings: [{ variable: 'id', description: 'The id of the Thing.', required: true }],
    expects,
  }));
  assert.deepEqual(Object.keys(shape.properties), ['id', 'version', 'title']);
  assert.deepEqual(shape.required, ['id', 'version']);
});

test('splitInput treats a null required variable as missing', () => {
  const thing = op({ mappings: [{ variable: 'id', description: '', required: true }] });
  assert.deepEqual(splitInput(thing, { id: null }), { ok: false, error: { title: 'The input id is required.' } });
});

test('a nested property follows api:multiple: a list when true, a bare scalar when false', () => {
  const details = prop({
    name: 'details',
    title: 'Details',
    kind: 'class',
    range: 'api:T.Properties',
    rangeClass: klass('api:T.Properties', 'T properties', [
      prop({ name: 'tags', title: 'Tags', multiple: true }),
      prop({ name: 'owner', title: 'Owner', kind: 'link', range: `${REF}User`, rangeTitle: 'User', multiple: false }),
    ]),
  });
  const schema = inputShape(op({ expects: klass('api:T.AddRequest', 'T add request', [details]) }))
    .properties.details.properties;
  assert.deepEqual(schema.tags, { type: 'array', items: { type: 'string', description: 'Tags' } });
  assert.deepEqual(schema.owner, { type: 'string', description: 'The id of a User.' });
});

test('splitInput refuses . and .. as a template variable, which a URL parser would remove', () => {
  const thing = op({ mappings: [{ variable: 'id', description: '', required: true }] });
  for (const id of ['.', '..']) {
    assert.deepEqual(splitInput(thing, { id }), { ok: false, error: { title: 'The input id cannot be . or ..' } });
  }
});
