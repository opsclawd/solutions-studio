# Greenfield Manual Onboarding & Evidence Limitations

This document describes the manual operator verification procedure for greenfield repositories planned in Solutions Studio (#182) and the strict evidence boundaries enforced before execution admission.

## Responsibility Boundary

Solutions Studio does **not** create repositories, write target source files, install dependencies, configure CI workflows or branch protection, create SDLC labels, or execute validation commands on target repositories.

1. While a greenfield initiative is **unseeded** (`prospective-unseeded` or `registered-unseeded`), Solutions Studio compiles a versioned `EpicArchitectureFoundationRevision` and renders a portable, watermarked `PLANNING-ONLY — NOT EXECUTION-READY` Markdown bundle (`architecture/architecture-policy.md`, `architecture/domain-model.md`, `architecture/ADR-*.md`, `architecture/bootstrap-checklist.md`).
2. The candidate readiness status remains **`planning-only`** (never `execution-ready`), and external issue export / batch admission remains blocked.

## Manual Operator Verification Procedure (Outside Studio)

Aligned with `docs/onboarding-a-repository.md` (external `opsclawd/automation` guide):

1. **Workspace & Lockfile**: Initialize the repository with a language-appropriate package manager and committed lockfile (e.g., `pnpm-lock.yaml`, `uv.lock`, `go.sum`).
2. **Base Language Configuration**: Configure strict linter and static typechecker settings.
3. **Real Package Export & Non-Vacuous Test**: Add a real module export and at least one deterministic test (`executedTestCount > 0`; empty/vacuous suites are rejected).
4. **Deterministic Boundary Checker**: Configure a language-appropriate boundary checker (e.g., `dependency-cruiser` for TypeScript, `import-linter` for Python, `depguard` for Go) enforcing layer and module dependency directions.
5. **Target `.ai-orchestrator.json`**: Populate `.ai-orchestrator.json` using the `ai-sdlc` validation schema (`{ "validation": { "commands": [...], "tiers": [[...], [...]], "timeout": 600 } }`) with effective `build`, `lint`, `typecheck`, `boundaryCheck`, and `test` commands.
6. **Deliberate Boundary-Violation Smoke Test**: Temporarily introduce a prohibited cross-layer import, confirm the boundary checker fails as expected, then revert the violation and confirm all gates pass on the clean seed.
7. **CI & Branch Protection**: Configure CI to run the exact gates and configure branch protection requiring the CI status check name.
8. **SDLC Labels, Clean Tree & Registration**: Create required colon-delimited `ai-sdlc` GitHub labels (`ai:in-progress`, `ai:pr-ready`, `ai:blocked`, `ai:failed`, `ai:needs-human-review`, `ai:run-issue`, `sdlc:story`), verify a clean git working tree, register the repository in Solutions Studio, and refresh/verify its `RepositoryContextSnapshot`.
9. **Record Seed Evidence & Reconcile**: Submit authenticated human operator seed evidence (`POST .../seed-evidence`) and run `refresh-resume` with `transitionGreenfieldToRegistered: true`.

## Evidence Limitations

- **Approved Plans**: An approved `EpicArchitectureFoundationRevision` is **never** proof of repository onboarding, gate configuration, or CI/branch protection setup.
- **Read-Only Snapshots**: `RepositoryContextSnapshot` can only verify committed files (lockfile, test files, boundary configuration) at a pinned `commitSha` and `manifestDigest`.
- **Gate Runs & External Setup**: Gate execution results, the deliberate boundary-violation smoke test, CI required checks, branch protection, SDLC labels, and clean working tree status rely on authenticated human operator attestation (`actorType === 'human'`).
- **Commit Drift**: If the target repository advances to a new commit without corresponding `GreenfieldSeedEvidence`, live readiness immediately blocks with `GREENFIELD_SEED_EVIDENCE_UNVERIFIED` / `STALE_REPOSITORY_SNAPSHOT`.
- **Test & CI Fixtures**: Automated test fixtures in Solutions Studio verify domain invariants, persistence, and API contracts only; they do not represent real external repository onboarding.
