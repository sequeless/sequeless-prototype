# Project direction

Status: this page shows origin/main at df7cb6b. Issue and PR state checked 2026-12-02 (gh, read-only).

## Current state

The CQRS extraction is closed. [`docs/extraction/remaining-work.md:3`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L3) says specs 1 to 19 are complete. On 2026-12-02, all 19 spec issues (#29 to #47) show CLOSED. The spec headers do not all agree. See the spec table and Known drift 1 and 2.

The release gaps are closed according to [`docs/extraction/remaining-work.md:19`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L19). That doc is dated 2026-11-28. The releases are in other repos, so they are not confirmed at df7cb6b.

Five prototype issues are open on 2026-12-02. [`docs/extraction/remaining-work.md:30`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L30) to `:32` lists three follow-ups as open. The open work is these issues and follow-ups.

## Open prototype issues

| Issue | Title | State (gh, 2026-12-02) | Source |
|---|---|---|---|
| #1 | Map: Meta-model evolution and data migration (Phase 7) | OPEN | [`remaining-work.md:15`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L15) |
| #9 | Migration execution model, sq_meta_migration and resumability | OPEN | [`remaining-work.md:15`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L15) |
| #10 | REST contract for ontology evolution | OPEN | [`remaining-work.md:15`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L15) |
| #53 | Human task (deferred): Maven Central namespace verification | OPEN | Owner-only ([`remaining-work.md:16`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L16)) |
| #67 | Dependency Dashboard | OPEN | Bot tracker, not a unit of work ([`remaining-work.md:17`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L17)) |

Issue #1 is titled Phase 7. [`remaining-work.md:15`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L15) says Phase 7 covers meta-model evolution and migration. That matches backend phase 7 ([`docs/architecture/03-phased-plan.md:118`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/architecture/03-phased-plan.md#L118)).

## Open follow-ups

[`docs/extraction/remaining-work.md:28`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L28) says these follow-ups are not tracked as issues. That doc dates them to 2026-11-28, against origin/main `154735f`. Each item below gives its status at df7cb6b.

1. **Migration V8 timing and the claim index.** The owner decides the timing ([`remaining-work.md:30`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L30)). Not confirmed at df7cb6b. The held branch is not in df7cb6b. No V8 migration file exists in the prototype at df7cb6b. Spec 18 places `store-postgres-jsonb-adapter` in `sequeless-store` ([`docs/extraction/spec-18-prototype-stage5-final-fold.md:11`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md#L11)). Its Q2 says that adapter owns migrations V1 to V12 (line 23).
2. **DR-11 misattribution.** [`remaining-work.md:31`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L31) lists this as open. Partly resolved at df7cb6b. The phrase "Phase 6 (DR-11)" appears only in [`remaining-work.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md). PR #150, "correct the DR-11 citations", is merged. The wrong-topic citation that remains is in Known drift 6.
3. **Mockito 5.14.2 in sequeless-ontology.** [`remaining-work.md:32`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L32) says the version is untested on JDK 25 and no code uses it. Not confirmed at df7cb6b. The dependency is in another repo. [`remaining-work.md:32`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L32) says it was not re-checked on 2026-11-28.

## Number systems

Three number systems appear in the docs. Qualify every number with its system.

- Extraction spec N of 19: the CQRS extraction specs ([`docs/extraction/remaining-work.md:7`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L7)). Spec N has issue #(N + 28). Spec 1 is #29 and spec 19 is #47 (gh, 2026-12-02). The table below shows both.
- Frontend phase N: phases of the Angular frontend in [`docs/specs/`](https://github.com/sequeless/sequeless-prototype/tree/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/specs). Phases 1 to 9 are all Done ([`docs/specs/README.md:17`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/specs/README.md#L17) to `:25`).
- Backend phase N: phases of the Java backend in [`docs/architecture/03-phased-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/architecture/03-phased-plan.md). Phases 0 to 8 have headings at lines 21 to 130.

Decision records use the DR-NN form in `docs/architecture/02-decision-records.md`. They are not phases. DR-34 sets first versions at 0.1.0 and says the BOM moves in feature steps (lines 315 to 320).

## Extraction spec table

The spec header status comes from each spec file at df7cb6b. The issue state comes from gh on 2026-12-02. Where the two differ, the row says so. Titles come from the spec file H1 when the file exists, else from the issue title. Evidence lists merged prototype PRs, all ancestors of df7cb6b, whose titles cite the spec issue or spec number. Work in other repos is not counted. Target repos for specs 14, 15 and 19 come from [`docs/extraction/remaining-work.md:11`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L11). Other target repos come from the title or the spec body.

| Spec (issue) | Title | Target repo | Spec header status | Issue (gh, 2026-12-02) | Evidence (merged prototype PRs) |
|---|---|---|---|---|---|
| Extraction spec 1 (issue #29) | Spec 1: Stage 0: sequeless-build (parent POM, workflows, Renovate preset, BOM) *(issue #29 title)* | sequeless-build (issue title) | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | None. No merged prototype PR cites #29 or spec 1. |
| Extraction spec 2 (issue #30) | Spec 2: Stage 0: sequeless-template *(issue #30 title)* | sequeless-template (issue title) | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | PR #63. PR #145 cites "filter #30", another repo. |
| Extraction spec 3 (issue #31) | Spec 3: Prototype stage 0: adopt the sequeless-build parent *(issue #31 title)* | sequeless-prototype (issue title) | not stated | CLOSED | PRs #58, #61. PR #148 cites "#31" in a filter context. |
| Extraction spec 4 (issue #32) | Spec 4: Prototype stage 1 prepare: `Principal` drops `displayName` *(issue #32 title)* | sequeless-prototype (issue title) | not stated | CLOSED | PRs #69, #74. |
| Extraction spec 5 (issue #33) | Spec 5: Stage 1: `sequeless-kernel` (identity, values) *(issue #33 title)* | sequeless-kernel (issue title) | not stated | CLOSED | PRs #70, #73, #76. |
| Extraction spec 6 (issue #34) | Spec 6: Stage 1: sequeless-filter 0.1.1 (FieldResolver port) *(issue #34 title)* | sequeless-filter (issue title) | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | PRs #71, #77. |
| Extraction spec 7 (issue #35) | Spec 7 — Prototype stage 1 cut-over: consume kernel and filter *(file H1)* | sequeless-prototype (spec 7, section 1) | No Status line in header. Body line 15 says "Issue #35 is open." (Known drift 2) | CLOSED | PRs #79, #80. |
| Extraction spec 8 (issue #36) | Spec 8: Stage 2: `sequeless-expression` *(issue #36 title)* | sequeless-expression (issue title) | not stated | CLOSED | PRs #81, #82, #83. |
| Extraction spec 9 (issue #37) | Spec 9 — Prototype stage 2 cut-over: consume expression *(file H1)* | sequeless-prototype (spec 9, section 1) | No Status line in header | CLOSED | PR #84. |
| Extraction spec 10 (issue #38) | Spec 10 — Prototype stage 3 prepare: ontology ports and the Schema, Behaviour and Automation split *(file H1; issue title differs, Known drift 5)* | sequeless-prototype (spec 10, section 0) | No Status line in header. Body line 41 says "the PR is pending." (Known drift 2) | CLOSED | PRs #85, #86, #88. |
| Extraction spec 11 (issue #39) | Spec 11 — sequeless-ontology gains the prototype's ontology *(file H1)* | sequeless-ontology (title) | Draft (line 5). Spec header says draft; the issue shows closed. (Known drift 1) | CLOSED | PRs #89 to #91, #93 to #105, #107, #108 (18 PRs). |
| Extraction spec 12 (issue #40) | Spec 12 — Prototype stage 3 cut-over: consume ontology *(file H1)* | sequeless-prototype (title) | Draft (line 5). Spec header says draft; the issue shows closed. (Known drift 1) | CLOSED | PRs #109 to #113. |
| Extraction spec 13 (issue #41) | Spec 13 — Prototype stage 4 prepare: outbox, automation ingress, Read port *(file H1)* | sequeless-prototype (spec 13, section 1) | Draft, revision 2 (line 5). Spec header says draft; the issue shows closed. (Known drift 1) | CLOSED | 91 PRs, #114 to #221 (not contiguous), whose titles cite issue #41 or spec 13. |
| Extraction spec 14 (issue #42) | Spec 14: Stage 4: sequeless-query *(issue #42 title)* | sequeless-query ([`remaining-work.md:11`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L11)) | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | None. No merged prototype PR cites #42. |
| Extraction spec 15 (issue #43) | Spec 15: Stage 4: sequeless-automation *(issue #43 title)* | sequeless-automation ([`remaining-work.md:11`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L11)) | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | None. No merged prototype PR cites #43. |
| Extraction spec 16 (issue #44) | Spec 16: Stage 4: delete facet-core from ontology *(issue #44 title)* | not stated | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | None. PR #103 cites sequeless-build #44, another repo. |
| Extraction spec 17 (issue #45) | Spec 17: Prototype stage 4 cut-over, consume query and automation *(file H1)* | sequeless-prototype (title) | Draft, revision 1 (line 5). Spec header says draft; the issue shows closed. (Known drift 1) | CLOSED | PRs #222 to #225, #246, #247, #248, #252. PR #105 cites sequeless-build #45, not counted. |
| Extraction spec 18 (issue #46) | Spec 18: Prototype stage 5, final fold *(file H1)* | sequeless-store, sequeless-ontology (Postgres adapter), sequeless-prototype ([spec 18, line 11](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md#L11)) | "Status: complete." (line 5) | CLOSED | PRs #226 to #239, #241 to #243, #245, #253. Units are in the table below. |
| Extraction spec 19 (issue #47) | Spec 19: sequeless-knowledge (read-only knowledge deduction) *(issue #47 title)* | sequeless-knowledge ([`remaining-work.md:11`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L11)) | No spec file ([`remaining-work.md:9`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L9)) | CLOSED | None. No merged prototype PR cites #47. |

Evidence for spec 13 counts PR titles from gh. PR #153 and PR #190 cite #41 only in their commit subjects, so they are not counted.

Spec 18 units. Unit status is from spec 18 section 10 ([`docs/extraction/spec-18-prototype-stage5-final-fold.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md), lines 153 to 178). All 17 units read Done at df7cb6b. Prototype PRs are merged at df7cb6b, checked with git merge-base. Other-repo PRs are not checked here.

| Unit | Status | Prototype PRs |
|---|---|---|
| U2 | Done | #226 |
| U3 | Done | #227 |
| U4 | Done | #228 |
| U5 | Done | #229 (PR-A), #230 (PR-B) |
| U6 | Done | #231 (PR-1), #232 (PR-2) |
| U7 | Done | Other repo (sequeless-store #3) |
| U8 | Done | Other repo (sequeless-store #3) |
| U9 | Done | Other repo (sequeless-store #4) |
| U10 | Done | Other repo, not named in section 10. Prototype #72 and #73 are unrelated PRs. |
| U11 | Done | #233 |
| U12a | Done | #234 |
| U12b | Done | #235 |
| U12c | Done | #236 |
| U12d | Done | #237 |
| U13 | Done | Other repo (sequeless-ontology #27 and #28) |
| U13b | Done | Other repo (sequeless-build #74, #75 and #76) |
| U14 | Done | #238 |

## Spec flowchart

Each edge comes from a dependency statement in a spec file in this repo (specs 7, 9, 11, 13 and 17). Specs 14, 15, 16 and 19 have no file. Their edges come from section 1 of specs 11, 13 and 17. No section 1 lists spec 2 or spec 19 as a dependency. No spec file in this repo states an edge into spec 3, 4 or 5. Every node uses the `done` class, which shows the issue state (all 19 CLOSED on 2026-12-02). Specs 11, 12, 13 and 17 still say draft in their headers (Known drift 1).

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
  %% edge not stated in a spec file in this repo
  %% edge not stated in a spec file in this repo
  %% edge not stated in a spec file in this repo
  %% edge not stated in a spec file in this repo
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

1. Draft headers. Four spec headers say "Status: draft" at line 5.
   - [`docs/extraction/spec-11-sequeless-ontology.md:5`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L5): Spec header says draft; the issue shows closed. Issue #39 is CLOSED. The same header says "No PR", but merged PRs #89 and #108 cite spec 11.
   - [`docs/extraction/spec-12-prototype-stage3-cutover.md:5`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-12-prototype-stage3-cutover.md#L5): Spec header says draft; the issue shows closed. Issue #40 is CLOSED.
   - [`docs/extraction/spec-13-prototype-stage4-prepare.md:5`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-prototype-stage4-prepare.md#L5): Spec header says draft; the issue shows closed. Issue #41 is CLOSED.
   - [`docs/extraction/spec-17-prototype-stage4-cutover.md:5`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L5): Spec header says draft; the issue shows closed. Issue #45 is CLOSED.
2. Spec body status text. [`docs/extraction/spec-07-prototype-stage1-cutover.md:15`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-07-prototype-stage1-cutover.md#L15) says "Issue #35 is open." The issue shows CLOSED on 2026-12-02. [`docs/extraction/spec-10-prototype-stage3-prepare.md:41`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-10-prototype-stage3-prepare.md#L41) says "the PR is pending." PRs #85 and #86 are merged.
3. Missing directory. `CLAUDE.md:15` names `docs/adr/`. That directory does not exist at df7cb6b.
4. Stale Javadoc. `sequeless-app/src/main/java/org/sequeless/adapter/ontology/jena/package-info.java:6` says "No implementation yet". The bean `ontologyPort` exists at `sequeless-app/src/main/java/org/sequeless/adapter/ontology/jena/JenaOntologyAutoConfiguration.java:62-63`. The "Phase 1" in that line is backend phase 1.
5. Spec 10 title. The file H1 at [`docs/extraction/spec-10-prototype-stage3-prepare.md:1`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-10-prototype-stage3-prepare.md#L1) reads "ontology ports and the Schema, Behaviour and Automation split". Issue #38 reads "Spec 10: Prototype stage 3 prepare: OntologyPort and snapshot splits". The table uses the file H1.
6. DR-11 cited for the wrong topic. `docs/architecture/02-decision-records.md:69` titles DR-11 "Authorisation port first". `sequeless-app/src/main/resources/ontology/reference.ttl:251` cites DR-11 for automated triggers. `sequeless-ui/projects/rdf/src/testing/reference-ttl.ts:2` carries the same text. Other DR-11 citations at df7cb6b name authorisation, for example `docs/architecture/sq-vocabulary.md:250`.
7. Jar name. `README.md:153` and `:158` at df7cb6b name `sequeless-app/target/sequeless-app-0.1.0-SNAPSHOT.jar`. The runnable jar has the `exec` classifier (`sequeless-app/pom.xml:247`). This PR corrects the two README lines (lines 147 and 152 on this branch). [`docs/phase-0-verification.md:197`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/phase-0-verification.md#L197) and `:277` have the same wrong name. This PR does not change them.
8. Spec 18 title punctuation. The file H1 at [`docs/extraction/spec-18-prototype-stage5-final-fold.md:1`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md#L1) reads "stage 5, final fold". Issue #46 reads "Spec 18: Prototype stage 5: final fold".
9. Source date. [`docs/extraction/remaining-work.md:3`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/remaining-work.md#L3) dates its status to origin/main `154735f`, not df7cb6b. Its closed status matches gh on 2026-12-02.

Fixed since the older record (not drift):

- Spec 18 U4 no longer says "This PR". At df7cb6b it reads "Done: #228" ([`docs/extraction/spec-18-prototype-stage5-final-fold.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md), section 10). The phrase "This PR" does not occur in that spec at df7cb6b.
- The stale "Phase 0" wording in the README was reworded in PR #245. At df7cb6b, `README.md` has no "Phase 0" text.
