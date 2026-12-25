import { describe, it, expect } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

describe('CI regression gates and candidate readiness evidence', () => {
  it('executes all deterministic build, quality, integration, Phase 1-4 exit gates, and browser checks in CI without network/secrets', async () => {
    const ciContent = await fs.readFile(path.join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');

    const requiredCommands = [
      'pnpm lint',
      'pnpm format',
      'pnpm boundaries',
      'pnpm -r --if-present build',
      'pnpm typecheck',
      'pnpm -r --if-present test',
      'pnpm --filter @solutions-studio/orchestrator test:integration',
      'pnpm --filter @solutions-studio/orchestrator test:integration:phase4',
      'pnpm --filter @solutions-studio/orchestrator exit-gate:phase1',
      'pnpm --filter @solutions-studio/orchestrator exit-gate:phase2',
      'pnpm --filter @solutions-studio/orchestrator exit-gate:phase3',
      'pnpm --filter @solutions-studio/orchestrator exit-gate:phase4',
      'pnpm --filter @solutions-studio/web test:browser'
    ];

    for (const cmd of requiredCommands) {
      expect(ciContent).toContain(cmd);
    }

    expect(ciContent).not.toContain('RealCliSpike');
    expect(ciContent).not.toContain('smoke:generation');
  });

  it('includes all deterministic integration suites in orchestrator test:integration and excludes RealCliSpike', async () => {
    const raw = await fs.readFile(path.join(REPO_ROOT, 'apps/orchestrator/package.json'), 'utf8');
    const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
    const integrationScript = pkg.scripts?.['test:integration'] ?? '';
    const phase4Script = pkg.scripts?.['test:integration:phase4'] ?? '';

    const expectedSuites = [
      'test/integration/id-type-consistency.test.ts',
      'test/integration/entity-field-naming-consistency.test.ts',
      'test/integration/closed-requirements-discovery-loop.test.ts',
      'test/integration/sql-schema-projection.test.ts',
      'test/integration/openapi-projection.test.ts',
      'test/integration/phase-2-exit-gate.test.ts',
      'test/integration/phase-3-exit-gate.test.ts'
    ];

    for (const suite of expectedSuites) {
      expect(integrationScript).toContain(suite);
    }

    expect(integrationScript).not.toContain('RealCliSpike');
    expect(phase4Script).toContain('test/integration/phase-4-exit-gate.test.ts');
    expect(phase4Script).not.toContain('RealCliSpike');
  });

  it('preserves historical Phase 4 signed report and documents audit provenance without fabricating E1 approval', async () => {
    const [auditRaw, reportRaw, runbook] = await Promise.all([
      fs.readFile(path.join(REPO_ROOT, 'docs/phase-4-audit-closeout.json'), 'utf8'),
      fs.readFile(path.join(REPO_ROOT, 'docs/phase-4-candidate-validation-report.md'), 'utf8'),
      fs.readFile(path.join(REPO_ROOT, 'docs/deployment-and-operations.md'), 'utf8')
    ]);

    const audit = JSON.parse(auditRaw) as {
      phase: number;
      recordType: string;
      status: string;
      authorizedForIssue: number | null;
      pilotExecutionStatus: string;
      promotionDecision: {
        candidateSha: string;
        decision: string;
        report: string;
        reviewingAuthority: string;
        signedDate: string;
      };
      validation: {
        executionKind: string;
        provider: string;
        harnessApprovalActor: string;
      };
      supersededPlaceholderProvenance: {
        recordedCandidateSha: string;
        recordedStatus: string;
        recordedProvider: string;
        recordedRemediationIssue: string;
      };
    };

    expect(reportRaw).toContain('1d3cd8cffb42f97841f64a66443e6920ca4aeb18');
    expect(reportRaw).toContain('GO / PILOT-READY');

    expect(audit.phase).toBe(4);
    expect(audit.recordType).toBe('phase-closeout-audit');
    expect(audit.status).toBe('GO');
    expect(audit.authorizedForIssue).toBe(99);
    expect(audit.pilotExecutionStatus).toBe('OPEN_DEFERRED');
    expect(audit.promotionDecision.candidateSha).toBe('1d3cd8cffb42f97841f64a66443e6920ca4aeb18');
    expect(audit.promotionDecision.decision).toBe('GO');
    expect(audit.promotionDecision.report).toBe('docs/phase-4-candidate-validation-report.md');
    expect(audit.promotionDecision.reviewingAuthority).toContain('opsclawd');
    expect(audit.promotionDecision.signedDate).toBe('2026-09-21');
    expect(audit.validation.executionKind).toBe('real-provider');
    expect(audit.validation.provider).toBe('agy');
    expect(audit.validation.harnessApprovalActor).toContain('synthetic test persona');
    expect(audit.supersededPlaceholderProvenance.recordedCandidateSha).toBe(
      'fc70ee20cd6eadc67262e0a8fae93c2d7c787225'
    );
    expect(audit.supersededPlaceholderProvenance.recordedStatus).toBe('DESIGN_CHANGE');
    expect(audit.supersededPlaceholderProvenance.recordedProvider).toBe('fake');
    expect(audit.supersededPlaceholderProvenance.recordedRemediationIssue).toBe(
      'ISSUE-100-REMEDIATION-PHASE-4'
    );

    // Runbook documents the historical Phase 4 provenance and SHA lineage
    expect(runbook).toContain('1d3cd8cffb42f97841f64a66443e6920ca4aeb18');
    expect(runbook).toContain('phase-4-audit-closeout.json');
  });

  it('documents Phase 1-4 exit gates, candidate-specific verification, and unclaimed Founder MVP human sign-off in runbook', async () => {
    const runbook = await fs.readFile(
      path.join(REPO_ROOT, 'docs/deployment-and-operations.md'),
      'utf8'
    );

    expect(runbook).toContain('exit-gate:phase1');
    expect(runbook).toContain('exit-gate:phase2');
    expect(runbook).toContain('exit-gate:phase3');
    expect(runbook).toContain('exit-gate:phase4');
    expect(runbook).toContain('smoke:generation');
    expect(runbook).toContain('./scripts/pilot-smoke.sh');
    expect(runbook).toContain('Human-Only Operator Sign-Off (Selected Founder MVP Candidate)');
    expect(runbook).toContain(
      '- [ ] **Operator Disposition (Human-Only):** `[ ] APPROVED` / `[ ] REJECTED`'
    );
  });
});
