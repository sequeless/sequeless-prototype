# ui-kit

An Angular library of reusable widgets for Sequeless screens. It holds field renderers for each datatype and for relationships. It also holds a relationship picker, a problem banner, a conflict dialog, a Turtle editor and a state machine graph.

## Use it

The objects, ontology and automation libraries import these widgets. `provideUiKit()` registers the defaults for the field renderers, the Turtle editor and the graph layout in the core-api slots. Components use the same defaults when no provider is set.

```ts
import { SqProblemBanner } from '@sequeless/ui-kit';
```

## Status

Pre-1.0. Version 0.0.1 in `projects/ui-kit/package.json`. Nothing in this repository publishes the library. The build output goes to `sequeless-ui/dist/ui-kit`. The build currently fails with a TS6059 `rootDir` error, because the library imports the core-api library through the path mapping. Peer dependencies: Angular `^22.2.0` with its CDK and Material packages, the core-api library at 0.0.1, and RxJS `~7.8.0`.

## Build and test

Run `npm ci` in `sequeless-ui` once. Then run these commands from `sequeless-ui`:

```bash
npm run ng -- build ui-kit
npm run ng -- test ui-kit --watch=false
npm run ng -- lint ui-kit
```
