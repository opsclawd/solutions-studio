# Founder MVP Pilot & Candidate Validation Report Template

> **Disposition:** `AWAITING_HUMAN_PILOT`
>
> This template MUST remain blank (`AWAITING_HUMAN_PILOT`) in source control. Automated fixture runs do NOT close the human pilot or claim founder sign-off.

---

## 1. Candidate & Operator Metadata

- **Pinned Candidate SHA:** `<pinned-candidate-sha>`
- **Execution Date (UTC):** `<YYYY-MM-DDTHH:MM:SSZ>`
- **Human Operator:** `<operator-name>`
- **Human Founder:** `<founder-name>`
- **Pilot Target Repository:** `<owner/repo>` (Default Branch: `<branch>`)

---

## 2. Automated Technical Exit Gate (Fixture-Only Baseline)

- **Evidence Class:** `FIXTURE_ONLY` (SYNTHETIC FIXTURE)
- **Human Pilot Completed by Automated Gate:** `false`
- **Founder Sign-Off Claimed by Automated Gate:** `false`

| Check | Command | Outcome |
| --- | --- | --- |
| Cumulative Technical Exit Gate Integration | `pnpm --filter @solutions-studio/orchestrator test:integration:founder-mvp` | `[ ] PASS  [ ] FAIL` |
| Cumulative Technical Exit Gate CLI | `pnpm --filter @solutions-studio/orchestrator exit-gate:founder-mvp --candidate-sha <pinned-candidate-sha>` | `[ ] PASS  [ ] FAIL` |
| Phase 1–4 Regression Gates | `pnpm --filter @solutions-studio/orchestrator exit-gate` | `[ ] PASS  [ ] FAIL` |
| Browser E2E Suite | `pnpm test:browser` | `[ ] PASS  [ ] FAIL` |

---

## 3. Human-Operated Real-Provider & GitHub Smoke Evidence

- **Generation Provider & Model:** `<agy|opencode>` / `<model-name>`
- **`pnpm smoke:generation` Result:** `[ ] PASS  [ ] FAIL`
- **`GET /api/health/ready` Live Mode Verified:** `[ ] YES  [ ] NO`
- **Read-Only Real GitHub Snapshot Commit SHA:** `<observed-commit-sha>`
- **Visual Observation Mode:** `[ ] Real Visual-Capable Provider (with Consent)  [ ] Founder-Confirmed Observations (Text-Only)`
- **Downstream Execution-Agent Immutable Asset Access Verified:** `[ ] YES  [ ] NO  [ ] N/A (no-design)`

---

## 4. Human-Operated Greenfield / Target Onboarding Verification (If Applicable)

- **Seeded Commit SHA:** `<seeded-commit-sha>`
- **Non-Vacuous Test Suite (`executedTestCount > 0`):** `[ ] YES (`<count>` tests)  [ ] NO  [ ] N/A`
- **Deliberate Boundary Violation Failed & Restored Seed Passed:** `[ ] YES  [ ] NO  [ ] N/A`
- **Target `.ai-orchestrator.json` & CI Required Checks Verified:** `[ ] YES  [ ] NO  [ ] N/A`

---

## 5. Pilot Measurement Rubric Observations

- **End-to-End Cycle Time:** `<observed-duration>`
- **Blocker Discovery & Staleness Observations:** `<notes>`
- **Story / Visual / Architecture AC Clarity (1–5):** `<score>`
- **Export & Ordered SDLC Batch Manifest Accuracy:** `[ ] PASS  [ ] FAIL`
- **Exact Batch Command Executed:** `<command-or-not-run>`
- **Unauthorized External Mutations:** `<0>`

---

## 6. Final Human Founder Disposition

- **Disposition:** `[ ] GO`  `[ ] NO-GO`
- **Rationale & Limitations:** `<founder-rationale>`
- **Founder Signature / Timestamp:** `<founder-signature-and-timestamp>`
