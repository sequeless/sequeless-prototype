# ontology

An Angular library for editing a Sequeless ontology. It provides the type list, type and property editors, a state machine editor and a raw Turtle page. It also provides an import flow with a diff preview.

## Use it

The shell mounts `ontologyRoutes` under `/ontology`. The ontology library has no extension point.

```ts
import { ontologyRoutes } from '@sequeless/ontology';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/ontology/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/ontology`. The build currently fails with a TS6059 `rootDir` error, because the library imports other libraries through the path mapping. Peer dependencies: Angular `^22.2.0`.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build ontology
npm run ng -- test ontology --watch=false
npm run ng -- lint ontology
```

## Documentation

- [Ontology](../../../docs/overview/ontology.md): the business concepts and how they map to technical terms.
- [Glossary](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md): the shared terms, such as Ontology and Schema.
