# Product architecture policies and greenfield foundation

Scope amendment: 2026-12-21. Founder-approved extension to E5 and E6; implementation planned. See [PRD](PRD.md), [architecture](architecture.md), [roadmap](mvp-roadmap.md).

## Responsibility boundary

Solutions Studio is architecture-aware; SDLC is architecture-agnostic. Founder approves material architecture choices. Studio proposes reusable policy, domain model and architectural constraints, plans foundational work and generates a manual operator bootstrap specification. SDLC consumes self-contained approved requirements and implements/reviews/verifies them using target repository architecture and deterministic gates. Studio does not create repositories, write target source files, install tooling, configure CI/branch protection, register SDLC repositories or execute commands.

## Profiles are composable

| Profile or choice                                     | Applicability                                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Clean Architecture + pragmatic DDD + modular monolith | Recommended combined default for substantial greenfield business applications; approve before use.        |
| Lightweight layered architecture                      | Simple applications/CRUD/utilities; use meaningful invariants but avoid speculative aggregates and ports. |
| Preserve existing                                     | Brownfield default grounded in pinned repository evidence; no silent migration.                           |
| Custom policy                                         | Explicitly selected project-specific constraints and justified exceptions.                                |

Deployment topology, layering, domain-modeling intensity and stack are distinct choices. A modular monolith can implement Clean Architecture and DDD simultaneously. No automatic microservices or full tactical DDD everywhere.

## Policy authority and versioning

Product policy is immutable once approved, with exact revision/digest, actor, scope, applicable rules, rationale and exceptions. Repository/initiative override must be compatible, scoped, explicitly approved and traceable. Resolve precedence deterministically; security and authority cannot be bypassed by implicit overrides. Distinguish proposed template, repository-observed conventions and approved normative rules. Reuse existing scoped authority, context manifest, policy/engineering decision and reconciliation semantics. Changed material policy or exception stales derived candidates and approval, never rewrites historical exports.

## Greenfield vs brownfield

Explicit greenfield planning-only intent may use a prospective target or registered unseeded repository; no invented commit or existing source evidence. Unknown/inaccessible brownfield is not greenfield. Brownfield shared design is a grounded delta against observed repository architecture and accepted policy; material deviations require approval. A greenfield foundation specification should include business-aligned domain vocabulary, meaningful bounded contexts and interaction contracts, applicable entities/value objects/aggregates/invariants, ownership and transaction boundaries, layers, application ports, composition roots, package/module dependency direction, test strategy, architectural constraints and ADR drafts. Size modeling to complexity and avoid speculative patterns. Pin exact policy, requirements baseline, model and decision revisions; route material conflicts through existing founder queue.

## Manual pre-admission seed

Follow the [SDLC repository onboarding guide](https://github.com/opsclawd/automation/blob/main/docs/onboarding-a-repository.md), verify actual current target requirements, and produce a downloadable planning-only checklist:

- Workspace definition, committed lockfile, base language configuration and real package/export/test; no vacuous empty suite.
- Effective target validation commands, build/lint/typecheck/test and applicable deterministic boundary rules with language-appropriate tooling.
- Verify a deliberately introduced prohibited dependency fails the checker, then remove it; actual test and boundary commands must pass on seed commit.
- CI runs same gates, required check name verified and branch protection configured; required SDLC labels, clean working tree and registered repository.
- Record actual pinned target commit and attributable seed evidence; distinguish read-only observed facts, test output and authenticated operator attestation of external setup. Never claim a run from source/config presence or fixture evidence.

Operator performs seed outside Studio. Planning-only outputs remain available while seed is missing, but no external issue export or batch command until applicable onboarding evidence and verified registered/pinned target exist. Refresh/reconcile and approve exact executable candidate; changes stale affected approval. Foundation implementation stories start after seed and precede consumers; operator checklist and parent trackers never become executable dependencies.

## Story, review and handoff

Relevant stories carry substantive normative rules (not just architecture labels), exact policy/model/decision references, context ownership, applicable invariants, dependency direction, allowed cross-context contracts, ports/composition root and measurable boundary/invariant AC. Independent epic review checks consistency, prerequisite sequencing and unauthorized exceptions; deterministic checks enforce structured conditions. Candidate digest binds effective policy/model, exceptions and seed evidence. Final integration story verifies applicable architecture and behavior, not fabricated human sign-off.

Approved executable package includes architecture policy, domain model/glossary, interaction contracts, relevant ADRs, approved exceptions, boundary/test obligations, and exact digests. Suggested layout: architecture/architecture-policy.md, architecture/domain-model.md, architecture/ADR-*.md and architecture/bootstrap-checklist.md. Render actual normative content in GitHub issues or verified immutable accessible references. Planning-only bootstrap download is not export-ready. Preflight rejects stale policy, missing required architecture content or unverified greenfield seed before mutation. Manifest only includes verified executable issues.

## Implementation and technical validation

E5: [#181](https://github.com/opsclawd/solutions-studio/issues/181) then [#182](https://github.com/opsclawd/solutions-studio/issues/182) before [#141](https://github.com/opsclawd/solutions-studio/issues/141); existing lifecycle, behavioral spec, decomposition, AC, review and readiness issues amended. E6: [#147](https://github.com/opsclawd/solutions-studio/issues/147)–[#152](https://github.com/opsclawd/solutions-studio/issues/152) amended for package, issue rendering, preflight, manifest, UI and cumulative gate. Test unseeded vs seeded greenfield, unauthorized/stale exceptions, non-vacuous seed failures, simple app and brownfield preservation without regressing design workflows. CI fixtures are not evidence of actual operator onboarding. Automatic initialization is deferred post-MVP.
