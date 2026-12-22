# Product direction — founder-first

Approved product direction, 2026-12-20. See [PRD](PRD.md) and [decision register](decision-register.md).

## Thesis

Coding intelligence is increasingly commoditized; the founder bottleneck is turning business intent into coherent, testable engineering work. Solutions Studio is a persistent product-planning and requirements control plane, not another coding agent, a generic chatbot or an artifact generator. It should increase delivered product capabilities per founder hour.

## Operating model

The founder supplies business plan, vision, customer context, wish list and technical evidence, selects priorities and resolves material decisions. Solutions Studio reads approved repositories, compiles requirements, proposes a roadmap, designs shared contracts, produces a reviewed epic and exports a frozen execution contract. The SDLC factory performs code-level planning, implementation, validation, independent code reviews, batch execution and release promotion. The founder explicitly accepts actual delivered behavior. Small tactical fixes remain direct coding-agent work.

## Product invariants

One self-hosted operator, multiple isolated products, multiple reference repositories but one implementation repository per epic. Manual selection and approval; high autonomous analysis. Immutable source and requirement lineage; accepted assumptions are labeled; exact baseline/candidate authority; no competing generated truths. Progressive elaboration: roadmap broad, selected epic detailed. Optional artifacts only as applicable. Read-only repository intelligence; explicitly authorized GitHub issue mutation; no automatic SDLC starts or merges.

## Strategic priority

Use the already implemented enterprise kernel; close the end-user workflow, repository grounding and whole-epic compilation gaps before further governance expansion. The six batches and founder pilot prove the loop. Do not build feedback automation, more integrations, collaboration or advanced ingestion before actual evidence of utility.

## Metrics

Primary: founder hours per accepted epic and accepted product capabilities per founder intervention hour. Track requirement-driven rework, manual story rewriting, known blocking decisions at export, batch interruptions, cost and cycle time where measurable. No unsupported ROI claims.

## Enterprise future

Retain existing OIDC, authorization, persistence, governance, evidence and optional projections. The original enterprise pilot #99 is deferred, not superseded by the founder pilot. Preserve historical [enterprise PRD](archive/PRD-enterprise-v1.4.md) and validation reports.

## External design ecosystem

Specialist design tools such as Claude Design and Google Stitch own visual exploration; Solutions Studio owns design intake, authority reconciliation, behavior and visual acceptance contracts; SDLC owns implementation and fidelity verification. Portable file import and design brief export are sufficient for MVP. Preserve the actual approved screenshots, design system and assets; do not copy generated markup as mandatory implementation or couple to proprietary APIs. See [external design artifacts](external-design-artifacts.md).

## Reusable architecture policy

Architecture is a product-level approved planning policy, not an SDLC hardcoded default. Recommend Clean Architecture + pragmatic DDD + modular monolith for substantial greenfield business applications; use simpler layering when appropriate; preserve existing architecture on brownfield work. Solutions Studio proposes domain boundaries, contracts, ADRs and operator bootstrap specification. The founder approves material choices, seeds repositories outside Studio, and verifies real onboarding; SDLC implements executable stories and runs existing deterministic gates. Automatic initialization is post-MVP. See [architecture policies](architecture-policies.md).
