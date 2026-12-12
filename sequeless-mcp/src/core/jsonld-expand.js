/**
 * JSON-LD expansion for the discovery documents. The `jsonld` package is the one
 * processor. Remote documents are refused (S1), so an inline @context is the only
 * context a discovery document can use.
 */
import jsonld from 'jsonld';

/**
 * Refuses every remote load, so a remote @context fails expansion.
 * @param {string} url
 * @returns {Promise<never>}
 */
async function refuseRemote(url) {
  throw new Error(`Remote JSON-LD documents are refused: ${url}`);
}

/**
 * Expands a discovery document in JSON-LD 1.1 processing mode.
 * @param {object} json the parsed document
 * @param {string} baseUrl the URL the document was read from; relative IRIs resolve against it
 * @returns {Promise<object[]>} the expanded node objects
 */
export async function expandDocument(json, baseUrl) {
  try {
    return await jsonld.expand(json, {
      base: baseUrl,
      processingMode: 'json-ld-1.1',
      documentLoader: refuseRemote,
    });
  } catch (err) {
    // One line only. Callers show a fixed title and never the processor's full text.
    const message = String(err?.message ?? err).split('\n')[0];
    throw new Error(message);
  }
}
