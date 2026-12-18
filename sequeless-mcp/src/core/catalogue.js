/**
 * Builds the operation catalogue from the entry point and its ApiDocumentation.
 * It reads through the HttpPort it is given and keeps only a per-call class cache.
 */
import { expandDocument } from './jsonld-expand.js';
import { isSupportedTemplate } from './template-forms.js';
import { API, APIDOC_LINK_REL, HYDRA, RDF, RDFS, XSD } from './vocab.js';

const ACCEPT = 'application/ld+json, application/json;q=0.9';
const ENTRY_READ = 'The entry point could not be read.';
const DOC_READ = 'The ApiDocumentation could not be read.';
const NO_DOC = 'The entry point names no ApiDocumentation.';
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * @param {string} title
 * @returns {Error & {toolError: {title: string}}}
 */
function toolFailure(title) {
  return Object.assign(new Error(title), { toolError: { title } });
}

/**
 * The first value of a property: its @value, else its @id. undefined when absent (D14).
 * @param {object | undefined} node
 * @param {string} iri
 * @returns {unknown}
 */
export function value(node, iri) {
  const list = node?.[iri];
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const first = list[0];
  if (first === null || typeof first !== 'object') return undefined;
  if ('@value' in first) return first['@value'];
  if ('@id' in first) return first['@id'];
  return undefined;
}

/**
 * The node objects under a property; an empty array when absent (D14).
 * @param {object | undefined} node
 * @param {string} iri
 * @returns {object[]}
 */
export function children(node, iri) {
  const list = node?.[iri];
  if (!Array.isArray(list)) return [];
  return list.filter((item) => item !== null && typeof item === 'object' && !('@value' in item));
}

/**
 * Resolves the part of a template before its first brace against the document URL and keeps the
 * rest unchanged (D13). A template string is not an IRI, and `new URL` would encode its braces.
 * @param {string} template
 * @param {string} documentUrl
 * @returns {string}
 */
export function resolveTemplate(template, documentUrl) {
  const brace = template.indexOf('{');
  if (brace < 0) return new URL(template, documentUrl).href;
  return new URL(template.slice(0, brace), documentUrl).href + template.slice(brace);
}

/** @param {object} node @returns {string[]} */
function typesOf(node) {
  return Array.isArray(node?.['@type']) ? node['@type'] : [];
}

/** @param {string} iri @returns {string} the text after the last '#' or '/' */
function localName(iri) {
  const cut = Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/'));
  return cut < 0 ? iri : iri.slice(cut + 1);
}

/**
 * Reads one document: GET with the discovery Accept header, a non-2xx or truncated body, a body
 * that is not JSON and an expansion failure all raise the document's own read error.
 * @param {{request: Function}} http
 * @param {string} url
 * @param {string} title
 * @returns {Promise<{expanded: object[], headers: Record<string,string>}>}
 */
async function readDocument(http, url, title) {
  let response;
  try {
    response = await http.request({ method: 'GET', url, headers: { Accept: ACCEPT } });
  } catch {
    throw toolFailure(title);
  }
  if (response.status < 200 || response.status > 299 || response.truncated) throw toolFailure(title);
  let json;
  try {
    json = JSON.parse(response.body);
  } catch {
    throw toolFailure(title);
  }
  try {
    return { expanded: await expandDocument(json, url), headers: response.headers ?? {} };
  } catch {
    throw toolFailure(title);
  }
}

/**
 * The ApiDocumentation URL: the first Link header part whose rel list holds the full apidoc IRI,
 * else the entry point's hydra:apiDocumentation.
 * @param {Record<string,string>} headers
 * @param {object} entry the expanded entry point node
 * @param {string} entrypoint
 * @returns {string}
 */
function apiDocumentationUrl(headers, entry, entrypoint) {
  const link = headers.link;
  if (typeof link === 'string') {
    for (const part of link.split(',')) {
      const target = /<([^>]*)>/.exec(part);
      const rel = /rel\s*=\s*(?:"([^"]*)"|([^\s;,]+))/i.exec(part);
      if (!target || !rel) continue;
      if (!(rel[1] ?? rel[2]).split(/\s+/).includes(APIDOC_LINK_REL)) continue;
      try {
        return new URL(target[1], entrypoint).href;
      } catch {
        // an unusable target does not qualify; the next part may
      }
    }
  }
  const named = value(entry, HYDRA + 'apiDocumentation');
  if (typeof named !== 'string') throw toolFailure(NO_DOC);
  return named;
}

/**
 * Builds the operations of the API.
 * @param {object} entry the expanded entry point node
 * @param {object} apidoc the expanded ApiDocumentation node
 * @param {string} entrypoint
 * @param {(message: string) => void} warn
 * @returns {object[]}
 */
function operationsOf(entry, apidoc, entrypoint, warn) {
  const classes = new Map();
  for (const node of children(apidoc, HYDRA + 'supportedClass')) {
    if (typeof node['@id'] === 'string') classes.set(node['@id'], node);
  }
  const entryClass = classes.get(API + 'EntryPoint');
  if (!entryClass) return [];

  const models = new Map();

  /** The class title from the list, else the local name of its IRI. Never null. */
  const titleOf = (iri) => {
    const node = classes.get(iri);
    return node ? (value(node, HYDRA + 'title') ?? localName(iri)) : localName(iri);
  };

  /** One property of a class model (D14, A5). */
  const propertyModel = (sp, name) => {
    const prop = children(sp, HYDRA + 'property')[0];
    const types = typesOf(prop);
    const range = value(prop, RDFS + 'range') ?? null;
    let kind = 'other';
    let rangeClass = null;
    let rangeTitle = range === null ? '' : titleOf(range);
    if (types.includes(HYDRA + 'Link')) {
      kind = 'link';
    } else if (types.includes(RDF + 'Property') && range !== null && range.startsWith(XSD)) {
      kind = 'datatype';
      rangeTitle = null;
    } else if (types.includes(RDF + 'Property') && range !== null && classes.has(range)) {
      kind = 'class';
      rangeClass = classModel(range);
      rangeTitle = null;
    }
    return {
      name,
      title: value(sp, HYDRA + 'title') ?? '',
      writable: value(sp, HYDRA + 'writable') === true,
      required: value(sp, HYDRA + 'required') === true,
      multiple: typeof value(sp, API + 'multiple') === 'boolean' ? value(sp, API + 'multiple') : null,
      kind,
      range,
      rangeClass,
      rangeTitle,
    };
  };

  /**
   * A class model, cached by IRI before its properties are read, so that a cycle returns the
   * same object (D20 stops the schema walk later).
   */
  const classModel = (iri) => {
    if (models.has(iri)) return models.get(iri);
    const node = classes.get(iri);
    if (!node) return null;
    const model = { id: iri, title: value(node, HYDRA + 'title') ?? localName(iri), properties: [] };
    models.set(iri, model);
    for (const sp of children(node, HYDRA + 'supportedProperty')) {
      const name = value(sp, API + 'name');
      if (name !== undefined) model.properties.push(propertyModel(sp, name));
    }
    return model;
  };

  const operations = [];
  const names = new Set();
  for (const sp of children(entryClass, HYDRA + 'supportedProperty')) {
    const link = children(sp, HYDRA + 'property')[0];
    if (!link || !typesOf(link).includes(HYDRA + 'TemplatedLink')) continue;
    const key = link['@id'];
    const tmpl = children(entry, key)[0];
    if (!tmpl || !typesOf(tmpl).includes(HYDRA + 'IriTemplate')) {
      warn(`Dropped the link ${localName(String(key))}: the entry point has no URI template for it.`);
      continue;
    }
    for (const op of children(link, HYDRA + 'supportedOperation')) {
      const name = value(op, API + 'name');
      if (name === undefined) {
        warn('Dropped an operation with no api:name.');
        continue;
      }
      const raw = value(tmpl, HYDRA + 'template');
      if (typeof raw !== 'string' || !isSupportedTemplate(raw)) {
        warn(`Dropped the operation ${name}: its URI template is not supported.`);
        continue;
      }
      const method = value(op, HYDRA + 'method');
      if (typeof method !== 'string' || !METHODS.has(method)) {
        warn(`Dropped the operation ${name}: its method is not supported.`);
        continue;
      }
      const mappings = children(tmpl, HYDRA + 'mapping').map((m) => ({
        variable: value(m, HYDRA + 'variable') ?? '',
        description: value(m, RDFS + 'comment') ?? '',
        required: value(m, HYDRA + 'required') === true,
      }));
      const expectsIri = value(op, HYDRA + 'expects');
      const expects = typeof expectsIri === 'string' ? classModel(expectsIri) : null;
      const clash = expects !== null && mappings.some((m) =>
        expects.properties.some((p) => p.writable && p.name === m.variable));
      if (clash) {
        warn(`Dropped the operation ${name}: a URI template variable has the name of a writable request property.`);
        continue;
      }
      if (names.has(name)) {
        warn(`Dropped a second operation named ${name}: the first one is kept.`);
        continue;
      }
      names.add(name);
      const returnsIri = value(op, HYDRA + 'returns');
      operations.push({
        name,
        title: value(op, HYDRA + 'title') ?? '',
        description: value(op, HYDRA + 'description') ?? '',
        method,
        template: resolveTemplate(raw, entrypoint),
        mappings,
        expects,
        returns: typeof returnsIri === 'string' ? titleOf(returnsIri) : null,
        outcomes: children(op, HYDRA + 'possibleStatus').map((s) => value(s, HYDRA + 'title') ?? ''),
        readOnly: method === 'GET',
        destructive: method === 'DELETE',
      });
    }
  }
  return operations;
}

/**
 * Reads the entry point and its ApiDocumentation and returns the operations in document order.
 * @param {{http: {request: Function}, entrypoint: string, log?: (message: string) => void}} args
 * @returns {Promise<object[]>} the Operation values (see types.js)
 */
export async function buildCatalogue({ http, entrypoint, log }) {
  const warn = log ?? (() => {});
  const entry = await readDocument(http, entrypoint, ENTRY_READ);
  const entryNode = entry.expanded[0] ?? {};
  const docUrl = apiDocumentationUrl(entry.headers, entryNode, entrypoint);
  const doc = await readDocument(http, docUrl, DOC_READ);
  return operationsOf(entryNode, doc.expanded[0] ?? {}, entrypoint, warn);
}
