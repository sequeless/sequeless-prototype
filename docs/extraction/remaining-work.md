# Extraction plan: closed status

Status as of 2026-11-28, against origin/main `154735f`. The CQRS extraction is closed: specs 1 to 19 are complete. The state for resuming work is [`docs/agents/handoff.md`](../agents/handoff.md). GitHub is the source of truth. The previous version of this file, last updated 2026-11-24, with its full history of decisions and admin merges, is at `154735f:docs/extraction/remaining-work.md`.

## Specs 1 to 19: closed

All 19 spec issues are CLOSED: 1 [#29](https://github.com/sequeless/sequeless-prototype/issues/29), 2 [#30](https://github.com/sequeless/sequeless-prototype/issues/30), 3 [#31](https://github.com/sequeless/sequeless-prototype/issues/31), 4 [#32](https://github.com/sequeless/sequeless-prototype/issues/32), 5 [#33](https://github.com/sequeless/sequeless-prototype/issues/33), 6 [#34](https://github.com/sequeless/sequeless-prototype/issues/34), 7 [#35](https://github.com/sequeless/sequeless-prototype/issues/35), 8 [#36](https://github.com/sequeless/sequeless-prototype/issues/36), 9 [#37](https://github.com/sequeless/sequeless-prototype/issues/37), 10 [#38](https://github.com/sequeless/sequeless-prototype/issues/38), 11 [#39](https://github.com/sequeless/sequeless-prototype/issues/39), 12 [#40](https://github.com/sequeless/sequeless-prototype/issues/40), 13 [#41](https://github.com/sequeless/sequeless-prototype/issues/41), 14 [#42](https://github.com/sequeless/sequeless-prototype/issues/42), 15 [#43](https://github.com/sequeless/sequeless-prototype/issues/43), 16 [#44](https://github.com/sequeless/sequeless-prototype/issues/44), 17 [#45](https://github.com/sequeless/sequeless-prototype/issues/45), 18 [#46](https://github.com/sequeless/sequeless-prototype/issues/46), 19 [#47](https://github.com/sequeless/sequeless-prototype/issues/47).

The numbered spec documents for 3, 4, 5, 7 to 13, 17 and 18 are in [`docs/extraction/`](.). Specs 1, 2, 6, 14, 15, 16 and 19 have no file here; their closed issues are the record.

Repositories for specs 14, 15 and 19 exist and are public: `sequeless-query`, `sequeless-automation` and `sequeless-knowledge`.

## Open prototype issues

- [#1](https://github.com/sequeless/sequeless-prototype/issues/1), [#9](https://github.com/sequeless/sequeless-prototype/issues/9), [#10](https://github.com/sequeless/sequeless-prototype/issues/10): Phase 7 maps (meta-model evolution and migration, the migration execution model, the REST contract for ontology evolution). They were deferred until the extraction finished, which it has. Whether they resume is an owner decision.
- [#53](https://github.com/sequeless/sequeless-prototype/issues/53): owner item, Maven Central namespace verification. Owner-only.
- [#67](https://github.com/sequeless/sequeless-prototype/issues/67): Renovate Dependency Dashboard. A bot-maintained tracker, not a unit of work.

## Release gaps: all closed

- sequeless-kernel 0.1.1: the gap was repaired on 2026-11-13. The `autorelease: snapshot` label on kernel #12 was swapped to `autorelease: pending`, and the Release run was re-run. Kernel #16 was closed without merging.
- sequeless-filter 0.1.2: never reached GitHub Packages. The decision of 2026-11-13 keeps it GitHub-only, with no republish.
- sequeless-expression: release PRs #21 and #22 merged on 2026-11-13 (tags `expression-jexl-adapter-v0.1.3` and `expression-spring-boot-autoconfig-v0.1.4`).
- sequeless-ontology: release PR #16 merged as `4a63388` on 2026-11-13. The Q4 release chain completed on 2026-11-14.

## Open follow-ups

These were open on the 2026-11-14 record and are still open on main. They are not tracked as issues.

- **Migration V8 timing and the claim index (owner decision).** Branch `spec-13-dead-letter-index-v8` is held and unmerged. Branch `spec-13-dead-letter-index-v9` also exists on origin, with no PR. The index `sq_outbox_unprocessed_dispatchable_idx` exists on main, created by V4 and rebuilt by V5. The V8 rebuild that excludes dead-lettered rows is on that branch only. The owner picks a window for the exclusive-lock rebuild, or asks for the non-transactional route.
- **DR-11 misattribution.** Several docs cite "Phase 6 (DR-11)" for the outbox dispatchable kinds and for materialised derivations. DR-11 in `docs/architecture/02-decision-records.md` is "Authorisation port first". One coupled site is `sequeless-app/src/main/resources/ontology/reference.ttl` line 251; its byte-copy under `sequeless-ui/` is not changed here. The full list is at `154735f:docs/extraction/remaining-work.md`, lines 303 to 307.
- **Mockito 5.14.2 in sequeless-ontology.** Untested on JDK 25, and no code uses it. Bump it before the first Mockito test lands. Not re-checked on 2026-11-28; the repo is outside this one.

## Resolved since the 2026-11-14 record

- P5b: the Temporal `activities.recompute` call is gone from main. No match remains in `*.java`, and no change-event workflow file exists.

## Kept docs

The spec 13 plan files and `resume-plan-spec13.md` were removed as landed plans. The handoff links each last version. `prefactor-plan.md` is kept: it was superseded and never built.
