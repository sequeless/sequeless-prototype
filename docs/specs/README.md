# Angular 22 + Material UI — phased specs

The backend (`docs/architecture/`) has no UI at all. This directory specifies the Angular 22 +
Angular Material frontend added on top of it: one workspace, a thin composition-root application,
and seven libraries, serving the same purpose the backend's own hexagon serves on the Java side —
a stable core, swappable adapters, and a generic surface driven by the ontology rather than
per-type code.

Each row below is one phase. Phases 1 to 9 are built.
Phase 4 has its spec in [`phase-4-rdf.md`](phase-4-rdf.md).


## Phase order and status

| Phase | Title | Status |
|---|---|---|
| 1 | API prefix and SPA serving | **Done** |
| 2 | Angular workspace and shell | **Done** |
| 3 | core-api library | **Done** |
| 4 | [rdf library — ontology round-trip](phase-4-rdf.md) | **Done** |
| 5 | ui-kit library — presentational components | **Done** |
| 6 | objects feature — generic BREAD | **Done** |
| 7 | ontology feature — authoring UI | **Done** |
| 8 | automation feature — triggers and signals | **Done** |
| 9 | Shell composition, e2e, CI, docs | **Done** |

## Dependency order

```
Phase 1 (backend) ──┐
                     ├──► Phase 3 (core-api) ──┬──► Phase 6 (objects)  ──┐
Phase 2 (workspace)──┘        │                 ├──► Phase 7 (ontology) ─┼──► Phase 9 (polish)
                               │                 └──► Phase 8 (automation)┘
                               └──► Phase 4 (rdf) ──► Phase 7, Phase 8
                                    Phase 5 (ui-kit) ──► Phase 6, 7, 8
```

Phases 1–9 are built. Phase 9 is done, with one caveat: the CI workflow has not been validated
(actionlint and a YAML parser were not available).


## Conventions every phase follows

- **Runtime code only through an agentic CLI** (`opencode run`, currently), driven by an
  orchestrator that reviews every diff. Test/spec files are written directly.
  These runs have no current operating protocol, because Phases 1 to 9 are
  built. A new phase run needs a protocol that the owner
  approves.
- **Test-first.** Every source file in Phases 4–8 below is preceded by its spec file, written
  against the exact contract in this document, before any implementation exists.
- **No new Maven module, no `frontend-maven-plugin`.** The Angular build writes straight into
  `sequeless-app/src/main/resources/static/` (gitignored); `mvn verify` alone must always stay
  green with that directory absent.
- **Hand-written wire models, not OpenAPI-generated** — recorded as DR-20 in
  `docs/architecture/02-decision-records.md`; DR-20 gives the two reasons.
- **Pluggability mirrors the backend's `sequeless.<port>.adapter` swap.** Every phase that adds a
  swappable concern (RDF store, Turtle editor, graph layout, error mapper, field renderers) adds
  or extends a DI token in `core-api` and a `provideDefault*()` alongside it, never hard-wiring the
  concrete implementation into a feature library.
