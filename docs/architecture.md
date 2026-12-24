# Architecture — founder MVP

The E1–E6 implementation was promoted by 2026-12-24. This document describes the architectural contract and retained constraints; promotion and fixture tests do not establish real-world semantic quality, deployment approval, or human pilot completion. See [PRD](PRD.md), [decision register](decision-register.md), and the six [release batches](mvp-roadmap.md).

## Architecture and reuse

Keep existing TypeScript monorepo: packages/domain (pure rules), packages/contracts (DTO schemas), apps/orchestrator (Fastify application/ports/infrastructure), apps/web (Next.js/React). Existing PostgreSQL and filesystem repository/object storage, OIDC and capability authorizer, generation gateways, backup/restore, validations and sandbox are retained. Extend only with scoped capabilities needed by each vertical slice. Do not introduce generic workflow framework or another requirements engine.

```text
Browser: product / knowledge / discovery / roadmap / epic / delivery
  -> authenticated scoped HTTP API
  -> application use cases + durable single-host job lifecycle
  -> domain: product, initiative, source, requirement, finding, baseline,
             feature/roadmap, story set, approval, handoff and mappings
  -> ports: existing repository/object store, generation, validation,
            identity/authorization, backlog; read-only repo context port
  -> adapters: PostgreSQL/filesystem, approved generation runtime,
               GitHub read adapter, GitHub export adapter
```

## Implementation map

- `packages/domain/src`: pure domain rules, requirements authority, product and initiative planning, epic readiness and dependency invariants.
- `packages/contracts/src`: transport DTOs and validation schemas; no dependency on applications.
- `apps/orchestrator/src/application`: scoped use cases, ports and durable workflows; `src/infrastructure` implements generation, GitHub, identity, persistence and validation adapters.
- `apps/orchestrator/src/http/composition.ts`: composition root; HTTP routes expose the application contract.
- `apps/web/src/app` and `src/features`: product, knowledge, discovery, roadmap, epic and handoff views; isolated prototype runtime.
- `.dependency-cruiser.cjs`: enforced dependency rules and explicit composition/harness exceptions.

See the [completed roadmap](mvp-roadmap.md) and [verification runbook](founder-mvp-pilot-runbook.md) for evidence boundaries.

## Scope and data

All planning data belongs to a product; initiative-specific items additionally resolve to an initiative and one registered target repo. Enforce scope in server, persistence, indirect lookup, job and export boundaries. Migrate legacy data explicitly and preserve IDs/revisions; test migrations, both adapters, backup/restore. Product may reference multiple repos. Product knowledge persists across initiatives. No cross-product context or cross-repo executable epic.

Source/requirement revisions and baseline membership remain immutable. Repository snapshot records exact source SHA, file/hash locators, separate issue/PR timestamp/hash, selection/omissions and status. Context manifest pins input revisions, snapshot, model/runtime and hash; treat documents/code as untrusted data. Approved candidate digest covers exact baseline/design, required artifacts, reviewed story set/order and epic acceptance contract. Changes mark derived state stale; approved history never rewritten.

## Application orchestration

Reuse CompileRequirementsUseCase, ReconcileRequirementsUseCase, RecordRequirementsDiscoveryUseCase, CreateRequirementsBaselineUseCase; extend with durable discovery stages and grouped decisions. Add feature/roadmap proposals with validated graph; select initiative. Reuse authority bundle, policy and engineering decisions, ProjectBaselineUseCase, prototype/SQL/OpenAPI projections and existing validators; conditional artifact plan. Reuse GenerateStoriesProjectionUseCase within whole-set decomposition, EvaluateStoryReadinessUseCase, ComputeRequirementCoverageUseCase, BuildStoryDependencyGraphUseCase and independent review/fix. Reuse GetEngineeringHandoffBundleUseCase, ExportBacklogUseCase, GitHub adapter and staleness checks for full-set export.

Persist job state, exact inputs, committed stage results, attempt ownership and failure status. Atomically claim single-host jobs, bound retries, fence obsolete writes, resume/cancel safely, wait for material decisions without holding an active worker. Do not duplicate state machines or rely on prompt text for side-effect ownership. Implementation agents choose concrete storage/API details subject to these contracts.

## Authority and security

AI output is proposed unless accepted by policy or authenticated human as applicable; material product decisions, exact scope/candidate approval and external mutation are human-only. Existing policy constraints and engineering decisions retain distinct authority semantics. No fabricated evidence or approvals. GitHub read path cannot mutate; write path is separately authorized, target-scoped and fail-closed. Secrets stay out of prompts, client bundles, logs and exported raw evidence. No execution of repository code; preserve sandbox restrictions. Export preview makes disclosure explicit.

## Delivery boundary

Versioned handoff package exposes actual normative content, not internal IDs alone. Render self-contained issues with immediate producer-consumer prerequisite issue numbers and substantive checklist AC; verify against current SDLC conventions. Use existing GitHub mappings and idempotency; preflight complete approved epic, recover partial export, reconcile remote drift, never silently overwrite. Batch manifest only when all mappings verified; one repo, ordered implementation issues, final integration issue, exact candidate/package digest. Operator invokes current release-batch CLI separately. SDLC owns file-level plan, code, CI, review, execution/recovery and exact SHA promotion.

## Validation strategy

Maintain Phase 1–4 tests, adapter contracts, scoped API/browser tests, versioned adversarial requirements fixtures and deterministic end-to-end founder fixture. Separate structural guarantees from probabilistic semantic review. Use real providers only in explicitly configured non-sensitive operator validation; no external mutation in CI. Each batch has a cumulative exit gate; real founder pilot is separate.

## External design evidence and handoff

Use scoped immutable design-system and initiative-package revisions over existing source/evidence and binary-capable IObjectStore; extend domain/contracts, persistence and scoped API as required. Store exact original bytes, MIME/size/hash, safe paths, screen/region/state metadata, provenance and approval; enforce bounds and safe inert HTML/CSS previews. Context assembly pins applicable revisions and explicitly discloses omissions. IGenerationGateway currently takes text; use an optional capability-aware visual inspection boundary with consent and bounded inputs or founder-confirmed structured observations for text-only providers, never fabricate image inspection. Reuse existing durable jobs and decision/reconciliation flow for optional design brief, wait/return/skip and visual intent contract. Include applicable design refs/hashes in candidate, review, story AC, final integration and package. Operator supplies immutable agent-accessible artifact locations; verify bytes/hashes and disclosure before export, no automatic repo file mutation. [Design contract](external-design-artifacts.md) defines details.

## Product architecture policy and greenfield planning

Extend existing scoped authority, immutable revisions, context manifests and compiler (not a parallel requirements kernel). Resolve exact effective architecture policy deterministically from approved product revision and approved compatible exception; keep observed repository convention distinct from accepted normative policy. A missing/inaccessible brownfield snapshot is unknown, not evidence of greenfield. Support explicit greenfield planning-only intent with prospective repo identity and no invented commit, narrow extensions to prior scope invariants and durable wait-for-bootstrap-evidence/revalidation. Produce approved foundation/domain model, ADRs, boundary and test obligations; distinguish operator seed prerequisites from independently executable foundation stories. Bind exact revisions and applicable real seed evidence to candidate/package/manifest; no executable export until registered pinned target and non-vacuous onboarding verified. UI exposes policy/history and planning vs execution readiness; no actual external bootstrap or source mutation. [Architecture policy specification](architecture-policies.md) defines acceptance boundaries.
