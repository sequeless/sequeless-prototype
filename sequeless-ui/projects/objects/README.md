# objects

An Angular library for the business objects of an ontology type. It provides screens to browse, create, view and edit objects. It also provides the type list and an extension point for a signals panel.

## Use it

The shell mounts `objectsRoutes` under `/objects` and provides the automation signals panel to those routes.

```ts
import { objectsRoutes } from '@sequeless/objects';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/objects/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/objects`. The build currently fails with a TS6059 `rootDir` error, because the library imports other libraries through the path mapping. Peer dependencies: Angular `^22.2.0`.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build objects
npm run ng -- test objects --watch=false
npm run ng -- lint objects
```

## Documentation

- [Glossary](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md): the shared terms, such as Browse, Read and Object view.
