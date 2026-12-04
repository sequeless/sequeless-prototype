# rdf

A TypeScript library for the Sequeless ontology as RDF. It parses and serializes Turtle with the n3 package. It reads classes, properties and state machines from a store, and it applies edits as quad deltas with an undo journal.

## Use it

The core-api, ontology and automation libraries import from this library. This library imports nothing from the other libraries.

```ts
import { DeltaJournal, parseOntology, serializeOntology } from '@sequeless/rdf';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/rdf/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/rdf`. Peer dependencies: Angular `^22.2.0`.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build rdf
npm run ng -- test rdf --watch=false
npm run ng -- lint rdf
```

## Documentation

- [The `sq:` vocabulary](../../../docs/architecture/sq-vocabulary.md): the meaning of each `sq:` term.
