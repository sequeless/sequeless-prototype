# testing

An Angular library of test fixtures. Its public API exports `PROJECT_TYPE_DETAIL`, a wire-accurate type detail response for the Project type, for specs in other libraries.

## Use it

The specs of the objects and ui-kit libraries import the fixture. The shell does not import this library.

```ts
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/testing/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/testing`. Peer dependencies: Angular `^22.2.0`.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build testing
npm run ng -- test testing --watch=false
npm run ng -- lint testing
```
