# E1 — Operational readiness

Status: merged via [#159](https://github.com/opsclawd/solutions-studio/pull/159). Tracking issue [#110](https://github.com/opsclawd/solutions-studio/issues/110) is closed and was never executable. This specification preserves the original implementation contract; promotion is not evidence of human-pilot completion.

## Objective

Restore a reproducible, supported, secure self-hosted baseline without product redesign.

## Ordered implementation stories

| Issue                                                                                                               | Outcome                                                                                                                         | Direct prerequisites                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#116](https://github.com/opsclawd/solutions-studio/issues/116) — Dependency and security baseline                  | Make the existing application build and run on supported dependency versions without changing product behavior.                 | None                                                                                                                                                                                              |
| [#117](https://github.com/opsclawd/solutions-studio/issues/117) — Real generation provider runtime                  | Make a configured real generation provider usable by the self-hosted server, not just test scripts.                             | [#116](https://github.com/opsclawd/solutions-studio/issues/116)                                                                                                                                   |
| [#118](https://github.com/opsclawd/solutions-studio/issues/118) — Self-hosted stack and safe GitHub connectivity    | Make single-operator deployment reproducible with authenticated UI, persistent storage and safe configured GitHub connectivity. | [#116](https://github.com/opsclawd/solutions-studio/issues/116), [#117](https://github.com/opsclawd/solutions-studio/issues/117)                                                                  |
| [#119](https://github.com/opsclawd/solutions-studio/issues/119) — Regression gates and candidate readiness evidence | Reconcile stale readiness records and exercise all technical gates in CI and the operator smoke procedure.                      | [#116](https://github.com/opsclawd/solutions-studio/issues/116), [#117](https://github.com/opsclawd/solutions-studio/issues/117), [#118](https://github.com/opsclawd/solutions-studio/issues/118) |

The linked implementation issue bodies are authoritative for detailed scope, AC, validation, exclusions and exit gate. No parent or human-only task is an implementation prerequisite.

## Exit gate

A clean deployment and authenticated browser/API path work, data survives restart, a configured real provider is demonstrably usable, deterministic Phase 1–4 and existing regression gates pass, and historical approval records are consistent. Actual provider and operator results are recorded separately from fixtures.

## Exclusions

New product features; framework rewrite; mandatory new generation providers; enterprise rollout.

## Batch command

From automation checkout (verify registered repo ID):

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 116,117,118,119 --source-branch main
```

Verify exact candidate SHA, run cumulative regressions and relevant smoke tests; approve/promote only using SDLC operator policy. No automated agent may fabricate a human sign-off or real pilot evidence.
