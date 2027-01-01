import { expect, test } from '@playwright/test';

const NOW = '2026-12-23T12:00:00.000Z';
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);

function makeCandidateDetail(opts: {
  lifecycleStatus?: string;
  approvalStatus?: string;
  blockers?: { code: string; message: string }[];
  assumptionStatus?: 'unverified' | 'verified';
  conflictStatus?: 'open' | 'resolved-by-decision';
}) {
  const assumptionStatus = opts.assumptionStatus ?? 'unverified';
  const conflictStatus = opts.conflictStatus ?? 'open';
  const ssdReady = assumptionStatus !== 'unverified' && conflictStatus !== 'open';

  return {
    candidate: {
      id: 'cand-guided-1',
      productId: 'PROD-GUIDED',
      initiativeId: 'INIT-GUIDED',
      candidateVersion: 1,
      jobId: 'job-guided-1',
      originKind: 'roadmap-epic',
      lifecycleStatus: opts.lifecycleStatus ?? 'waiting-for-decision',
      inputManifest: {
        productId: 'PROD-GUIDED',
        initiativeId: 'INIT-GUIDED',
        sessionId: 'sess-guided-1',
        originKind: 'roadmap-epic',
        approvedBaselineId: 'base-1',
        approvedBaselineDigest: DIGEST_A,
        pinnedSourceRevisions: [],
        pinnedDecisionRevisions: [],
        target: {
          mode: 'registered-execution',
          targetStatus: 'pinned-verified',
          repositoryId: 'repo-1',
          repositorySlug: 'acme/app',
          repositorySnapshotId: 'snap-1',
          commitSha: '1234567890abcdef1234567890abcdef12345678',
          snapshotManifestDigest: DIGEST_A
        },
        designBranch: { mode: 'no-design', required: false },
        inputDigest: DIGEST_A,
        stageInputDigests: {
          'behavioral-spec': DIGEST_A,
          'architecture-foundation': DIGEST_A,
          'shared-solution-design': DIGEST_A,
          'conditional-artifacts': DIGEST_A,
          'story-decomposition': DIGEST_A,
          'independent-review': DIGEST_A,
          'assemble-handoff-candidate': DIGEST_A
        }
      },
      stages: [
        {
          stageKey: 'behavioral-spec',
          stageOrder: 0,
          status:
            opts.lifecycleStatus === 'waiting-for-decision' ? 'waiting-for-decision' : 'completed',
          summary: 'Behavioral spec stage',
          updatedAt: NOW
        },
        {
          stageKey: 'shared-solution-design',
          stageOrder: 2,
          status: ssdReady ? 'completed' : 'waiting-for-decision',
          summary: 'Shared solution design stage',
          updatedAt: NOW
        }
      ],
      readiness: {
        status: opts.approvalStatus === 'approved' ? 'execution-ready' : 'blocked',
        isExecutionReady: opts.approvalStatus === 'approved',
        isPlanningOnly: false,
        isPlanningDownloadable: true,
        canApproveForExecution: opts.approvalStatus === 'approved',
        blockers: opts.blockers ?? [
          {
            code: 'WAITING_FOR_DECISION',
            message: '1 open founder proposal blocks compilation'
          }
        ],
        evaluatedAt: NOW
      },
      approvalStatus: opts.approvalStatus ?? 'unapproved',
      candidateDigest: DIGEST_A,
      createdAt: NOW,
      updatedAt: NOW,
      version: 1,
      createdBy: 'founder-1'
    },
    job: {
      id: 'job-guided-1',
      productId: 'PROD-GUIDED',
      kind: 'epic-compilation',
      status:
        opts.lifecycleStatus === 'waiting-for-decision' ? 'waiting-for-decision' : 'completed',
      createdAt: NOW,
      updatedAt: NOW,
      createdBy: 'founder-1'
    },
    stageOutputs: [],
    latestSharedSolutionDesign: {
      id: 'ssd-rev-1',
      designId: 'ssd-1',
      productId: 'PROD-GUIDED',
      initiativeId: 'INIT-GUIDED',
      candidateId: 'cand-guided-1',
      revisionNumber: 1,
      status: ssdReady ? 'READY_FOR_APPROVAL' : 'PENDING_DECISIONS',
      authorityClassification: 'proposed-shared-design',
      pinnedInputs: {
        approvedBaselineId: 'base-1',
        approvedBaselineDigest: DIGEST_A,
        policyId: 'pol-1',
        policyRevisionId: 'pol-rev-1',
        policyRevisionNumber: 1,
        policyProfileKind: 'lightweight-layered',
        effectivePolicyDigest: DIGEST_A,
        appliedExceptionRefs: [],
        architectureFoundationRevisionId: 'af-rev-1',
        architectureFoundationContentDigest: DIGEST_A,
        architectureFoundationModelingProfile: 'lightweight-crud-layered',
        targetContext: {
          kind: 'greenfield-unseeded',
          prospectiveRepositorySlug: 'acme/app'
        },
        pinnedEngineeringDecisions: [],
        pinnedPolicyConstraints: [],
        pinnedDesignArtifacts: {}
      },
      rationaleSummary: 'Shared design summary',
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
      designDecisions: [],
      assumptions: [
        {
          assumptionKey: 'asm-pkce',
          statement: 'External OIDC provider supports PKCE.',
          groundedInEvidence: assumptionStatus === 'verified',
          materiality: 'material',
          status: assumptionStatus,
          rationale: 'Verify PKCE support'
        }
      ],
      architectureConflicts: [
        {
          conflictKey: 'cnf-session',
          conflictType: 'policy-conflict',
          description: 'Stateless JWT vs server-side session store',
          materiality: 'material',
          resolutionStatus: conflictStatus
        }
      ],
      untrustedEvidenceCitations: [],
      deferredToSdlc: [],
      contentDigest: DIGEST_B,
      createdAt: NOW,
      createdBy: 'agent-1'
    },
    sharedSolutionDesignReadiness: {
      isReadyForApproval: ssdReady,
      blockers: ssdReady ? [] : ['1 unverified material assumption(s)', '1 open conflict(s)'],
      blockingDecisionCount: 0,
      openConflictCount: conflictStatus === 'open' ? 1 : 0,
      incompatibleContractCount: 0,
      unverifiedAssumptionCount: assumptionStatus === 'unverified' ? 1 : 0,
      openUiDivergenceCount: 0
    },
    sharedSolutionDesignStaleness: { isStale: false, reasons: [] }
  };
}

test.describe('Guided /epic Pipeline Stepper, Inline Decisions, Assumption Resolution & Auto-Refresh (#241)', () => {
  test('supports stepper navigation, inline decision queue resolution, assumption/conflict resolution, and downstream auto-refresh', async ({
    page
  }) => {
    let proposalStatus: 'OPEN' | 'ANSWERED' = 'OPEN';
    let assumptionStatus: 'unverified' | 'verified' = 'unverified';
    let conflictStatus: 'open' | 'resolved-by-decision' = 'open';
    let lifecycleStatus = 'waiting-for-decision';
    let approvalStatus = 'unapproved';
    let handoffPreviewCount = 0;

    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.includes('/auth/session')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            authenticated: true,
            actor: {
              id: 'founder-1',
              name: 'Founder',
              actorType: 'human',
              capabilities: [
                'product:manage',
                'requirements:reconcile',
                'candidate:approve',
                'decision:record'
              ]
            }
          })
        });
      }

      if (url.includes('/api/products?') || url.endsWith('/api/products')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            products: [
              {
                id: 'PROD-GUIDED',
                name: 'Guided Product',
                slug: 'guided-product',
                lifecycleState: 'ACTIVE',
                createdAt: NOW,
                updatedAt: NOW
              }
            ]
          })
        });
      }

      if (url.endsWith('/api/products/PROD-GUIDED')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            product: {
              id: 'PROD-GUIDED',
              name: 'Guided Product',
              slug: 'guided-product',
              lifecycleState: 'ACTIVE',
              createdAt: NOW,
              updatedAt: NOW
            },
            initiatives: [
              {
                id: 'INIT-GUIDED',
                productId: 'PROD-GUIDED',
                name: 'Guided Initiative',
                slug: 'guided-initiative',
                lifecycleState: 'ACTIVE',
                createdAt: NOW,
                updatedAt: NOW
              }
            ]
          })
        });
      }

      if (url.includes('/workflow-status')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            productId: 'PROD-GUIDED',
            productName: 'Guided Product',
            productLifecycleState: 'ACTIVE',
            isLegacyProduct: false,
            initiativeId: 'INIT-GUIDED',
            initiativeName: 'Guided Initiative',
            initiativeLifecycleState: 'ACTIVE',
            currentStage: 'epic-compilation',
            completedStages: ['product-setup', 'knowledge-evidence', 'discovery-roadmap'],
            policy: {
              status: 'approved',
              approvedExceptionCount: 0,
              pendingExceptionCount: 0
            },
            targetEvidence: {
              classification: 'brownfield-grounded',
              seedEvidenceVerified: true
            },
            design: {
              productDesignSystemCount: 0,
              initiativeDesignPackageCount: 0,
              approvedDesignPackageCount: 0,
              waitingForDesign: false,
              unverifiedExternalAssetCount: 0,
              exportBlockedByDesignAssets: false
            },
            discoveryRoadmap: {
              latestSessionId: 'sess-guided-1',
              latestSessionStatus: 'COMPLETED',
              openBlockingFindingsCount: 0,
              pendingDecisionProposalsCount: proposalStatus === 'OPEN' ? 1 : 0,
              hasApprovedRoadmap: true,
              initiativeMode: 'roadmap-selected'
            },
            epicDelivery: {
              candidateId: 'cand-guided-1',
              candidateVersion: 1,
              lifecycleStatus,
              readinessStatus: approvalStatus === 'approved' ? 'execution-ready' : 'blocked',
              approved: approvalStatus === 'approved',
              hasVerifiedBatchManifest: false
            },
            activeJobs: [],
            staleSignals: [],
            blockers: [],
            nextActions: [],
            evaluatedAt: NOW
          })
        });
      }

      if (url.includes('/design-artifacts') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ artifacts: [] })
        });
      }

      if (url.includes('/repositories')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ repositories: [] })
        });
      }

      if (url.endsWith('/epic-compilation/candidates')) {
        const det = makeCandidateDetail({
          lifecycleStatus,
          approvalStatus,
          assumptionStatus,
          conflictStatus,
          blockers:
            proposalStatus === 'OPEN'
              ? [
                  {
                    code: 'WAITING_FOR_DECISION',
                    message: '1 open founder proposal blocks compilation'
                  }
                ]
              : assumptionStatus === 'unverified' || conflictStatus === 'open'
                ? [
                    {
                      code: 'SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS',
                      message: 'Material assumptions/conflicts require resolution'
                    }
                  ]
                : []
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ candidates: [det.candidate] })
        });
      }

      if (url.endsWith('/epic-compilation/candidates/cand-guided-1') && method === 'GET') {
        const det = makeCandidateDetail({
          lifecycleStatus,
          approvalStatus,
          assumptionStatus,
          conflictStatus,
          blockers:
            proposalStatus === 'OPEN'
              ? [
                  {
                    code: 'WAITING_FOR_DECISION',
                    message: '1 open founder proposal blocks compilation'
                  }
                ]
              : assumptionStatus === 'unverified' || conflictStatus === 'open'
                ? [
                    {
                      code: 'SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS',
                      message: 'Material assumptions/conflicts require resolution'
                    }
                  ]
                : []
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(det)
        });
      }

      if (url.includes('/discovery-sessions/sess-guided-1/proposals') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            proposals: [
              {
                id: 'prop-1',
                version: 1,
                scope: { productId: 'PROD-GUIDED', initiativeId: 'INIT-GUIDED' },
                sessionId: 'sess-guided-1',
                inputDigest: DIGEST_A,
                groupKey: DIGEST_B,
                status: proposalStatus,
                authorityClass: 'architecture-policy-decision',
                requiresFounderDecision: true,
                findingIds: ['find-1'],
                affectedRequirementRevisionIds: ['req-1'],
                affectedScopeSummary: 'Authentication & login',
                question: 'Should we enforce MFA for all founder logins?',
                whyMaterial: 'Security posture decision',
                alternatives: [
                  {
                    id: 'alt-1',
                    label: 'Enforce MFA',
                    description: 'Require MFA for all founder logins'
                  },
                  {
                    id: 'alt-2',
                    label: 'Optional MFA',
                    description: 'Allow optional MFA for founder logins'
                  }
                ],
                recommendedAlternativeId: 'alt-1',
                recommendationRationale: 'Recommended for security posture',
                recommendationTradeoffs: ['Minor login friction'],
                recommendationStatus: 'proposed',
                evidence: [],
                establishedFacts: [
                  {
                    statement: 'Founders have administrative privileges',
                    evidence: [{ sourceRevisionId: 'src-1', locator: 'doc:1' }]
                  }
                ],
                explicitAssumptions: [],
                isDesignRelated: false,
                designReferences: [],
                ...(proposalStatus === 'ANSWERED'
                  ? {
                      selectedAlternativeId: 'alt-1',
                      answeredBy: 'founder-1',
                      answeredAt: NOW
                    }
                  : {}),
                createdBy: 'agent-1',
                createdAt: NOW,
                updatedAt: NOW
              }
            ],
            historicalProposals: [],
            remediationPaths: [],
            founderDecisions: [],
            decisionReadiness: {
              isDecisionQueueClear: proposalStatus === 'ANSWERED',
              blockingProposalIds: proposalStatus === 'OPEN' ? ['prop-1'] : [],
              blockingReasons:
                proposalStatus === 'OPEN' ? ['1 open founder proposal blocks compilation'] : [],
              openCount: proposalStatus === 'OPEN' ? 1 : 0,
              deferredCount: 0,
              rejectedCount: 0,
              staleCount: 0,
              answeredCount: proposalStatus === 'ANSWERED' ? 1 : 0
            }
          })
        });
      }

      if (
        url.includes('/discovery-sessions/sess-guided-1/proposals/prop-1/decide') &&
        method === 'POST'
      ) {
        proposalStatus = 'ANSWERED';
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            decision: { id: 'fdec-1', action: 'APPROVE', rationale: 'Enforce MFA' }
          })
        });
      }

      if (url.endsWith('/refresh-resume') && method === 'POST') {
        lifecycleStatus = 'compiled-ready';
        const det = makeCandidateDetail({
          lifecycleStatus,
          approvalStatus,
          assumptionStatus,
          conflictStatus,
          blockers: [
            {
              code: 'SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS',
              message: 'Material assumptions/conflicts require resolution'
            }
          ]
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ candidate: det.candidate, job: det.job })
        });
      }

      if (url.includes('/assumptions/asm-pkce/resolve') && method === 'POST') {
        assumptionStatus = 'verified';
        const det = makeCandidateDetail({
          lifecycleStatus,
          approvalStatus,
          assumptionStatus,
          conflictStatus
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            designRevision: det.latestSharedSolutionDesign,
            readiness: det.sharedSolutionDesignReadiness,
            staleness: det.sharedSolutionDesignStaleness,
            engineeringDecisionId: 'ssd-asm-1'
          })
        });
      }

      if (url.includes('/conflicts/cnf-session/resolve') && method === 'POST') {
        conflictStatus = 'resolved-by-decision';
        const det = makeCandidateDetail({
          lifecycleStatus,
          approvalStatus,
          assumptionStatus,
          conflictStatus
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            designRevision: det.latestSharedSolutionDesign,
            readiness: det.sharedSolutionDesignReadiness,
            staleness: det.sharedSolutionDesignStaleness,
            engineeringDecisionId: 'ssd-cnf-1'
          })
        });
      }

      if (
        url.includes('/shared-solution-design/revisions/ssd-rev-1/approve') &&
        method === 'POST'
      ) {
        approvalStatus = 'approved';
        const det = makeCandidateDetail({
          lifecycleStatus,
          approvalStatus,
          assumptionStatus,
          conflictStatus,
          blockers: []
        });
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            designRevision: { ...det.latestSharedSolutionDesign, status: 'APPROVED' },
            readiness: det.sharedSolutionDesignReadiness,
            staleness: det.sharedSolutionDesignStaleness,
            candidate: det.candidate
          })
        });
      }

      if (url.endsWith('/handoff-package/preview') && method === 'GET') {
        handoffPreviewCount += 1;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            candidateId: 'cand-guided-1',
            candidateDigest: DIGEST_A,
            disclosurePreviewDigest: DIGEST_B,
            isExportReady: approvalStatus === 'approved',
            includedEntries: [],
            excludedItems: [],
            blockers:
              approvalStatus === 'approved'
                ? []
                : [{ code: 'CANDIDATE_NOT_APPROVED', message: 'Candidate not approved yet' }],
            externalDesignVerifications: [],
            approvedExcerpts: []
          })
        });
      }

      if (url.endsWith('/handoff-package') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ packages: [] })
        });
      }

      if (url.includes('/export/runs') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ runs: [] })
        });
      }

      if (url.includes('/batch-manifests') && method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ manifests: [] })
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({})
      });
    });

    await page.goto('/epic?productId=PROD-GUIDED&initiativeId=INIT-GUIDED&stage=delivery');

    // 1. Sticky Pipeline Stepper shows Founder Decisions required
    const stepper = page.getByTestId('epic-pipeline-stepper');
    await expect(stepper).toBeVisible();
    await expect(page.getByTestId('epic-next-action-title')).toContainText(
      'Founder Decisions Required'
    );

    // Inline decision queue is visible in-place without navigating to /discovery
    const inlineQueue = page.getByTestId('epic-inline-decision-queue');
    await expect(inlineQueue).toBeVisible();
    await expect(inlineQueue).toContainText('Should we enforce MFA for all founder logins?');

    // 2. Answer proposal inline and resume compilation in-place
    await page.getByTestId('rationale-input-prop-1').fill('Enforce MFA for all founder accounts');
    await page.getByTestId('approve-recommended-btn-prop-1').click();

    await expect(page.getByTestId('epic-inline-resume-btn')).toBeVisible();
    await page.getByTestId('epic-inline-resume-btn').click();

    // 3. Stepper updates to Shared Solution Design assumption blocker; clicking CTA switches stageFilter to 'design'
    await expect(page.getByTestId('epic-next-action-title')).toContainText(
      'SHARED_SOLUTION_DESIGN_UNACCEPTED_ASSUMPTIONS'
    );
    await page.getByTestId('epic-next-action-cta').click();

    const ssdPanel = page.getByTestId('shared-solution-design-panel');
    await expect(ssdPanel).toBeVisible();

    // Approve button initially disabled
    const approveBtn = ssdPanel.getByRole('button', { name: 'Approve Shared Design' });
    await expect(approveBtn).toBeDisabled();

    // Resolve assumption inline
    await page.getByTestId('ssd-assumption-rationale-asm-pkce').fill('Verified OIDC PKCE support');
    await page.getByTestId('ssd-assumption-verify-asm-pkce').click();

    // Resolve conflict inline
    await page
      .getByTestId('ssd-conflict-rationale-cnf-session')
      .fill('Accept server session store');
    await page.getByTestId('ssd-conflict-accept-cnf-session').click();

    // Approve Shared Design is now enabled; approve and verify downstream handoff preview auto-refreshes
    const initialPreviewCount = handoffPreviewCount;
    await ssdPanel.getByPlaceholder('Human approval rationale...').fill('All blockers resolved');
    await expect(approveBtn).toBeEnabled();
    await approveBtn.click();

    await expect(page.getByTestId('epic-next-action-title')).toContainText(
      'Ready for Delivery & Export'
    );
    await page.getByTestId('epic-next-action-cta').click();
    await expect.poll(() => handoffPreviewCount).toBeGreaterThan(initialPreviewCount);
  });
});
