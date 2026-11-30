# Project direction

Status: this page shows origin/main at df7cb6b. Issue state checked 2026-11-30.

## Current state

The CQRS extraction is closed. Specs 1 to 19 are complete (`docs/extraction/remaining-work.md:5` to `:7`). All 19 spec issues are closed. Release gaps are closed (`docs/extraction/remaining-work.md:19`). Five prototype issues are open. Three follow-ups are open. The direction is the closed status plus these open issues and follow-ups.

## Open prototype issues

| Issue | Title | Status | Source |
|---|---|---|---|
| #1 | Map: Meta-model evolution and data migration (Phase 7) | OPEN | gh issue list, 2026-11-30; `docs/extraction/remaining-work.md:15` |
| #9 | Migration execution model, sq_meta_migration and resumability | OPEN | gh issue list, 2026-11-30; `docs/extraction/remaining-work.md:15` |
| #10 | REST contract for ontology evolution | OPEN | gh issue list, 2026-11-30; `docs/extraction/remaining-work.md:15` |
| #53 | Human task (deferred): Maven Central namespace verification | OPEN | gh issue list, 2026-11-30; owner-only (`docs/extraction/remaining-work.md:16`) |
| #67 | Dependency Dashboard | OPEN | gh issue list, 2026-11-30; bot tracker, not a work unit (`docs/extraction/remaining-work.md:17`) |

Phase 7 in issue #1 is backend phase 7 (`docs/architecture/03-phased-plan.md:118`).

## Open follow-ups

These follow-ups are not tracked as issues (`docs/extraction/remaining-work.md:26`).

1. Migration V8 timing and the claim index. The owner decides the timing (`docs/extraction/remaining-work.md:30`).
2. DR-11 misattribution. Several docs cite DR-11 for the wrong topic (`docs/extraction/remaining-work.md:31`).
3. Mockito 5.14.2 in sequeless-ontology. The version is untested on JDK 25 (`docs/extraction/remaining-work.md:32`).

## Number systems

Three number systems appear in the docs. Qualify every number with its system.

- Extraction spec N of 19: the CQRS extraction specs (`docs/extraction/remaining-work.md:7`). A spec number and its issue number differ. The table below shows both.
- Frontend phase N: phases of the Angular frontend in `docs/specs/`. Phases 1 to 9 are all Done (`docs/specs/README.md:17` to `:25`).
- Backend phase N: phases of the Java backend in `docs/architecture/03-phased-plan.md`. Phases 0 to 8 have headings at lines 21 to 130.

Decision records use the DR-NN form in `docs/architecture/02-decision-records.md`. They are not phases. DR-34 sets first versions at 0.1.0 and the release order (lines 315 to 320).

## Extraction spec table

All 19 rows have the status Closed. The source is `docs/extraction/remaining-work.md:7` and the live issue state, where all 19 issues are CLOSED on 2026-11-30. Titles come from the spec file H1 when the file exists, else from the issue title. Evidence lists prototype PRs that are merged at df7cb6b and whose titles cite the spec issue or spec number. Work in other repos is not counted. Target repos for specs 14, 15 and 19 come from `docs/extraction/remaining-work.md:11`.

| Spec | Title | Target repo | Status | Evidence |
|---|---|---|---|---|
| Extraction spec 1 (issue #29) | Spec 1: Stage 0: sequeless-build (parent POM, workflows, Renovate preset, BOM) *(issue #29 title)* | not stated | Closed | No merged prototype PR at df7cb6b cites issue #29. |
| Extraction spec 2 (issue #30) | Spec 2: Stage 0: sequeless-template *(issue #30 title)* | not stated | Closed | PR #63. |
| Extraction spec 3 (issue #31) | Spec 3 — Prototype stage 0: adopt the sequeless-build parent *(file H1)* | sequeless-prototype | Closed | PRs #58, #61. |
| Extraction spec 4 (issue #32) | Spec 4 — Prototype stage 1 prepare: `Principal` drops `displayName` *(file H1)* | sequeless-prototype | Closed | PRs #69, #74. |
| Extraction spec 5 (issue #33) | Spec 5 — Stage 1: `sequeless-kernel` (identity, values) *(file H1)* | sequeless-kernel | Closed | PRs #70, #73, #76. |
| Extraction spec 6 (issue #34) | Spec 6: Stage 1: sequeless-filter 0.1.1 (FieldResolver port) *(issue #34 title)* | not stated | Closed | PRs #71, #77. |
| Extraction spec 7 (issue #35) | Spec 7 — Prototype stage 1 cut-over: consume kernel and filter *(file H1)* | sequeless-prototype | Closed | PRs #79, #80. |
| Extraction spec 8 (issue #36) | Spec 8 — Stage 2: `sequeless-expression` *(file H1)* | sequeless-expression | Closed | PRs #81, #82, #83. |
| Extraction spec 9 (issue #37) | Spec 9 — Prototype stage 2 cut-over: consume expression *(file H1)* | sequeless-prototype | Closed | PR #84. |
| Extraction spec 10 (issue #38) | Spec 10 — Prototype stage 3 prepare: ontology ports and the Schema, Behaviour and Automation split *(file H1; issue title differs, see Known drift)* | sequeless-prototype | Closed | PRs #85, #86, #88. |
| Extraction spec 11 (issue #39) | Spec 11 — sequeless-ontology gains the prototype's ontology *(file H1)* | sequeless-ontology | Closed | PRs #89 to #91, #93 to #105, #107, #108. |
| Extraction spec 12 (issue #40) | Spec 12 — Prototype stage 3 cut-over: consume ontology *(file H1)* | sequeless-prototype | Closed | PRs #109 to #113. |
| Extraction spec 13 (issue #41) | Spec 13 — Prototype stage 4 prepare: outbox, automation ingress, Read port *(file H1)* | sequeless-prototype | Closed | 90 PRs, #114 to #221, that cite issue #41 or spec 13. |
| Extraction spec 14 (issue #42) | Spec 14: Stage 4: sequeless-query *(issue #42 title)* | sequeless-query | Closed | No merged prototype PR at df7cb6b cites issue #42. |
| Extraction spec 15 (issue #43) | Spec 15: Stage 4: sequeless-automation *(issue #43 title)* | sequeless-automation | Closed | No merged prototype PR at df7cb6b cites issue #43. |
| Extraction spec 16 (issue #44) | Spec 16: Stage 4: delete facet-core from ontology *(issue #44 title)* | not stated | Closed | No merged prototype PR at df7cb6b cites issue #44. |
| Extraction spec 17 (issue #45) | Spec 17: Prototype stage 4 cut-over, consume query and automation *(file H1)* | sequeless-prototype | Closed | PRs #222 to #225, #246, #247, #248, #252. |
| Extraction spec 18 (issue #46) | Spec 18: Prototype stage 5, final fold *(file H1)* | sequeless-store, sequeless-ontology (Postgres adapter), sequeless-prototype | Closed | Prototype PRs #226 to #238, #239, #241 to #243, #245, #253. Units are in the table below. |
| Extraction spec 19 (issue #47) | Spec 19: sequeless-knowledge (read-only knowledge deduction) *(issue #47 title)* | sequeless-knowledge | Closed | No merged prototype PR at df7cb6b cites issue #47. |

Spec 18 units. Unit status is from spec 18 section 10. Prototype PRs are merged at df7cb6b, checked with git merge-base. Other-repo PRs are not checked here.

| Unit | Status | Prototype PRs |
|---|---|---|
| U2 | Done | #226 |
| U3 | Done | #227 |
| U4 | Done (`Done: #228`) | #228 |
| U5 | Done | #229 (PR-A), #230 (PR-B) |
| U6 | Done | #231 (PR-1), #232 (PR-2) |
| U7 | Done | Other repo (sequeless-store #3) |
| U8 | Done | Other repo (sequeless-store #3) |
| U9 | Done | Other repo (sequeless-store #4) |
| U10 | Done | Other repo. Spec 18 cites #72 and #73, but prototype #72 and #73 are unrelated PRs. |
| U11 | Done | #233 |
| U12a | Done | #234 |
| U12b | Done | #235 |
| U12c | Done | #236 |
| U12d | Done | #237 |
| U13 | Done | Other repo (sequeless-ontology #27 and #28) |
| U13b | Done | Other repo (sequeless-build #74, #75 and #76) |
| U14 | Done | #238 |

## Spec flowchart

Edges come only from the dependency statements in each spec's section 1. Specs 2 and 19 have no edge, because no source names one. All 19 nodes use the `done` class, because all specs are closed.

```mermaid
flowchart LR
  S1["Extraction spec 1"]
  S2["Extraction spec 2"]
  S3["Extraction spec 3"]
  S4["Extraction spec 4"]
  S5["Extraction spec 5"]
  S6["Extraction spec 6"]
  S7["Extraction spec 7"]
  S8["Extraction spec 8"]
  S9["Extraction spec 9"]
  S10["Extraction spec 10"]
  S11["Extraction spec 11"]
  S12["Extraction spec 12"]
  S13["Extraction spec 13"]
  S14["Extraction spec 14"]
  S15["Extraction spec 15"]
  S16["Extraction spec 16"]
  S17["Extraction spec 17"]
  S18["Extraction spec 18"]
  S19["Extraction spec 19"]
  S1 --> S3
  S1 --> S5
  S3 --> S4
  S4 --> S5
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
  classDef done fill:#e6f4ea,stroke:#137333,color:#0b3d1f
  class S1,S2,S3,S4,S5,S6,S7,S8,S9,S10,S11,S12,S13,S14,S15,S16,S17,S18,S19 done
```

## Known drift

1. Draft headers. `docs/extraction/spec-11-sequeless-ontology.md:5`, `docs/extraction/spec-12-prototype-stage3-cutover.md:5`, `docs/extraction/spec-13-prototype-stage4-prepare.md:5` and `docs/extraction/spec-17-prototype-stage4-cutover.md:5` say "Status: draft". The closed status is `docs/extraction/remaining-work.md:7`. A draft header is not a status. The spec 11 header also says "No PR", but merged prototype PRs such as #89 and #108 name spec 11.
2. Missing directory. `CLAUDE.md:15` names `docs/adr/`. That directory does not exist at df7cb6b.
3. Stale Javadoc. `sequeless-app/src/main/java/org/sequeless/adapter/ontology/jena/package-info.java:6` says "No implementation yet". The bean `ontologyPort` exists at `sequeless-app/src/main/java/org/sequeless/adapter/ontology/jena/JenaOntologyAutoConfiguration.java:62-63`. The "Phase 1" in that line is backend phase 1.
4. DR-11 cited for the wrong topic. `docs/architecture/02-decision-records.md:69` titles DR-11 "Authorisation port first". `sequeless-app/src/main/resources/ontology/reference.ttl:251` cites DR-11 for automated triggers.
5. Jar name. `README.md:153` and `:158` name `sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT.jar`. The runnable jar has the `exec` classifier (`sequeless-app/pom.xml:247`). This PR corrects the two README lines. `docs/phase-0-verification.md:197` and `:277` have the same wrong name. This PR does not change them.
6. Spec 10 title. The file H1 at `docs/extraction/spec-10-prototype-stage3-prepare.md:1` reads "ontology ports and the Schema, Behaviour and Automation split". Issue #38 reads "OntologyPort and snapshot splits". The table uses the file H1.
7. Spec 18 title punctuation. The file H1 at `docs/extraction/spec-18-prototype-stage5-final-fold.md:1` reads "stage 5, final fold". Issue #46 reads "stage 5: final fold".
8. Source date. `docs/extraction/remaining-work.md:3` dates its status to origin/main `154735f`, not df7cb6b. All 19 issues are CLOSED on the live check, so the closed status still holds.

Fixed since the older record (not drift):

- Spec 18 U4 no longer says "This PR". At df7cb6b it reads "Done: #228" (`docs/extraction/spec-18-prototype-stage5-final-fold.md`, section 10).
- The stale "Phase 0" wording in the README was reworded in PR #245.
