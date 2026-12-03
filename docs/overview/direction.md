# Project direction

Status: this page shows origin/main at df7cb6b. Issue state checked 2026-12-03 (gh, read-only).

## Current state

The CQRS extraction is closed. All 19 spec issues (#29 to #47) show CLOSED on 2026-12-03.

## Open prototype issues

Six prototype issues are open on 2026-12-03. The open work is these issues.

| Issue | Title | State (gh, 2026-12-03) | Source |
|---|---|---|---|
| #1 | Map: Meta-model evolution and data migration | OPEN | gh issue, checked 2026-12-03 |
| #9 | Migration execution model, sq_meta_migration and resumability | OPEN | gh issue, checked 2026-12-03 |
| #10 | REST contract for ontology evolution | OPEN | gh issue, checked 2026-12-03 |
| #53 | Human task (deferred): Maven Central namespace verification | OPEN | gh issue, checked 2026-12-03 |
| #67 | Dependency Dashboard | OPEN | gh issue, checked 2026-12-03 |
| #257 | SPA fallback guard uses the raw sequeless.api.base-path value | OPEN | gh issue, checked 2026-12-03 |

## Number systems

Two number systems appear on this page. Qualify every number with its system.

- Issue number: `#N`, a GitHub issue number in the prototype repo. Spec issues are #29 to #47.
- Decision record number: `DR-NN`, in `docs/architecture/02-decision-records.md`. DR-34 sets first versions at 0.1.0 and says the BOM moves in feature steps (lines 315 to 320).

## Spec issue table

Each row is one spec issue, #29 to #47.

| Issue | Title | State | Source |
|---|---|---|---|
| #29 | Stage 0: sequeless-build (parent POM, workflows, Renovate preset, BOM) | CLOSED | gh issue, checked 2026-12-03 |
| #30 | Stage 0: sequeless-template | CLOSED | gh issue, checked 2026-12-03 |
| #31 | Prototype stage 0: adopt the sequeless-build parent | CLOSED | gh issue, checked 2026-12-03 |
| #32 | Prototype stage 1 prepare: Principal drops displayName | CLOSED | gh issue, checked 2026-12-03 |
| #33 | Stage 1: sequeless-kernel (identity, values) | CLOSED | gh issue, checked 2026-12-03 |
| #34 | Stage 1: sequeless-filter 0.1.1 (FieldResolver port) | CLOSED | gh issue, checked 2026-12-03 |
| #35 | Prototype stage 1 cut-over: consume kernel and filter | CLOSED | gh issue, checked 2026-12-03 |
| #36 | Stage 2: sequeless-expression | CLOSED | gh issue, checked 2026-12-03 |
| #37 | Prototype stage 2 cut-over: consume expression | CLOSED | gh issue, checked 2026-12-03 |
| #38 | Prototype stage 3 prepare: OntologyPort and snapshot splits | CLOSED | gh issue, checked 2026-12-03 |
| #39 | Stage 3: sequeless-ontology gains the prototype's ontology | CLOSED | gh issue, checked 2026-12-03 |
| #40 | Prototype stage 3 cut-over: consume ontology | CLOSED | gh issue, checked 2026-12-03 |
| #41 | Prototype stage 4 prepare: outbox, automation ingress, Read port | CLOSED | gh issue, checked 2026-12-03 |
| #42 | Stage 4: sequeless-query | CLOSED | gh issue, checked 2026-12-03 |
| #43 | Stage 4: sequeless-automation | CLOSED | gh issue, checked 2026-12-03 |
| #44 | Stage 4: delete facet-core from ontology | CLOSED | gh issue, checked 2026-12-03 |
| #45 | Prototype stage 4 cut-over: consume query and automation | CLOSED | gh issue, checked 2026-12-03 |
| #46 | Prototype stage 5: final fold | CLOSED | gh issue, checked 2026-12-03 |
| #47 | sequeless-knowledge (read-only knowledge deduction) | CLOSED | gh issue, checked 2026-12-03 |

## Spec flowchart

Each edge comes from the 'Waits for' section of the spec issue (gh, checked 2026-12-03).

```mermaid
flowchart LR
  S1["Issue #29"]
  S2["Issue #30"]
  S3["Issue #31"]
  S4["Issue #32"]
  S5["Issue #33"]
  S6["Issue #34"]
  S7["Issue #35"]
  S8["Issue #36"]
  S9["Issue #37"]
  S10["Issue #38"]
  S11["Issue #39"]
  S12["Issue #40"]
  S13["Issue #41"]
  S14["Issue #42"]
  S15["Issue #43"]
  S16["Issue #44"]
  S17["Issue #45"]
  S18["Issue #46"]
  S19["Issue #47"]
  S5 --> S7
  S6 --> S7
  S5 --> S8
  S7 --> S8
  S8 --> S9
  S9 --> S10
  S5 --> S11
  S8 --> S11
  S10 --> S11
  S11 --> S12
  S12 --> S13
  S13 --> S14
  S13 --> S15
  S11 --> S14
  S11 --> S15
  S14 --> S17
  S15 --> S17
  S16 --> S17
  S17 --> S18
  S1 --> S3
  S3 --> S4
  S1 --> S5
  S4 --> S5
  S1 --> S6
  S5 --> S14
  S6 --> S14
  S5 --> S15
  S8 --> S15
  S14 --> S16
  S14 --> S19
  classDef done fill:#e6f4ea,stroke:#137333,color:#0b3d1f
  class S1,S2,S3,S4,S5,S6,S7,S8,S9,S10,S11,S12,S13,S14,S15,S16,S17,S18,S19 done
```

## Known drift

1. Missing directory. `CLAUDE.md:15` names `docs/adr/`, which does not exist.
2. DR-11 cited for the wrong topic. `docs/architecture/02-decision-records.md:69` titles DR-11 "Authorisation port first". `sequeless-app/src/main/resources/ontology/reference.ttl:251` cites DR-11 for automated triggers. `sequeless-ui/projects/rdf/src/testing/reference-ttl.ts:2` carries the same text. Other DR-11 citations at df7cb6b name authorisation, for example `docs/architecture/sq-vocabulary.md:253`.
3. Jar name. `README.md:153` and `:158` at df7cb6b name `sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT.jar`. The runnable jar has the `exec` classifier (`sequeless-app/pom.xml:247`). This PR corrects the two README lines (lines 147 and 152 on this branch).
