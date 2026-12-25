# Founder MVP release roadmap

Approved direction: 2026-12-20. All six implementation batches promoted by 2026-12-24; founder pilot outstanding. 6 batches / 41 stories / 1 human pilot. [PRD](PRD.md), [scope](mvp-scope.md), [decisions](decision-register.md), [machine-readable batches](epics/batches.json).

## Completion and verification

As of 2026-12-24, all six founder MVP implementation batches (41 stories) are merged. The cumulative fixture integration and browser regression suite passed in [CI run 51607518657](https://github.com/opsclawd/solutions-studio/actions/runs/51607518657) for `6bd660f8eaf8c97f33941530cbd78070977318a2`. This is historical, commit-specific automated evidence, not approval of a later commit or proof of live-provider, deployment, or human-pilot success.

- E1: [#159](https://github.com/opsclawd/solutions-studio/pull/159)
- E2: [#171](https://github.com/opsclawd/solutions-studio/pull/171)
- E3: [#179](https://github.com/opsclawd/solutions-studio/pull/179)
- E4: [#188](https://github.com/opsclawd/solutions-studio/pull/188)
- E5: [#200](https://github.com/opsclawd/solutions-studio/pull/200)
- E6: [#207](https://github.com/opsclawd/solutions-studio/pull/207)

The commands below are retained as historical execution records, not instructions to start another batch. Do not re-enqueue completed stories. For new remediation, create separately scoped issues and apply normal SDLC policy.

## Execution order and boundaries

| Batch                                                                                  | Tracking epic                                                   | Implementation issues                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Exit story                                                      |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [E1 — Operational readiness](epics/01-operational-readiness.md)                        | [#110](https://github.com/opsclawd/solutions-studio/issues/110) | [#116](https://github.com/opsclawd/solutions-studio/issues/116), [#117](https://github.com/opsclawd/solutions-studio/issues/117), [#118](https://github.com/opsclawd/solutions-studio/issues/118), [#119](https://github.com/opsclawd/solutions-studio/issues/119)                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | [#119](https://github.com/opsclawd/solutions-studio/issues/119) |
| [E2 — Product knowledge and repository intelligence](epics/02-product-knowledge.md)    | [#111](https://github.com/opsclawd/solutions-studio/issues/111) | [#120](https://github.com/opsclawd/solutions-studio/issues/120), [#121](https://github.com/opsclawd/solutions-studio/issues/121), [#122](https://github.com/opsclawd/solutions-studio/issues/122), [#123](https://github.com/opsclawd/solutions-studio/issues/123), [#124](https://github.com/opsclawd/solutions-studio/issues/124), [#125](https://github.com/opsclawd/solutions-studio/issues/125), [#160](https://github.com/opsclawd/solutions-studio/issues/160), [#126](https://github.com/opsclawd/solutions-studio/issues/126)                                                                                                                                                                                                    | [#126](https://github.com/opsclawd/solutions-studio/issues/126) |
| [E3 — Autonomous discovery and founder decisions](epics/03-discovery-and-decisions.md) | [#112](https://github.com/opsclawd/solutions-studio/issues/112) | [#127](https://github.com/opsclawd/solutions-studio/issues/127), [#128](https://github.com/opsclawd/solutions-studio/issues/128), [#129](https://github.com/opsclawd/solutions-studio/issues/129), [#130](https://github.com/opsclawd/solutions-studio/issues/130), [#131](https://github.com/opsclawd/solutions-studio/issues/131), [#132](https://github.com/opsclawd/solutions-studio/issues/132), [#133](https://github.com/opsclawd/solutions-studio/issues/133)                                                                                                                                                                                                                                                                     | [#133](https://github.com/opsclawd/solutions-studio/issues/133) |
| [E4 — Roadmap and initiative planning](epics/04-roadmap-planning.md)                   | [#113](https://github.com/opsclawd/solutions-studio/issues/113) | [#134](https://github.com/opsclawd/solutions-studio/issues/134), [#135](https://github.com/opsclawd/solutions-studio/issues/135), [#136](https://github.com/opsclawd/solutions-studio/issues/136), [#137](https://github.com/opsclawd/solutions-studio/issues/137), [#138](https://github.com/opsclawd/solutions-studio/issues/138)                                                                                                                                                                                                                                                                                                                                                                                                       | [#138](https://github.com/opsclawd/solutions-studio/issues/138) |
| [E5 — Autonomous epic compiler](epics/05-epic-compiler.md)                             | [#114](https://github.com/opsclawd/solutions-studio/issues/114) | [#139](https://github.com/opsclawd/solutions-studio/issues/139), [#140](https://github.com/opsclawd/solutions-studio/issues/140), [#181](https://github.com/opsclawd/solutions-studio/issues/181), [#182](https://github.com/opsclawd/solutions-studio/issues/182), [#141](https://github.com/opsclawd/solutions-studio/issues/141), [#161](https://github.com/opsclawd/solutions-studio/issues/161), [#142](https://github.com/opsclawd/solutions-studio/issues/142), [#143](https://github.com/opsclawd/solutions-studio/issues/143), [#144](https://github.com/opsclawd/solutions-studio/issues/144), [#145](https://github.com/opsclawd/solutions-studio/issues/145), [#146](https://github.com/opsclawd/solutions-studio/issues/146) | [#146](https://github.com/opsclawd/solutions-studio/issues/146) |
| [E6 — SDLC handoff and product integration](epics/06-sdlc-handoff.md)                  | [#115](https://github.com/opsclawd/solutions-studio/issues/115) | [#147](https://github.com/opsclawd/solutions-studio/issues/147), [#148](https://github.com/opsclawd/solutions-studio/issues/148), [#149](https://github.com/opsclawd/solutions-studio/issues/149), [#150](https://github.com/opsclawd/solutions-studio/issues/150), [#151](https://github.com/opsclawd/solutions-studio/issues/151), [#152](https://github.com/opsclawd/solutions-studio/issues/152)                                                                                                                                                                                                                                                                                                                                      | [#152](https://github.com/opsclawd/solutions-studio/issues/152) |

The dependency graph is directed from earlier implementation prerequisites to later consumers. Every declared prerequisite is an existing implementation issue earlier in the listed execution order, not necessarily earlier numerically; parent trackers and human pilots are deliberately excluded. Original admission required each preceding candidate to be verified and promoted to main. Use current [automation release documentation](https://github.com/opsclawd/automation/blob/main/docs/quickstart.md#release-batch-orchestration); register the Solutions Studio checkout and confirm actual repository ID. Commands assume its ID is `opsclawd/solutions-studio` and source branch main. Run commands from the automation checkout, not Solutions Studio.

## E1 — Operational readiness

Restore a reproducible, supported, secure self-hosted baseline without product redesign.

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 116,117,118,119 --source-branch main
```

**Exit gate:** A clean deployment and authenticated browser/API path work, data survives restart, a configured real provider is demonstrably usable, deterministic Phase 1–4 and existing regression gates pass, and historical approval records are consistent. Actual provider and operator results are recorded separately from fixtures.

See [epic spec](epics/01-operational-readiness.md) and [#110](https://github.com/opsclawd/solutions-studio/issues/110) for tracking.

## E2 — Product knowledge and repository intelligence

Create the durable product/initiative scope and knowledge intake/context layer.

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 120,121,122,123,124,125,160,126 --source-branch main
```

**Exit gate:** Two isolated products, immutable Markdown/text revisions, read-only registered repository at exact commit, grounded capability snapshot, bounded context manifest and complete browser intake are demonstrable; legacy data survives migration and backup/restore.

Additionally demonstrate safe import of a product design system and initiative design package with exact screenshot/reference bytes, provenance, revision and scoped context; no-design path remains valid.

See [epic spec](epics/02-product-knowledge.md) and [#111](https://github.com/opsclawd/solutions-studio/issues/111) for tracking.

## E3 — Autonomous discovery and founder decisions

Turn feature intent into reviewed requirements through durable jobs and grouped founder decisions.

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 127,128,129,130,131,132,133 --source-branch main
```

**Exit gate:** A feature can be analyzed from evidence, material findings become actionable proposals, authenticated grouped decisions drive reconciliation and exact baseline freeze; stale or unresolved blockers fail closed; cancellation/restart recovery works.

Additionally demonstrate design-first discovery from available design text/confirmed observations, material behavior ambiguity and exact reconciliation; no unsupported image-analysis claims.

See [epic spec](epics/03-discovery-and-decisions.md) and [#112](https://github.com/opsclawd/solutions-studio/issues/112) for tracking.

## E4 — Roadmap and initiative planning

Convert broad feature wishes into a grounded and dependency-aware roadmap with founder authority.

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 134,135,136,137,138 --source-branch main
```

**Exit gate:** Feature inventory, capability overlap, priority/dependency proposals, grouped roadmap and explicit approval/selection work; direct one-off epic remains possible, future initiatives are not fully specified.

See [epic spec](epics/04-roadmap-planning.md) and [#113](https://github.com/opsclawd/solutions-studio/issues/113) for tracking.

## E5 — Autonomous epic compiler

Compile an approved initiative into one complete, independently reviewed, implementation-ready story set.

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 139,140,181,182,141,161,142,143,144,145,146 --source-branch main
```

**Exit gate:** Exact source/baseline/design, applicable validated artifacts, explicit scope and AC, complete mapped coverage, valid dependencies, independent review, final integration story and founder candidate approval; known blockers or stale evidence prevent readiness.

Additionally demonstrate optional brief-return or design-first visual intent contract, applicable visual AC and final integration verification; stale/conflicting required designs block readiness; no-design path remains valid.

Additionally demonstrate approved architecture policy, domain model and manual bootstrap spec, planning-only greenfield vs execution readiness, architecture AC and preserve-existing brownfield; missing/stale approval or seed evidence blocks applicable export.

See [epic spec](epics/05-epic-compiler.md) and [#114](https://github.com/opsclawd/solutions-studio/issues/114) for tracking.

## E6 — SDLC handoff and product integration

Provide safe authorized GitHub export and a cohesive self-hosted founder workflow ending in a batch manifest.

```bash
pnpm --filter @ai-sdlc/api dev releases start --repo-id opsclawd/solutions-studio --issues 147,148,149,150,151,152 --source-branch main
```

**Exit gate:** Cumulative deterministic browser/API workflow from empty product to approved epic, fake-provider export, verified manifest, retries without duplicates, scope isolation, recovery and staleness checks; real pilot runbook prepared. Human pilot remains separate.

Additionally demonstrate portable approved design bytes, verified immutable agent-accessible references, fail-closed missing/mismatched assets and cumulative design/no-design workflow; actual visual fidelity is human-pilot evidence.

Additionally demonstrate exact architectural handoff, unseeded export rejection, seeded target foundation sequencing, stale policy/exception/seed rejection and brownfield preservation; no automatic initialization.

See [epic spec](epics/06-sdlc-handoff.md) and [#115](https://github.com/opsclawd/solutions-studio/issues/115) for tracking.

## Release verification policy (retained)

For each batch: allow sequential issue runs to complete, inspect actual release candidate SHA, run cumulative deterministic gates plus relevant browser/deployment and configured real-provider smoke where applicable, record actual evidence, approve and promote exact candidate using SDLC policy. On failure, resume run-owned blockers or batch-owned blockers using their appropriate commands. Do not fabricate approval or treat historical candidate reports as current. If source branch drifts, integrate and reverify. File evidence-backed remediation in the affected batch if necessary. Close parent tracker after actual verified promotion.

## Human pilot

[#153](https://github.com/opsclawd/solutions-studio/issues/153): real product epic, founder-operated only. Execute after all technical batches promoted. Select real feature, authorize real GitHub export, run SDLC batch, independently accept complete feature and record measured effort/rework and limitations. [#99](https://github.com/opsclawd/solutions-studio/issues/99) remains deferred enterprise pilot. Neither is an execution dependency or batch item.

## Post-MVP

Delivery feedback and continuous knowledge, customer/competitive intelligence, advanced ingestion/retrieval, direct SDLC integration and enterprise collaboration only after actual founder utility is demonstrated.

## Historical external design scope revision

E1 merged via [PR #159](https://github.com/opsclawd/solutions-studio/pull/159); no E1 changes or rerun. Its PR reports CI and real-provider smoke success, but Docker deployment smoke not executed on the implementation host; this amendment does not establish that outstanding evidence. At that design amendment, E2–E6 contained 35 remaining implementation issues. #160 belongs before #126, #161 before #142. Do not sort the issue list numerically. Use [the external design contract](external-design-artifacts.md) and updated manifest. Human pilot #153 must verify actual UI design fidelity; a non-UI pilot leaves that portion outstanding.

## Historical architecture policy scope revision

At this amendment, E1–E3 had been promoted through PRs #159, #171 and #179; E4 was unchanged. E5 gains [#181](https://github.com/opsclawd/solutions-studio/issues/181) and [#182](https://github.com/opsclawd/solutions-studio/issues/182) before [#141](https://github.com/opsclawd/solutions-studio/issues/141); E6 retains its six stories with amended architecture and greenfield readiness. Total 41 implementation stories. The [architecture policies specification](architecture-policies.md) distinguishes planning-only bootstrap outputs from execution-ready handoff. Operator seeds and verifies target outside Studio; no additional epic or automatic repository initialization. The planning update was required before E5; preserve original issue order rather than sorting IDs numerically.
