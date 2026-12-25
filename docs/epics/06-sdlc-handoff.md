# E6 — SDLC handoff and product integration

Status: merged via [#207](https://github.com/opsclawd/solutions-studio/pull/207). Tracking issue [#115](https://github.com/opsclawd/solutions-studio/issues/115) is closed and was never executable. This specification preserves the original implementation contract; promotion is not evidence of human-pilot completion.

## Objective

Provide safe authorized GitHub export and a cohesive self-hosted founder workflow ending in a batch manifest.

## Ordered implementation stories

| Issue                                                                                                                      | Outcome                                                                                                                               | Direct prerequisites                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [#147](https://github.com/opsclawd/solutions-studio/issues/147) — Versioned self-contained epic handoff package            | Render a portable, content-addressed implementation contract from an approved epic candidate.                                         | [#146](https://github.com/opsclawd/solutions-studio/issues/146)                                                                  |
| [#148](https://github.com/opsclawd/solutions-studio/issues/148) — SDLC-compatible GitHub issue rendering                   | Render complete GitHub implementation issues compatible with the existing SDLC issue and dependency conventions.                      | [#147](https://github.com/opsclawd/solutions-studio/issues/147)                                                                  |
| [#149](https://github.com/opsclawd/solutions-studio/issues/149) — Authorized epic export, idempotency and staleness        | Export all approved implementation stories to the chosen GitHub repository reliably without duplicating or silently rewriting issues. | [#148](https://github.com/opsclawd/solutions-studio/issues/148)                                                                  |
| [#150](https://github.com/opsclawd/solutions-studio/issues/150) — Ordered SDLC manifest and batch command                  | Generate the exact execution input for the existing SDLC release-batch CLI without coupling runtimes.                                 | [#149](https://github.com/opsclawd/solutions-studio/issues/149)                                                                  |
| [#151](https://github.com/opsclawd/solutions-studio/issues/151) — Unified founder workflow, navigation and recovery        | Deliver one coherent browser experience across existing and new workspaces instead of disconnected engineering consoles.              | [#147](https://github.com/opsclawd/solutions-studio/issues/147), [#150](https://github.com/opsclawd/solutions-studio/issues/150) |
| [#152](https://github.com/opsclawd/solutions-studio/issues/152) — Cumulative technical MVP exit gate and pilot preparation | Prove the full founder workflow across all six batches and prepare an actual human-operated product pilot.                            | [#151](https://github.com/opsclawd/solutions-studio/issues/151)                                                                  |

The linked implementation issue bodies are authoritative for detailed scope, AC, validation, exclusions and exit gate. No parent or human-only task is an implementation prerequisite.

## Exit gate

Cumulative deterministic browser/API workflow from empty product to approved epic, fake-provider export, verified manifest, retries without duplicates, scope isolation, recovery and staleness checks; real pilot runbook prepared. Human pilot remains separate.

Additionally demonstrate portable approved design bytes, verified immutable agent-accessible references, fail-closed missing/mismatched assets and cumulative design/no-design workflow; actual visual fidelity is human-pilot evidence.

See [external design artifacts](../external-design-artifacts.md).

Handoff includes exact approved normative architecture/model/ADR content, applicable boundary AC and verified onboarding evidence; cumulative fixture exercises greenfield planning-only, seeded, stale/unapproved policy/seed rejection, brownfield preserve-existing and lightweight paths. Human bootstrap remains separate.

See [architecture policies](../architecture-policies.md).

## Exclusions

Direct SDLC execution or monitoring, auto-promotion, automatic external overwrites, enterprise collaboration.

## Batch command

From automation checkout (verify registered repo ID):

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 147,148,149,150,151,152 --source-branch main
```

Verify exact candidate SHA, run cumulative regressions and relevant smoke tests; approve/promote only using SDLC operator policy. No automated agent may fabricate a human sign-off or real pilot evidence.
