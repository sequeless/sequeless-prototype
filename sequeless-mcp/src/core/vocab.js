/**
 * The namespace IRIs the core needs. Other IRIs are built by concatenation.
 */

export const HYDRA = 'http://www.w3.org/ns/hydra/core#';
export const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
export const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
export const XSD = 'http://www.w3.org/2001/XMLSchema#';
export const API = 'https://sequeless.org/ns/api#';

/** The Link relation on the wire is the full IRI (D23). */
export const APIDOC_LINK_REL = HYDRA + 'apiDocumentation';
