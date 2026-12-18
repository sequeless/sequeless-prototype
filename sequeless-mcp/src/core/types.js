/**
 * Shared JSDoc typedefs for the core. This module declares no runtime exports;
 * consumers reference these types with JSDoc import('...') types.
 */

/**
 * @typedef {Object} HttpRequest
 * @property {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} method   upper case
 * @property {string} url                       absolute http(s) URL
 * @property {Record<string,string>} headers    caller headers (the adapter adds Authorization, S2)
 * @property {string} [body]                    JSON text, only when the operation has a body
 */

/**
 * @typedef {Object} HttpResponse
 * @property {number} status
 * @property {Record<string,string>} headers    lower-case names; repeats joined with ", "
 * @property {string} body                      UTF-8, at most the adapter's maxBytes bytes, cut as in D30
 * @property {boolean} truncated                true when the body was longer than maxBytes
 */

/**
 * @typedef {Object} HttpPort
 * @property {(req: HttpRequest) => Promise<HttpResponse>} request
 *   A non-2xx status RESOLVES (a 404 is a resolved response). Transport problems REJECT with a
 *   TransportError (an Error whose name is 'TransportError' and whose kind is 'timeout' or 'network').
 *   Core recognises it by duck typing (err.name === 'TransportError'), never by importing the adapter.
 */

/**
 * @typedef {Object} PropertyModel
 * @property {string} name          api:name (the body key)
 * @property {string} title         hydra:title, '' if absent
 * @property {boolean} writable
 * @property {boolean} required
 * @property {boolean|null} multiple  api:multiple: true for a list, false for a bare scalar, null if absent
 * @property {'datatype'|'class'|'link'|'other'} kind
 * @property {string|null} range    expanded range IRI (an xsd IRI for 'datatype'), null if absent
 * @property {ClassModel|null} rangeClass   resolved class for kind 'class', else null
 * @property {string|null} rangeTitle       title of the range class for 'link' and 'other' (never null for those kinds: local name fallback), else null
 */

/**
 * @typedef {Object} ClassModel
 * @property {string} id                    absolute IRI
 * @property {string} title
 * @property {PropertyModel[]} properties
 */

/**
 * @typedef {Object} Mapping
 * @property {string} variable
 * @property {string} description           '' if absent
 * @property {boolean} required
 * @property {boolean|null} multiple  api:multiple: true for a list, false for a bare scalar, null if absent
 */

/**
 * @typedef {Object} Operation
 * @property {string} name                  api:name, unique in the catalogue
 * @property {string} title
 * @property {string} description
 * @property {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} method
 * @property {string} template              absolute, braces intact (D13)
 * @property {Mapping[]} mappings
 * @property {ClassModel|null} expects
 * @property {string|null} returns          class title (class lookup), null when there is no hydra:returns
 * @property {string[]} outcomes            hydra:possibleStatus titles, document order
 * @property {boolean} readOnly             method === 'GET'
 * @property {boolean} destructive          method === 'DELETE'
 */

/**
 * @typedef {Object} OperationSummary
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {boolean} readOnly
 * @property {boolean} destructive
 */

/**
 * @typedef {Object} InputShape
 * @property {'object'} type
 * @property {Record<string, object>} properties
 * @property {string[]} [required]          omitted when empty
 * @property {false} additionalProperties
 */

/**
 * @typedef {Object} ToolError
 * @property {string} title
 * @property {string} [detail]
 * @property {unknown} [extensions]         extension members of a problem document are kept, for example a 409's currentVersion (D17)
 */

/**
 * @typedef {{ok: true, result: unknown, truncated?: true} | {ok: false, error: ToolError}} CallOutcome
 */

export {};
