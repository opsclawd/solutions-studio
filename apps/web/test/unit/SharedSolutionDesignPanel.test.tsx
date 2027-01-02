import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EpicSharedSolutionDesignRevisionDto } from '@solutions-studio/contracts';
import { createInstant } from '@solutions-studio/domain';
import { SharedSolutionDesignPanel } from '../../src/features/epic/components/SharedSolutionDesignPanel';
import {
  resolveSharedSolutionDesignAssumption,
  resolveSharedSolutionDesignConflict
} from '../../src/features/epic/api/epicCompilationApi';
import { setAuthToken } from '../../src/features/auth/tokenStore';
import { getOrchestratorBaseUrl } from '../../src/features/review/api/config';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);

function makeDesignRevision(): EpicSharedSolutionDesignRevisionDto {
  return {
    id: 'ssd-rev-1',
    designId: 'ssd-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    revisionNumber: 1,
    status: 'PENDING_DECISIONS',
    authorityClassification: 'proposed-shared-design',
    pinnedInputs: {
      approvedBaselineId: 'base-1',
      approvedBaselineDigest: DIGEST_A,
      pinnedSourceRevisions: [],
      policyId: 'pol-1',
      policyRevisionId: 'pol-rev-1',
      policyRevisionNumber: 1,
      policyProfileKind: 'lightweight-layered',
      policyDigest: DIGEST_A,
      effectivePolicyDigest: DIGEST_A,
      appliedExceptionRefs: [],
      architectureFoundationRevisionId: 'af-rev-1',
      architectureFoundationContentDigest: DIGEST_A,
      architectureFoundationPlanningMode: 'greenfield-foundation',
      architectureFoundationModelingProfile: 'lightweight-crud-layered',
      targetContext: {
        kind: 'declared-unseeded-empty',
        prospectiveRepositorySlug: 'acme/app'
      },
      pinnedEngineeringDecisions: [],
      pinnedPolicyConstraints: [],
      pinnedDesignArtifacts: {}
    },
    inputDigest: DIGEST_A,
    rationaleSummary: 'Summary',
    sharedBoundaries: [],
    integrationContracts: [],
    migrationConstraints: [],
    securityConstraints: [],
    uiDesignConstraints: {
      applicable: false,
      implementationOwner: 'target-repository',
      notApplicableRationale: 'API only',
      observedTokensAndThemes: [],
      observedComponentLibraries: [],
      observedRoutes: [],
      observedAccessibilityAndTestSignals: [],
      surfacedDesignContradictions: [],
      externalReferenceArtifacts: [],
      divergences: []
    },
    designDecisions: [
      {
        decisionKey: 'dec-founder',
        title: 'Choose auth provider',
        decisionClass: 'business-material',
        requiresFounderDecision: true,
        proposedChoice: 'OIDC',
        rationale: 'Standard',
        alternativesConsidered: [],
        costOrReversibilityNote: 'High cost to change later',
        provenanceKind: 'founder-business-decision',
        status: 'routed-to-founder'
      }
    ],
    assumptions: [
      {
        assumptionKey: 'asm-1',
        statement: 'External SSO supports PKCE',
        groundedInEvidence: false,
        materiality: 'material',
        status: 'unverified',
        rationale: 'Pending verification'
      }
    ],
    architectureConflicts: [
      {
        conflictKey: 'cnf-1',
        conflictType: 'policy-violation',
        description: 'Stateless JWT vs server session store',
        materiality: 'material',
        resolutionStatus: 'open'
      }
    ],
    untrustedEvidenceCitations: [],
    deferredToSdlc: [],
    downstreamConstraintBundle:
      {} as EpicSharedSolutionDesignRevisionDto['downstreamConstraintBundle'],
    contractsDigest: DIGEST_A,
    uiConstraintsDigest: DIGEST_A,
    downstreamConstraintBundleDigest: DIGEST_A,
    contentDigest: DIGEST_A,
    createdAt: NOW,
    createdBy: 'agent-1'
  };
}

describe('SharedSolutionDesignPanel inline blocker resolution', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setAuthToken(null);
  });

  it('renders Verify/Accept/Dismiss controls for unverified assumptions and open conflicts', () => {
    const html = renderToStaticMarkup(
      <SharedSolutionDesignPanel
        productId="prod-1"
        initiativeId="init-1"
        candidateId="cand-1"
        latestDesign={makeDesignRevision()}
        readiness={{
          isReadyForApproval: false,
          blockers: ['1 unverified material assumption(s)'],
          blockingDecisionCount: 1,
          openConflictCount: 1,
          incompatibleContractCount: 0,
          unverifiedAssumptionCount: 1,
          openUiDivergenceCount: 0
        }}
        onUpdated={() => {}}
        onOpenDecisionQueue={() => {}}
      />
    );

    expect(html).toContain('ssd-assumption-asm-1');
    expect(html).toContain('ssd-assumption-verify-asm-1');
    expect(html).toContain('ssd-assumption-accept-asm-1');
    expect(html).toContain('ssd-assumption-dismiss-asm-1');
    expect(html).toContain('ssd-conflict-cnf-1');
    expect(html).toContain('ssd-conflict-verify-cnf-1');
    expect(html).toContain('ssd-conflict-accept-cnf-1');
    expect(html).toContain('ssd-conflict-dismiss-cnf-1');
    expect(html).toContain('Open Founder Decision Queue');
  });

  it('calls assumption and conflict resolution API endpoints with action and rationale', async () => {
    setAuthToken('test-token');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        designRevision: makeDesignRevision(),
        readiness: {
          isReadyForApproval: true,
          blockers: [],
          blockingDecisionCount: 0,
          openConflictCount: 0,
          incompatibleContractCount: 0,
          unverifiedAssumptionCount: 0,
          openUiDivergenceCount: 0
        },
        staleness: { isStale: false, reasons: [] },
        engineeringDecisionId: 'ssd-asm-123'
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    await resolveSharedSolutionDesignAssumption(
      'prod-1',
      'init-1',
      'cand-1',
      'ssd-rev-1',
      'asm-1',
      {
        action: 'verify',
        rationale: 'Verified in OIDC metadata'
      }
    );
    await resolveSharedSolutionDesignConflict('prod-1', 'init-1', 'cand-1', 'ssd-rev-1', 'cnf-1', {
      action: 'accept',
      rationale: 'Use session store'
    });

    const base = getOrchestratorBaseUrl();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `${base}/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/cand-1/shared-solution-design/revisions/ssd-rev-1/assumptions/asm-1/resolve`
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      `${base}/api/products/prod-1/initiatives/init-1/epic-compilation/candidates/cand-1/shared-solution-design/revisions/ssd-rev-1/conflicts/cnf-1/resolve`
    );
  });
});
