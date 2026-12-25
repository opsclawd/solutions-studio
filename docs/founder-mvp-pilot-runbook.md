# Founder MVP Human-Operated Pilot Runbook

> **Scope & Authority Notice:** Passing deterministic fixture gates (the cumulative integration and browser tests in CI, and the separately executed `exit-gate:founder-mvp` CLI) proves deterministic technical invariants using **SYNTHETIC FIXTURES** (`evidenceClass: FIXTURE_ONLY`). It does **NOT** execute a real human pilot, validate real LLM provider quality, mutate real GitHub repositories, or claim founder sign-off.

---

## 1. Candidate SHA Pinning & Pre-Flight

1. Lock and verify the exact candidate commit SHA on a clean working tree:
   ```bash
   git status --short
   export CANDIDATE_SHA="$(git rev-parse HEAD)"
   echo "Pinned Candidate SHA: ${CANDIDATE_SHA}"
   ```
2. Run the deterministic technical exit gate bound to `${CANDIDATE_SHA}` (fixture-only):
   ```bash
   pnpm --filter @solutions-studio/orchestrator exit-gate:founder-mvp \
     --candidate-sha "${CANDIDATE_SHA}" \
     --output /tmp/founder-mvp-validation.json \
     --output-markdown /tmp/founder-mvp-validation.md
   ```

---

## 2. Real Generation Provider Setup (`agy` / `opencode`)

1. Configure live fail-closed generation mode in `infra/pilot/.env` for the Docker deployment; export equivalent values in the local shell for CLI smoke testing (never enable `ALLOW_FIXTURE_GENERATION_PROVIDER` during real pilot runs):
   ```bash
   export GENERATION_PROVIDER="agy" # or "opencode"
   export GENERATION_MODEL="<operator-selected-model>"
   export ALLOW_FIXTURE_GENERATION_PROVIDER="false"
   ```
2. Execute the real-provider generation smoke test on `${CANDIDATE_SHA}`:
   ```bash
   pnpm --filter @solutions-studio/orchestrator smoke:generation
   ```
3. Follow the [live deployment guide](deployment-and-operations.md#1-live-single-operator-setup-local-or-private-host), run `./scripts/pilot-smoke.sh --env-file infra/pilot/.env --verify-restart`, then launch the live stack and sign in through OIDC. Record actual deployment, restart persistence, authenticated UI/API and read-only GitHub checks against the pinned Studio SHA.
4. Verify runtime readiness via `GET /api/health/ready`: require `deploymentMode: live`, `dependencies.generation.provider` equal to the selected real provider, `dependencies.generation.available: true`, and configured generation authentication (`dependencies.generation.auth.configured: true`). A readiness check does not establish semantic generation quality.

---

## 3. Operator-Authorized Real GitHub Read / Export Setup

GitHub is the sole external delivery integration boundary. Configure the corresponding values and container secret paths in `infra/pilot/.env` before launching or recreating the live stack. All real mutations remain **disabled by default**:

```bash
export ALLOW_REAL_BACKLOG_MUTATION="false" # default fail-closed
export GITHUB_ALLOWED_REPOS="<owner/repo>" # exact approved repository
export GITHUB_READ_TOKEN_FILE="/path/to/secure/github-read-token"
export GITHUB_EXPORT_TOKEN_FILE="/path/to/secure/github-export-token"
```

1. **Read-Only Repository Smoke:** Register the pilot target repository (`owner/repo`) in the Product workspace, verify default branch & commit SHA, and capture a repository snapshot.
2. **Dry-Run Preview Before Any Live Export:** Always execute `POST .../export/preview` and inspect the disclosure summary, target container, and external conflict report before opting into live export.
3. **Explicit Live Opt-In (Only When Operator-Authorized):** Set `ALLOW_REAL_BACKLOG_MUTATION="true"` only for the authorized pilot repository and human-approved candidate digest.

---

## 4. Visual-Capable Provider & Downstream Asset Access Smoke

1. **Visual-Capable vs. Text-Only Parity:**
   - When using a visual-capable provider, record explicit human `VisualTransmissionConsent` disclosing exact asset paths before calling design reconciliation.
   - When using a text-only provider, record founder-confirmed `ConfirmedDesignObservation` entries for each screen and asset.
2. **Downstream Execution-Agent Asset Access:**
   - Pin immutable `git-commit-path` or allowlisted `immutable-artifact-uri` locators (with exact SHA-256 hashes, zero embedded credentials).
   - Verify from a clean downstream execution environment that the pinned commit/URI is reachable and its SHA-256 matches the handoff package manifest.

---

## 5. Real Greenfield Operator Onboarding & Seed Verification (If Applicable)

Follow [greenfield-manual-onboarding.md](./greenfield-manual-onboarding.md) for full bootstrap steps. Before submitting `GreenfieldSeedEvidence` for a real pilot repository:

1. **Non-Vacuous Test Suite:** Confirm `executedTestCount > 0` on real domain/unit tests (zero vacuous passes).
2. **Deliberate Boundary Violation & Recovery:**
   - Introduce a deliberate architectural boundary violation (e.g., domain importing infrastructure) and verify `pnpm boundaries` fails as expected.
   - Revert the deliberate violation and verify the target's approved boundary, build, lint, typecheck and test commands all pass on a clean working tree.
3. **Pinned Commit, Effective SDLC Config & Required Checks:**
   - Record the exact seeded commit SHA.
   - Verify `.ai-orchestrator.json` in the target repository matches the approved architecture policy.
   - Verify GitHub branch protection and CI required status checks (e.g., `ci / verify`) are active on the default branch, and required SDLC labels exist.

---

## 6. Exact SDLC Batch Execution Command

Once the approved candidate is exported and the ordered `SdlcBatchManifest` is generated and downloaded:

```bash
pnpm --filter @ai-sdlc/api dev releases start \
  --repo-id "<owner/repo>" \
  --issues "<ordered-issue-csv>" \
  --source-branch "<default-branch>"
```

Do **not** run direct SDLC control outside the generated ordered manifest and operator-verified target repository.

---

## 7. Pilot Measurement Rubric

Use a separate completed copy of the [report template](founder-mvp-report-template.md); leave the template blank. Record sensitive evidence in an approved private location, not the public source repository. Record actual manual comparison data before the pilot if available, otherwise mark it unavailable:

| Metric | Measurement Definition | Target / Observation |
| --- | --- | --- |
| End-to-End Cycle Time | Wall-clock time from product creation to ordered SDLC batch manifest | `<observed-minutes>` |
| Blocker Discovery Rate | Count & severity of real gaps/conflicts surfaced before export | `<count-and-notes>` |
| Rework / Staleness Rate | Number of stale-input or revision-drift blocks caught cleanly | `<count-and-notes>` |
| Story / Visual / Arch AC Clarity | Founder rating (1–5) of compiled stories, visual AC, and boundary AC | `<founder-score>` |
| Export & Manifest Accuracy | 100% match between approved stories, GitHub issues, and manifest order | `<pass/fail-notes>` |
| Unauthorized Mutation Count | Number of unapproved or out-of-scope external mutations | `0` (hard invariant) |

Also record founder preparation and intervention hours, manual story rewrites, requirement-driven rework, actual SDLC batch result and candidate SHA, elapsed time through independently accepted implementation, original epic acceptance results and (for UI work) implemented screenshots at agreed viewports/states, accessibility and design deviations. Record known unresolved material decisions (target zero), mapped in-scope coverage (target 100%, not semantic proof), and valid dependencies. A failed or incomplete pilot is not a validated MVP. The founder records `GO` or `DESIGN_CHANGE` as specified by #153; if evidence is incomplete, retain `AWAITING_HUMAN_PILOT` or explicitly record incomplete status and leave the issue open.

---

## 8. Fixture vs. Real-Pilot Limitations

| Capability | Automated CI Gate (`FIXTURE_ONLY`) | Human-Operated Pilot (#153) |
| --- | --- | --- |
| Authentication & Approvals | `TestAuthenticator` fixture personas (`[SYNTHETIC FIXTURE]`) | Real OIDC/human founder identity |
| LLM & Visual Inspection | `DeterministicFallbackGateway` & `FixtureVisualInspectionGateway` | Live `agy`/`opencode` provider |
| GitHub Reads & Exports | `FakeRepositoryReader` & `FakeBacklogExportGateway` | Operator-authorized real GitHub repo |
| Greenfield Seed & CI | Simulated fixture seed evidence | Real repo, real boundary failure/revert, real CI protection |
| Sign-Off & Promotion | `humanPilotCompleted: false`, `founderSignOffClaimed: false` | Explicit human founder GO / DESIGN_CHANGE; incomplete remains open |
