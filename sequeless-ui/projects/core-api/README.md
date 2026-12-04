# core-api

An Angular library for the Sequeless REST API. It provides typed clients for the types, objects and ontology endpoints. It also provides an interceptor that sends `If-Match` headers from the ETags it records, and the injection tokens for the UI slots.

## Use it

The `sequeless-shell` application calls `provideSequeless()` and `provideSequelessHttp()` in its app config. The ui-kit, objects, ontology and automation libraries import its clients, models and tokens.

```ts
import { ObjectsClient, provideSequeless } from '@sequeless/core-api';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/core-api/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/core-api`. The build currently fails with a TS6059 `rootDir` error, because the library imports the rdf library through the path mapping. Peer dependencies: Angular `^22.2.0` and the rdf library at 0.0.1.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build core-api
npm run ng -- test core-api --watch=false
npm run ng -- lint core-api
```

## Documentation

- [REST API contract](../../../docs/overview/contracts/rest-api.md): the endpoints, the ETag rules and the errors.
