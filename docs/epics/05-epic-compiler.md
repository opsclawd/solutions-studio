# E5 — Autonomous epic compiler

Status: merged via [#200](https://github.com/opsclawd/solutions-studio/pull/200). Tracking issue [#114](https://github.com/opsclawd/solutions-studio/issues/114) is closed and was never executable. This specification preserves the original implementation contract; promotion is not evidence of human-pilot completion.

## Objective

Compile an approved initiative into one complete, independently reviewed, implementation-ready story set.

## Ordered implementation stories

| Issue                                                                                                                                     | Outcome                                                                                                                                                                                                                                                  | Direct prerequisites                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#139](https://github.com/opsclawd/solutions-studio/issues/139) — Durable epic compilation lifecycle                                      | Orchestrate one selected initiative into a versioned engineering handoff candidate.                                                                                                                                                                      | [#138](https://github.com/opsclawd/solutions-studio/issues/138)                                                                                                                                   |
| [#140](https://github.com/opsclawd/solutions-studio/issues/140) — Verified epic scope and behavioral specification                        | Compile a complete source-grounded specification and identify missing product decisions.                                                                                                                                                                 | [#139](https://github.com/opsclawd/solutions-studio/issues/139)                                                                                                                                   |
| [#181](https://github.com/opsclawd/solutions-studio/issues/181) — Versioned product architecture policies and founder authority           | Give every product a persistent, reusable, founder-approved architecture policy that can guide greenfield and brownfield epic compilation without hardcoding architecture assumptions into the SDLC.                                                     | [#140](https://github.com/opsclawd/solutions-studio/issues/140), [#126](https://github.com/opsclawd/solutions-studio/issues/126)                                                                  |
| [#182](https://github.com/opsclawd/solutions-studio/issues/182) — Greenfield architecture, domain model and bootstrap specification       | Compile a founder-approved architecture policy and product scope into a reviewable greenfield foundation specification and pragmatic domain model that downstream epic planning and SDLC can consume; preserve existing architecture on brownfield work. | [#181](https://github.com/opsclawd/solutions-studio/issues/181), [#140](https://github.com/opsclawd/solutions-studio/issues/140)                                                                  |
| [#141](https://github.com/opsclawd/solutions-studio/issues/141) — Repository-aware shared solution design                                 | Establish cross-story engineering constraints and shared contracts without duplicating SDLC planning.                                                                                                                                                    | [#140](https://github.com/opsclawd/solutions-studio/issues/140), [#182](https://github.com/opsclawd/solutions-studio/issues/182)                                                                  |
| [#161](https://github.com/opsclawd/solutions-studio/issues/161) — Design brief, external design reconciliation and visual intent contract | Support the round trip from founder requirements to an external design tool and back into an approved epic, without making Solutions Studio a visual design generator or requiring external-tool API integration.                                        | [#141](https://github.com/opsclawd/solutions-studio/issues/141), [#126](https://github.com/opsclawd/solutions-studio/issues/126), [#133](https://github.com/opsclawd/solutions-studio/issues/133) |
| [#142](https://github.com/opsclawd/solutions-studio/issues/142) — Conditional validated artifacts and design discoveries                  | Generate only artifacts needed to resolve or communicate requirements.                                                                                                                                                                                   | [#141](https://github.com/opsclawd/solutions-studio/issues/141), [#161](https://github.com/opsclawd/solutions-studio/issues/161)                                                                  |
| [#143](https://github.com/opsclawd/solutions-studio/issues/143) — Whole-epic decomposition and story-set compilation                      | Generate a coordinated implementation backlog in one workflow rather than one story at a time.                                                                                                                                                           | [#142](https://github.com/opsclawd/solutions-studio/issues/142)                                                                                                                                   |
| [#144](https://github.com/opsclawd/solutions-studio/issues/144) — Rich acceptance criteria and executable dependency graph                | Make every story self-contained, objectively verifiable and correctly ordered.                                                                                                                                                                           | [#143](https://github.com/opsclawd/solutions-studio/issues/143)                                                                                                                                   |
| [#145](https://github.com/opsclawd/solutions-studio/issues/145) — Independent epic review and bounded remediation                         | Independently review the whole story set against requirements and constraints.                                                                                                                                                                           | [#144](https://github.com/opsclawd/solutions-studio/issues/144)                                                                                                                                   |
| [#146](https://github.com/opsclawd/solutions-studio/issues/146) — Epic acceptance contract, integration story and readiness               | Freeze execution-ready candidate only when whole-epic readiness is satisfied.                                                                                                                                                                            | [#145](https://github.com/opsclawd/solutions-studio/issues/145)                                                                                                                                   |

The linked implementation issue bodies are authoritative for detailed scope, AC, validation, exclusions and exit gate. No parent or human-only task is an implementation prerequisite.

## Exit gate

Exact source/baseline/design, applicable validated artifacts, explicit scope and AC, complete mapped coverage, valid dependencies, independent review, final integration story and founder candidate approval; known blockers or stale evidence prevent readiness.

Additionally demonstrate optional brief-return or design-first visual intent contract, applicable visual AC and final integration verification; stale/conflicting required designs block readiness; no-design path remains valid.

See [external design artifacts](../external-design-artifacts.md).

Approved architecture policy and greenfield foundation/domain model or grounded brownfield delta are traceable through shared design, stories, review and readiness; unseeded planning is permitted, execution/export is not. No automatic bootstrap or forced architecture migration.

See [architecture policies](../architecture-policies.md).

## Exclusions

Detailed file-level implementation plans, mandatory artifacts, unbounded reviews, GitHub mutation, fabricated approval.

## Batch command

From automation checkout (verify registered repo ID):

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 139,140,181,182,141,161,142,143,144,145,146 --source-branch main
```

Verify exact candidate SHA, run cumulative regressions and relevant smoke tests; approve/promote only using SDLC operator policy. No automated agent may fabricate a human sign-off or real pilot evidence.
