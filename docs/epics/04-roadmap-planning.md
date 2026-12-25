# E4 — Roadmap and initiative planning

Status: merged via [#188](https://github.com/opsclawd/solutions-studio/pull/188). Tracking issue [#113](https://github.com/opsclawd/solutions-studio/issues/113) is closed and was never executable. This specification preserves the original implementation contract; promotion is not evidence of human-pilot completion.

## Objective

Convert broad feature wishes into a grounded and dependency-aware roadmap with founder authority.

## Ordered implementation stories

| Issue                                                                                                                  | Outcome                                                                                                                          | Direct prerequisites                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [#134](https://github.com/opsclawd/solutions-studio/issues/134) — Grounded feature inventory and deduplication         | Convert large unstructured feature wish lists into a persistent, editable feature inventory without fully specifying every item. | [#133](https://github.com/opsclawd/solutions-studio/issues/133)                                                                  |
| [#135](https://github.com/opsclawd/solutions-studio/issues/135) — Existing-capability and backlog alignment            | Compare proposed features against observed implementation and existing planned work before roadmap generation.                   | [#134](https://github.com/opsclawd/solutions-studio/issues/134)                                                                  |
| [#136](https://github.com/opsclawd/solutions-studio/issues/136) — Business-value priorities and prerequisite proposals | Propose defensible feature priorities and dependencies aligned with founder-supplied business goals.                             | [#134](https://github.com/opsclawd/solutions-studio/issues/134), [#135](https://github.com/opsclawd/solutions-studio/issues/135) |
| [#137](https://github.com/opsclawd/solutions-studio/issues/137) — Roadmap generation and coherent epic grouping        | Produce a proposed roadmap of coherent initiatives and release sequence from the accepted feature inventory.                     | [#136](https://github.com/opsclawd/solutions-studio/issues/136)                                                                  |
| [#138](https://github.com/opsclawd/solutions-studio/issues/138) — Roadmap review, approval and initiative selection    | Give the founder an actionable roadmap UI with explicit priority authority and progressive elaboration.                          | [#137](https://github.com/opsclawd/solutions-studio/issues/137)                                                                  |

The linked implementation issue bodies are authoritative for detailed scope, AC, validation, exclusions and exit gate. No parent or human-only task is an implementation prerequisite.

## Exit gate

Feature inventory, capability overlap, priority/dependency proposals, grouped roadmap and explicit approval/selection work; direct one-off epic remains possible, future initiatives are not fully specified.

## Exclusions

Automatic strategy choices, invented ROI, dates, detailed future backlogs, cross-repo batch.

## Batch command

From automation checkout (verify registered repo ID):

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 134,135,136,137,138 --source-branch main
```

Verify exact candidate SHA, run cumulative regressions and relevant smoke tests; approve/promote only using SDLC operator policy. No automated agent may fabricate a human sign-off or real pilot evidence.
