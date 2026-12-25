# Founder quick-start

This guide describes the promoted E1–E6 founder workflow. It is based on current routes and implementation contracts; it does not record an actual human pilot. Follow [deployment and operations](deployment-and-operations.md) and the [pilot runbook](founder-mvp-pilot-runbook.md) for candidate-specific evidence. Use synthetic content in demo mode and approved private evidence in live mode.

## 1. Start and authenticate

Choose explicit fixture evaluation (`./scripts/pilot-up.sh --demo`) or [live single-operator setup](deployment-and-operations.md#1-live-single-operator-setup-local-or-private-host). Open the configured web URL (default http://localhost:3000). Live use requires an OIDC operator with appropriate capabilities, configured real generation provider, persistent storage and the approved repository allowlist. Confirm readiness and smoke verification before importing real evidence. Never use demo credentials for real work.

## 2. Create the product and set its architectural policy

From Products (`/`), create or select a product. Approve the applicable architecture policy for that product: substantial greenfield, lightweight, or preserve-existing brownfield as appropriate. Policies and exceptions are versioned; do not force a greenfield pattern onto an existing codebase. See [architecture policies](architecture-policies.md).

## 3. Add product knowledge and repository context

In Knowledge (`/knowledge`), import the actual product vision, business plan, relevant policies, Markdown/text documents and feature wishes. Register the approved GitHub reference/target repository through the read-only path and capture the exact snapshot. Confirm source categories, revision history, capability evidence and context omissions. If a repository cannot be read, treat implementation as unknown rather than assuming greenfield. Never add credentials or unapproved confidential content to evidence.

## 4. Select a roadmap initiative or start a direct epic

In Roadmap (`/roadmap`), generate the inventory, check existing capability overlap, review priorities/dependencies and approve the exact roadmap; select a single-repository initiative. Alternatively create a direct epic from specific founder intent without requiring a roadmap. Confirm the target repository and intended behavior change.

## 5. Discover requirements and freeze scope

In Discovery (`/discovery`), compile candidate requirements and inspect findings, source evidence and grouped decision proposals. Explicitly accept, modify, reject or defer material decisions; unresolved blocking findings prevent readiness. Reconcile affected requirements and approve the exact baseline. A change creates a successor rather than rewriting approved history. Review may expose existing requirements/projection detail via `/review`.

## 6. Compile architecture and shared solution design

In Epic (`/epic`), start or resume compilation using the verified scope and target mode. Compile and approve the architecture foundation before shared solution design. Review behavioral specification, shared boundaries, contracts, engineering decisions and conditional artifact applicability. Route new material product discoveries back through founder decisions and reconciliation. For prospective greenfield, planning-only bootstrap may be downloaded; real operator seeding, pinned repository and verified non-vacuous checks are required before executable export. See [manual onboarding](greenfield-manual-onboarding.md).

## 7. Reconcile external design if applicable

Choose no-design, design-first or design-brief/return as appropriate. A portable design brief can be used in an external tool; import approved design revisions, images and assets through Knowledge and attach the correct revision in Epic. Distinguish actual observed UI from inferred behavior. If visual inspection is available, authorize disclosed asset transmission; otherwise provide explicit founder-confirmed observations. Resolve design contradictions and approve the exact visual intent contract. No-design is a valid path when visual evidence is not required. See [design contract](external-design-artifacts.md).

## 8. Compile and approve the epic

Review the coordinated story set, independent review findings, bounded remediation, applicable artifacts, story acceptance criteria, prerequisite order, epic acceptance contract and final integration story. Confirm the candidate digest and applicable architecture/design revisions. Known blockers or stale evidence must prevent approval/export; resolve them rather than bypassing safeguards. Approve the exact candidate only after reviewing the normative behavior and scope.

## 9. Preview and authorize GitHub export

In the epic delivery/handoff flow (contextual detail is available via `/handoff`), preview the self-contained handoff, target repository, rendered issues, external conflicts and disclosure. Ensure any required design or architecture assets have immutable, verified, downstream-agent-accessible locations. Leave real mutations disabled until authorized; confirm the exact candidate and target. Verify exported issue mappings; recover partial failures through the existing resume/retry path rather than creating duplicate issues manually.

## 10. Generate and run the SDLC batch

Generate the ordered manifest only after verified export. Confirm issue ordering, target, source branch and package digest. Copy the exact generated command into the AI SDLC Orchestrator checkout. Studio does not start, monitor or promote SDLC batches itself. Preserve actual batch outcome, interruptions and candidate SHA.

## 11. Independently accept delivery

Verify the delivered feature against approved behavioral and integration acceptance criteria; for UI work compare actual screenshots at agreed viewports/states and check accessibility and deviations. Record founder preparation and intervention hours, manual story rewrites, requirement-driven rework and comparable manual baseline if available. Refresh repository knowledge without rewriting prior approved authority. Use a separate private copy of the [pilot report template](founder-mvp-report-template.md); only real evidence and the human founder's disposition can close [#153](https://github.com/opsclawd/solutions-studio/issues/153).

## Blockers and recovery

- Missing architecture foundation: complete and approve the applicable foundation before compiling shared design.
- Stale evidence or changed scope: refresh and reconcile, then approve the new exact candidate; never reuse old approval.
- Interrupted job: reload the scoped workspace, inspect job status and use the available retry, resume or cancel controls.
- Repository or provider not ready: check the allowlist, credentials, configuration and readiness before continuing; do not switch silently to fixtures.
- Missing design asset or greenfield seed evidence: correct the immutable reference or complete legitimate onboarding before export.
- Partial export or external edits: inspect verified mappings and conflict/staleness reports; resume only through the authorized recovery flow.

The [pilot runbook](founder-mvp-pilot-runbook.md) defines operational verification and the [PRD](PRD.md) defines normative product behavior. This guide is not a new acceptance contract.
