# Solutions Studio

[![CI](https://github.com/opsclawd/solutions-studio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/opsclawd/solutions-studio/actions/workflows/ci.yml)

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

## Current state and completed implementation roadmap

As of 2026-12-24, all six founder MVP implementation batches (41 stories) are merged. The cumulative fixture integration and browser regression suite passed in [CI run 51607518657](https://github.com/opsclawd/solutions-studio/actions/runs/51607518657) for `6bd660f8eaf8c97f33941530cbd78070977318a2`. This is historical, commit-specific automated evidence, not approval of a later commit or proof of live-provider, deployment, or human-pilot success.

The next milestone is the real founder pilot [#153](https://github.com/opsclawd/solutions-studio/issues/153). Live-provider and authenticated deployment checks must be recorded against the selected pilot candidate. The enterprise-oriented Phase 1–4 foundation was historically validated in September 2026; enterprise pilot [#99](https://github.com/opsclawd/solutions-studio/issues/99) remains deferred. Neither pilot is an autonomous implementation issue. The founder MVP is not yet human-validated or production-approved.

Promotion history:

- E1: [#159](https://github.com/opsclawd/solutions-studio/pull/159)
- E2: [#171](https://github.com/opsclawd/solutions-studio/pull/171)
- E3: [#179](https://github.com/opsclawd/solutions-studio/pull/179)
- E4: [#188](https://github.com/opsclawd/solutions-studio/pull/188)
- E5: [#200](https://github.com/opsclawd/solutions-studio/pull/200)
- E6: [#207](https://github.com/opsclawd/solutions-studio/pull/207)

| Batch | Epic                                                                                   | Implementation issues                                                                                                                                                                                                                                                                                                               |
| ----- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | [Operational readiness](docs/epics/01-operational-readiness.md)                        | [#116](https://github.com/opsclawd/solutions-studio/issues/116)–[#119](https://github.com/opsclawd/solutions-studio/issues/119)                                                                                                                                                                                                     |
| 2     | [Product knowledge and repository intelligence](docs/epics/02-product-knowledge.md)    | [#120](https://github.com/opsclawd/solutions-studio/issues/120)–[#126](https://github.com/opsclawd/solutions-studio/issues/126) + [#160](https://github.com/opsclawd/solutions-studio/issues/160)                                                                                                                                   |
| 3     | [Autonomous discovery and founder decisions](docs/epics/03-discovery-and-decisions.md) | [#127](https://github.com/opsclawd/solutions-studio/issues/127)–[#133](https://github.com/opsclawd/solutions-studio/issues/133)                                                                                                                                                                                                     |
| 4     | [Roadmap and initiative planning](docs/epics/04-roadmap-planning.md)                   | [#134](https://github.com/opsclawd/solutions-studio/issues/134)–[#138](https://github.com/opsclawd/solutions-studio/issues/138)                                                                                                                                                                                                     |
| 5     | [Autonomous epic compiler](docs/epics/05-epic-compiler.md)                             | [#139](https://github.com/opsclawd/solutions-studio/issues/139)–[#146](https://github.com/opsclawd/solutions-studio/issues/146) + [#161](https://github.com/opsclawd/solutions-studio/issues/161), [#181](https://github.com/opsclawd/solutions-studio/issues/181), [#182](https://github.com/opsclawd/solutions-studio/issues/182) |
| 6     | [SDLC handoff and product integration](docs/epics/06-sdlc-handoff.md)                  | [#147](https://github.com/opsclawd/solutions-studio/issues/147)–[#152](https://github.com/opsclawd/solutions-studio/issues/152)                                                                                                                                                                                                     |

[Founder MVP pilot #153](https://github.com/opsclawd/solutions-studio/issues/153) is human-operated and never enters a coding batch. See [MVP roadmap](docs/mvp-roadmap.md) for historical batch commands and promotion gates; do not re-enqueue completed batches.

## Documentation

- [PRD](docs/PRD.md) — authoritative current product requirements
- [Architecture policies and greenfield foundation](docs/architecture-policies.md) — reusable policy, domain model and manual bootstrap
- [External design artifacts](docs/external-design-artifacts.md) — provider-neutral design contract and handoff
- [Product direction](docs/product-direction.md) — scope, strategy and ownership
- [Architecture](docs/architecture.md) — target design and reuse constraints
- [MVP scope and validation](docs/mvp-scope.md) — MVP boundaries and success criteria
- [Decision register](docs/decision-register.md) — accepted product decisions and delegated engineering defaults
- [MVP roadmap](docs/mvp-roadmap.md) — ordered release batches and exit gates
- [Founder quick-start](docs/founder-quickstart.md) — operator journey from product creation to accepted delivery
- [Deployment and operations](docs/deployment-and-operations.md) — authenticated self-hosted setup and verification
- [Founder MVP pilot runbook](docs/founder-mvp-pilot-runbook.md) and [report template](docs/founder-mvp-report-template.md) — human-only acceptance evidence
- [Historical enterprise PRD](docs/archive/PRD-enterprise-v1.4.md) and [previous README](docs/archive/README-enterprise.md) — archived historical context, not current scope

## Quick start

For a fixture-only local evaluation, install Docker Engine and Compose, review the [deployment guide](docs/deployment-and-operations.md), and run:

```bash
./scripts/pilot-up.sh --demo
```

Open http://localhost:3000 (default local binding). Demo credentials and fixture data are for evaluation only. Do not enter confidential or real pilot data in demo mode.

For an authenticated live deployment, copy `infra/pilot/.env.pilot.example` to `infra/pilot/.env`, replace all placeholders, configure real generation credentials and scoped GitHub access, then follow the [live setup](docs/deployment-and-operations.md#1-live-single-operator-setup-local-or-private-host). The default is fail-closed for real GitHub mutations. Use the [founder quick-start](docs/founder-quickstart.md) for the actual workflow.

## Architecture and technology

- `packages/domain`: pure TypeScript domain rules and invariants.
- `packages/contracts`: DTO and validation schemas.
- `apps/orchestrator`: Fastify HTTP API, application use cases, provider-neutral ports and infrastructure adapters.
- `apps/web`: Next.js/React founder workspace and isolated interactive prototype runtime.
- PostgreSQL, filesystem/object storage, OIDC (Keycloak reference deployment), and GitHub read/export adapters. Generation uses configured Antigravity or OpenCode CLI adapters.

Dependency direction is enforced by `pnpm boundaries`; business authority is not delegated to an LLM. See [architecture](docs/architecture.md).

## Development and verification

Install Node 22 and the pnpm version declared in `package.json`, then:

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm format
pnpm boundaries
pnpm -r --if-present build
pnpm typecheck
pnpm -r --if-present test
pnpm test:integration
pnpm test:browser
```

Install Playwright Chromium and system dependencies first if needed: `pnpm --filter @solutions-studio/web exec playwright install --with-deps chromium`.

Root `pnpm test` runs orchestrator and web unit tests only. The recursive command above covers domain and contracts too. CI runs the cumulative founder integration test as part of the integration suite and explicitly runs the historical Phase 1–4 CLIs. The standalone founder MVP CLI is a separate candidate verification step:

```bash
pnpm --filter @solutions-studio/orchestrator exit-gate:founder-mvp \
  --candidate-sha "$(git rev-parse HEAD)" \
  --output /tmp/founder-mvp-validation.json \
  --output-markdown /tmp/founder-mvp-validation.md
```

The output is fixture-only. See the [pilot runbook](docs/founder-mvp-pilot-runbook.md) for live generation, authenticated deployment, real GitHub export and independent SDLC acceptance. Historical candidate reports under `docs/phase-*-candidate-validation-report.md` apply only to their named SHA. Never infer human approval or pilot completion from automated results.
