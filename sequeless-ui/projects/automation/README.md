# automation

An Angular library for the automation of a type: its state machine, triggers, guards and signals. It provides the rules editor, the signal catalogue and the landing.

## Use it

The shell mounts `automationRoutes` under `/automation`. The library also adds its signals panel to the objects screens. The ontology library has no extension point, so it adds nothing to the ontology screens.

```ts
import { automationRoutes } from '@sequeless/automation';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/automation/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/automation`. The build currently fails with a TS6059 `rootDir` error, because the library imports other libraries through the path mapping. Peer dependencies: Angular `^22.2.0`.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build automation
npm run ng -- test automation --watch=false
npm run ng -- lint automation
```

## Documentation

- [Automation design](../../../docs/architecture/automation.md): the backend design for automation, with the outbox, the relay and durable actions.
