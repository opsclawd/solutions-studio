# E3 — Autonomous discovery and founder decisions

Status: merged via [#179](https://github.com/opsclawd/solutions-studio/pull/179). Tracking issue [#112](https://github.com/opsclawd/solutions-studio/issues/112) is closed and was never executable. This specification preserves the original implementation contract; promotion is not evidence of human-pilot completion.

## Objective

Turn feature intent into reviewed requirements through durable jobs and grouped founder decisions.

## Ordered implementation stories

| Issue                                                                                                                         | Outcome                                                                                                                       | Direct prerequisites                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#127](https://github.com/opsclawd/solutions-studio/issues/127) — Persistent discovery sessions and background work lifecycle | Allow long-running discovery and later planning operations to execute durably without blocking browser requests.              | [#126](https://github.com/opsclawd/solutions-studio/issues/126)                                                                                                                                                                                                                                                                     |
| [#128](https://github.com/opsclawd/solutions-studio/issues/128) — Feature intent and candidate requirements compilation       | Compile a founder's feature intent and relevant product/repository evidence into traceable candidate requirements.            | [#127](https://github.com/opsclawd/solutions-studio/issues/127)                                                                                                                                                                                                                                                                     |
| [#129](https://github.com/opsclawd/solutions-studio/issues/129) — Cross-source gap and contradiction analysis                 | Identify material gaps, ambiguity and conflicts before a founder approves implementation scope.                               | [#128](https://github.com/opsclawd/solutions-studio/issues/128)                                                                                                                                                                                                                                                                     |
| [#130](https://github.com/opsclawd/solutions-studio/issues/130) — Contextual clarification proposals                          | Turn material findings into concise decision requests with concrete alternatives and recommended resolutions.                 | [#129](https://github.com/opsclawd/solutions-studio/issues/129)                                                                                                                                                                                                                                                                     |
| [#131](https://github.com/opsclawd/solutions-studio/issues/131) — Founder decision queue and authenticated authority          | Enable the founder to resolve grouped product decisions efficiently without individually approving every routine requirement. | [#130](https://github.com/opsclawd/solutions-studio/issues/130)                                                                                                                                                                                                                                                                     |
| [#132](https://github.com/opsclawd/solutions-studio/issues/132) — Iterative reconciliation and baseline successor semantics   | Feed founder decisions back into the canonical requirements model and preserve historical approval boundaries.                | [#131](https://github.com/opsclawd/solutions-studio/issues/131)                                                                                                                                                                                                                                                                     |
| [#133](https://github.com/opsclawd/solutions-studio/issues/133) — Discovery readiness and integrated founder workspace        | Deliver a usable discovery-to-approved-scope experience with minimal founder interruption.                                    | [#128](https://github.com/opsclawd/solutions-studio/issues/128), [#129](https://github.com/opsclawd/solutions-studio/issues/129), [#130](https://github.com/opsclawd/solutions-studio/issues/130), [#131](https://github.com/opsclawd/solutions-studio/issues/131), [#132](https://github.com/opsclawd/solutions-studio/issues/132) |

The linked implementation issue bodies are authoritative for detailed scope, AC, validation, exclusions and exit gate. No parent or human-only task is an implementation prerequisite.

## Exit gate

A feature can be analyzed from evidence, material findings become actionable proposals, authenticated grouped decisions drive reconciliation and exact baseline freeze; stale or unresolved blockers fail closed; cancellation/restart recovery works.

Additionally demonstrate design-first discovery from available design text/confirmed observations, material behavior ambiguity and exact reconciliation; no unsupported image-analysis claims.

See [external design artifacts](../external-design-artifacts.md).

## Exclusions

Automatic material decisions, chat as canonical state, multi-agent swarm, coding.

## Batch command

From automation checkout (verify registered repo ID):

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 127,128,129,130,131,132,133 --source-branch main
```

Verify exact candidate SHA, run cumulative regressions and relevant smoke tests; approve/promote only using SDLC operator policy. No automated agent may fabricate a human sign-off or real pilot evidence.
