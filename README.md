# Solutions Studio

**Founder-operated product intelligence and planning for autonomous software delivery.**

Solutions Studio converts a founder's business plan, product vision, feature wishes and existing repository knowledge into verified, implementation-ready epics. The founder decides what matters and approves material product decisions; Solutions Studio proposes, analyzes, reconciles and compiles the work; the [AI SDLC Orchestrator](https://github.com/opsclawd/automation) implements and verifies approved GitHub issues.

```text
Product knowledge + repository evidence + founder intent
  -> feature inventory / proposed roadmap (optional for a direct epic)
  -> discovery and grouped decisions
  -> immutable verified requirements baseline
  -> shared solution design, optional external design round trip and applicable projections
  -> complete story set, independent review, epic readiness
  -> founder approves exact candidate and export
  -> GitHub issues + ordered SDLC release-batch manifest
  -> operator starts SDLC; independently accepts delivered epic
```

## Product boundary

- Single founder first; enterprise later. Self-hosted, single operator; multiple products, one target implementation repository per epic.
- Markdown, plain text, pasted content, GitHub and optional portable external design packages are initial knowledge inputs.
- AI performs analysis autonomously; material business decisions and export remain founder-controlled.
- Requirements, evidence and baselines are immutable and traceable; generated artifacts are projections, not competing authority.
- GitHub is the delivery boundary. Solutions Studio does not modify source code, run SDLC batches or approve releases.
- Existing TypeScript clean architecture, generation ports, requirements kernel, validations, identity, persistence and export are retained. Existing enterprise capabilities are not mandatory steps for the founder workflow.

## Current state and roadmap

The enterprise-oriented technical Phase 1–4 foundation was implemented and historically validated in September 2026. A full real-world pilot has not been demonstrated. The founder-first direction was approved on 2026-12-20; E1 was merged in [PR #159](https://github.com/opsclawd/solutions-studio/pull/159); E2 and E3 were promoted in PRs #171 and #179; E4 is underway, and E5–E6 remain planned (41 implementation stories in the full roadmap). The historic enterprise pilot (#99) remains deferred, not completed.

| Batch | Epic                                                                                   | Implementation issues                                                                                                                                                                                                                                                                                                               |
| ----- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | [Operational readiness](docs/epics/01-operational-readiness.md)                        | [#116](https://github.com/opsclawd/solutions-studio/issues/116)–[#119](https://github.com/opsclawd/solutions-studio/issues/119)                                                                                                                                                                                                     |
| 2     | [Product knowledge and repository intelligence](docs/epics/02-product-knowledge.md)    | [#120](https://github.com/opsclawd/solutions-studio/issues/120)–[#126](https://github.com/opsclawd/solutions-studio/issues/126) + [#160](https://github.com/opsclawd/solutions-studio/issues/160)                                                                                                                                   |
| 3     | [Autonomous discovery and founder decisions](docs/epics/03-discovery-and-decisions.md) | [#127](https://github.com/opsclawd/solutions-studio/issues/127)–[#133](https://github.com/opsclawd/solutions-studio/issues/133)                                                                                                                                                                                                     |
| 4     | [Roadmap and initiative planning](docs/epics/04-roadmap-planning.md)                   | [#134](https://github.com/opsclawd/solutions-studio/issues/134)–[#138](https://github.com/opsclawd/solutions-studio/issues/138)                                                                                                                                                                                                     |
| 5     | [Autonomous epic compiler](docs/epics/05-epic-compiler.md)                             | [#139](https://github.com/opsclawd/solutions-studio/issues/139)–[#146](https://github.com/opsclawd/solutions-studio/issues/146) + [#161](https://github.com/opsclawd/solutions-studio/issues/161), [#181](https://github.com/opsclawd/solutions-studio/issues/181), [#182](https://github.com/opsclawd/solutions-studio/issues/182) |
| 6     | [SDLC handoff and product integration](docs/epics/06-sdlc-handoff.md)                  | [#147](https://github.com/opsclawd/solutions-studio/issues/147)–[#152](https://github.com/opsclawd/solutions-studio/issues/152)                                                                                                                                                                                                     |

[Founder MVP pilot #153](https://github.com/opsclawd/solutions-studio/issues/153) is human-operated and never enters a coding batch. See [MVP roadmap](docs/mvp-roadmap.md) for exact batch commands and promotion gates.

## Documentation

- [PRD](docs/PRD.md) — authoritative current product requirements
- [Architecture policies and greenfield foundation](docs/architecture-policies.md) — reusable policy, domain model and manual bootstrap
- [External design artifacts](docs/external-design-artifacts.md) — provider-neutral design contract and handoff
- [Product direction](docs/product-direction.md) — scope, strategy and ownership
- [Architecture](docs/architecture.md) — target design and reuse constraints
- [MVP scope and validation](docs/mvp-scope.md) — MVP boundaries and success criteria
- [Decision register](docs/decision-register.md) — accepted product decisions and delegated engineering defaults
- [MVP roadmap](docs/mvp-roadmap.md) — ordered release batches and exit gates
- [Deployment and operations](docs/deployment-and-operations.md) — existing reference deployment; modernization is Batch 1
- [Historical enterprise PRD](docs/archive/PRD-enterprise-v1.4.md) and [previous README](docs/archive/README-enterprise.md) — archived historical context, not current scope

## Development and verification (existing baseline)

Install Node 22 and pnpm, then `pnpm install --frozen-lockfile`. Existing commands include `pnpm lint`, `pnpm format`, `pnpm boundaries`, `pnpm -r --if-present build`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration` and `pnpm test:browser`. The orchestrator provides `exit-gate:phase1` through `exit-gate:phase4` scripts. See the deployment runbook and Batch 1 for real-provider and authenticated deployment validation. Fixture/fake-provider results must never be represented as a real pilot.

Historical candidate reports remain under `docs/phase-*-candidate-validation-report.md`; the original approval applies only to its named candidate. Do not infer approval of a new SHA from historical reports.
