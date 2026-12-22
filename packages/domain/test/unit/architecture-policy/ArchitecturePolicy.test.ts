import { describe, expect, it } from 'vitest';
import {
  approveArchitecturePolicyException,
  approveArchitecturePolicyRevision,
  archiveProductArchitecturePolicy,
  ArchitecturePolicyCompatibilityError,
  ArchitecturePolicyImmutabilityError,
  buildCanonicalContextHashInput,
  buildPreserveExistingPolicyProposalFromSnapshot,
  computeSelectiveStageInvalidation,
  createArchitecturePolicyException,
  createArchitecturePolicyRevision,
  createAuthenticatedActor,
  createClarificationProposal,
  createClarificationProposalId,
  createContextManifest,
  createEpicCompilationInputManifest,
  createInstant,
  createProductArchitecturePolicy,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRepositoryContextSnapshot,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  evaluateArchitecturePolicyStaleness,
  evaluateContextManifestStaleness,
  evaluateEpicCompilationReadiness,
  getArchitecturePolicyProfileTemplate,
  HumanActorRequiredForApprovalError,
  LEGACY_PRODUCT_ID,
  LegacyScopeAssignmentError,
  listArchitecturePolicyProfileTemplates,
  resolveEffectiveArchitecturePolicy,
  revokeArchitecturePolicyException,
  supersedeArchitecturePolicyRevision
} from '../../../src/index.js';
import { sha256Hex } from '../../../src/roadmap/sha256.js';

const HUMAN_FOUNDER = createAuthenticatedActor({
  id: 'actor-founder-1',
  name: 'Founder Alice',
  actorType: 'human',
  capabilities: ['product:manage', 'policy-constraint:author', 'candidate:approve']
});

const AGENT_ACTOR = createAuthenticatedActor({
  id: 'actor-agent-1',
  name: 'Planning Agent',
  actorType: 'agent',
  capabilities: ['policy-constraint:author']
});

const NOW = createInstant('2026-06-01T12:00:00.000Z');
const LATER = createInstant('2026-06-02T12:00:00.000Z');
const PRODUCT_ID = createProductId('prod-arch-1');
const REPO_ID = createRegisteredRepositoryId('repo-arch-1');

describe('Product Architecture Policy Domain (#181)', () => {
  it('provides all 4 composable starting profile templates as non-authoritative proposals', () => {
    const templates = listArchitecturePolicyProfileTemplates();
    expect(templates).toHaveLength(4);
    expect(templates.map((t) => t.profileKind)).toEqual([
      'clean-architecture-pragmatic-ddd-modular-monolith',
      'lightweight-layered',
      'preserve-existing',
      'custom'
    ]);

    const greenfield = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    expect(greenfield.authorityClassification).toBe('suggested-template-proposal');
    expect(greenfield.defaultSpecification.decisions).toEqual({
      deploymentTopology: 'modular-monolith',
      architecturalLayering: 'clean-architecture',
      domainModelingIntensity: 'pragmatic-ddd'
    });

    const lightweight = getArchitecturePolicyProfileTemplate('lightweight-layered');
    expect(lightweight.defaultSpecification.decisions.architecturalLayering).toBe(
      'lightweight-layered'
    );
  });

  it('grounds preserve-existing proposals in RepositoryContextSnapshot without auto-approving', () => {
    const fileHash = 'a'.repeat(64);
    const snapshot = createRepositoryContextSnapshot({
      id: 'snap-1',
      productId: PRODUCT_ID,
      repositoryId: REPO_ID,
      provider: 'github',
      repositorySlug: 'acme/existing-app',
      branch: 'main',
      commitSha: '1'.repeat(40),
      sequenceNumber: 1,
      capturedBy: 'actor-founder-1',
      capturedAt: NOW,
      manifestDigest: 'b'.repeat(64),
      manifest: {
        commitSha: '1'.repeat(40),
        selectionPolicyVersion: '1.0',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [
          {
            path: 'src/index.ts',
            blobSha: 'a'.repeat(40),
            category: 'source',
            contentHash: fileHash,
            byteCount: 120,
            lineCount: 10,
            untrusted: true
          }
        ],
        omissions: [],
        totalBytesRead: 120,
        bounds: {
          maxTreeEntries: 1000,
          maxFiles: 50,
          maxFileBytes: 10000,
          maxTotalBytes: 100000,
          maxTrackerItems: 50
        },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: NOW,
          issues: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: 'e'.repeat(64),
            capturedAt: NOW,
            items: []
          },
          pullRequests: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: 'f'.repeat(64),
            capturedAt: NOW,
            items: []
          }
        },
        modelMetadata: { analysisMode: 'deterministic_fallback' }
      },
      capabilityMap: { entries: [], contradictions: [], evidenceGaps: [] },
      designEvidence: {
        status: 'missing',
        authorityDistinction: 'observed_repository_convention',
        designDocs: [],
        tokensAndThemes: [],
        componentLibraries: [],
        uiRoutes: [],
        visualAndInteractionTests: [],
        contradictions: [],
        missingSignals: ['No design tokens found']
      }
    });

    const proposal = buildPreserveExistingPolicyProposalFromSnapshot(snapshot);
    expect(proposal.profileKind).toBe('preserve-existing');
    expect(proposal.authorityClassification).toBe('suggested-template-proposal');
    expect(proposal.observedEvidence.authorityClassification).toBe(
      'observed-repository-convention'
    );
    expect(proposal.observedEvidence.citations).toHaveLength(1);
    expect(proposal.specification.applicability.targetModes).toEqual(['brownfield']);
  });

  it('rejects legacy product scope and non-human approvals, and preserves immutable history on supersession/archive', () => {
    expect(() =>
      createProductArchitecturePolicy({
        id: 'archpol-legacy',
        productId: LEGACY_PRODUCT_ID,
        slug: 'legacy-pol',
        name: 'Legacy',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      })
    ).toThrow(LegacyScopeAssignmentError);

    const policy = createProductArchitecturePolicy({
      id: 'archpol-1',
      productId: PRODUCT_ID,
      slug: 'core-arch',
      name: 'Core Architecture',
      createdBy: HUMAN_FOUNDER.id,
      createdAt: NOW
    });

    const template = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const rev1 = createArchitecturePolicyRevision({
      id: 'archpolrev-1',
      policyId: policy.id,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: template.profileKind,
      specification: template.defaultSpecification,
      rationale: 'Initial greenfield architecture',
      createdBy: AGENT_ACTOR.id,
      createdAt: NOW
    });

    expect(() =>
      approveArchitecturePolicyRevision(policy, rev1, {
        actor: AGENT_ACTOR,
        rationale: 'Agent cannot approve',
        approvedAt: NOW
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const approved1 = approveArchitecturePolicyRevision(policy, rev1, {
      actor: HUMAN_FOUNDER,
      rationale: 'Approved for greenfield MVP',
      approvedAt: NOW
    });
    expect(approved1.revision.status).toBe('APPROVED');
    expect(approved1.revision.authorityClassification).toBe('founder-approved-policy');

    expect(() =>
      approveArchitecturePolicyRevision(approved1.policy, approved1.revision, {
        actor: HUMAN_FOUNDER,
        rationale: 'Re-approve',
        approvedAt: LATER
      })
    ).toThrow(ArchitecturePolicyImmutabilityError);

    const rev2 = createArchitecturePolicyRevision({
      id: 'archpolrev-2',
      policyId: policy.id,
      productId: PRODUCT_ID,
      revisionNumber: 2,
      supersedesRevisionId: approved1.revision.id,
      profileKind: template.profileKind,
      specification: {
        ...template.defaultSpecification,
        explicitNonGoals: ['No microservices in phase 1', 'No GraphQL gateway']
      },
      rationale: 'Clarify non-goals',
      createdBy: HUMAN_FOUNDER.id,
      createdAt: LATER
    });

    const superseded1 = supersedeArchitecturePolicyRevision(approved1.revision);
    expect(superseded1.status).toBe('SUPERSEDED');
    expect(superseded1.approval?.pinnedPolicyDigest).toBe(rev1.policyDigest);

    const approved2 = approveArchitecturePolicyRevision(approved1.policy, rev2, {
      actor: HUMAN_FOUNDER,
      rationale: 'Approved v2',
      approvedAt: LATER
    });

    const archived = archiveProductArchitecturePolicy(approved2.policy, {
      actor: HUMAN_FOUNDER,
      rationale: 'Product sunset',
      archivedAt: LATER
    });
    expect(archived.lifecycleState).toBe('ARCHIVED');
    expect(archived.activeApprovedRevisionId).toBe(rev2.id);
  });

  it('enforces scoped exception guardrails, cross-scope compatibility, expiration, and deterministic resolution', () => {
    const policy = createProductArchitecturePolicy({
      id: 'archpol-res',
      productId: PRODUCT_ID,
      slug: 'res-arch',
      name: 'Resolution Policy',
      createdBy: HUMAN_FOUNDER.id,
      createdAt: NOW
    });
    const template = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const rev1 = createArchitecturePolicyRevision({
      id: 'archpolrev-res-1',
      policyId: policy.id,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: template.profileKind,
      specification: {
        ...template.defaultSpecification,
        applicability: {
          targetModes: ['greenfield'],
          scopeSummary: 'Greenfield only',
          appliesToRepositoryIds: [REPO_ID]
        }
      },
      rationale: 'Initial',
      createdBy: HUMAN_FOUNDER.id,
      createdAt: NOW
    });
    const { policy: activePolicy, revision: activeRev } = approveArchitecturePolicyRevision(
      policy,
      rev1,
      { actor: HUMAN_FOUNDER, rationale: 'Approve', approvedAt: NOW }
    );

    // Protected security-authority guardrail
    expect(() =>
      createArchitecturePolicyException({
        id: 'archpolexc-sec',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: activeRev.id,
        basePolicyDigest: activeRev.policyDigest,
        scopeKind: 'repository',
        repositoryId: REPO_ID,
        overrides: [
          {
            ruleKey: 'security.bypass',
            overrideKind: 'add-rule',
            category: 'security-authority',
            statement: 'Allow bypass',
            rationale: 'Test',
            materiality: 'material'
          }
        ],
        applicabilityNotes: 'Invalid',
        rationale: 'Invalid',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      })
    ).toThrow(ArchitecturePolicyCompatibilityError);

    // Compatibility fields disallowed on repository-scoped exceptions
    expect(() =>
      createArchitecturePolicyException({
        id: 'archpolexc-bad-repo',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: activeRev.id,
        basePolicyDigest: activeRev.policyDigest,
        scopeKind: 'repository',
        repositoryId: REPO_ID,
        overrides: [
          {
            ruleKey: 'domain.purity',
            overrideKind: 'relax-rule',
            statement: 'Relaxed',
            rationale: 'Legacy adapter',
            materiality: 'advisory'
          }
        ],
        supersedesRepositoryRuleKeys: ['domain.purity'],
        applicabilityNotes: 'Bad',
        rationale: 'Bad',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      })
    ).toThrow(ArchitecturePolicyCompatibilityError);

    // Inapplicable targetMode fails closed
    const inapplicable = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: { mode: 'brownfield', repositoryId: REPO_ID },
      policy: activePolicy,
      revisions: [activeRev],
      exceptions: [],
      now: NOW
    });
    expect(inapplicable.status).toBe('blocked');
    expect(inapplicable.blockers[0]?.code).toBe('INAPPLICABLE_ARCHITECTURE_POLICY');

    // Repository exception + colliding initiative exception without compatibility -> blocked
    const repoExc = approveArchitecturePolicyException(
      createArchitecturePolicyException({
        id: 'archpolexc-repo-1',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: activeRev.id,
        basePolicyDigest: activeRev.policyDigest,
        scopeKind: 'repository',
        repositoryId: REPO_ID,
        overrides: [
          {
            ruleKey: 'domain.purity',
            overrideKind: 'relax-rule',
            statement: 'Allow minimal date helper in domain',
            rationale: 'Existing utility',
            materiality: 'advisory'
          }
        ],
        applicabilityNotes: 'Repo 1 only',
        rationale: 'Pragmatic exception',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      }),
      { actor: HUMAN_FOUNDER, rationale: 'Approved repo exc', approvedAt: NOW }
    );

    const initExcUnmarked = approveArchitecturePolicyException(
      createArchitecturePolicyException({
        id: 'archpolexc-init-unmarked',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: activeRev.id,
        basePolicyDigest: activeRev.policyDigest,
        scopeKind: 'initiative',
        initiativeId: 'init-1',
        overrides: [
          {
            ruleKey: 'domain.purity',
            overrideKind: 'replace-rule',
            statement: 'Strict domain purity for initiative 1',
            rationale: 'High assurance',
            materiality: 'material'
          }
        ],
        applicabilityNotes: 'Initiative 1',
        rationale: 'Stricter',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      }),
      { actor: HUMAN_FOUNDER, rationale: 'Approved init exc', approvedAt: NOW }
    );

    const conflictRes = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: { mode: 'greenfield', repositoryId: REPO_ID },
      initiativeId: 'init-1' as never,
      policy: activePolicy,
      revisions: [activeRev],
      exceptions: [repoExc, initExcUnmarked],
      now: NOW
    });
    expect(conflictRes.status).toBe('blocked');
    expect(conflictRes.blockers[0]?.code).toBe('ARCHITECTURE_POLICY_CONFLICT');

    // Explicit compatibility resolves cleanly with provenance
    const initExcCompatible = approveArchitecturePolicyException(
      createArchitecturePolicyException({
        id: 'archpolexc-init-compat',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: activeRev.id,
        basePolicyDigest: activeRev.policyDigest,
        scopeKind: 'initiative',
        initiativeId: 'init-1',
        overrides: [
          {
            ruleKey: 'domain.purity',
            overrideKind: 'replace-rule',
            statement: 'Strict domain purity for initiative 1',
            rationale: 'High assurance',
            materiality: 'material'
          }
        ],
        compatibleWithRepositoryExceptionIds: [repoExc.id],
        applicabilityNotes: 'Initiative 1',
        rationale: 'Explicitly supersedes repo exception',
        expiresAt: LATER,
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      }),
      { actor: HUMAN_FOUNDER, rationale: 'Approved compatible init exc', approvedAt: NOW }
    );

    const resolved = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: { mode: 'greenfield', repositoryId: REPO_ID },
      initiativeId: 'init-1' as never,
      policy: activePolicy,
      revisions: [activeRev],
      exceptions: [repoExc, initExcCompatible],
      now: NOW
    });
    expect(resolved.status).toBe('resolved');
    const purityRule = resolved.effectiveNormativeRules?.find((r) => r.key === 'domain.purity');
    expect(purityRule?.provenance.sourceKind).toBe('initiative-exception');
    expect(purityRule?.provenance.previousSourceId).toBe(repoExc.id);

    // Expired exception fails closed at LATER
    const expiredRes = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: { mode: 'greenfield', repositoryId: REPO_ID },
      initiativeId: 'init-1' as never,
      policy: activePolicy,
      revisions: [activeRev],
      exceptions: [repoExc, initExcCompatible],
      now: LATER
    });
    expect(expiredRes.status).toBe('blocked');
    expect(expiredRes.blockers[0]?.code).toBe('INVALID_OR_STALE_POLICY_EXCEPTION');

    // Revoke works cleanly
    const revoked = revokeArchitecturePolicyException(repoExc, {
      actor: HUMAN_FOUNDER,
      rationale: 'No longer needed',
      revokedAt: LATER
    });
    expect(revoked.status).toBe('REVOKED');
  });

  it('supports ClarificationProposal policy anchoring, ContextManifest hash compatibility, and EpicCompilation staleness/readiness', () => {
    const proposal = createClarificationProposal({
      id: createClarificationProposalId('clarprop-arch-1'),
      scope: createProductScope(PRODUCT_ID),
      inputDigest: 'c'.repeat(64),
      groupKey: 'd'.repeat(64),
      authorityClass: 'material-product-decision',
      requiresFounderDecision: true,
      findingIds: [],
      affectedArchitecturePolicyIds: ['archpol-1' as never],
      architecturePolicyContext: {
        policyId: 'archpol-1' as never,
        policyRevisionId: 'archpolrev-1' as never,
        policyDigest: 'e'.repeat(64)
      },
      architecturePolicyEvidence: [
        {
          kind: 'architecture-policy-revision',
          refId: 'archpolrev-1',
          digest: 'e'.repeat(64),
          summary: 'Conflict between base policy and exception'
        }
      ],
      affectedScopeSummary: 'Product architecture policy',
      question: 'Resolve conflict?',
      whyMaterial: 'Blocks compilation',
      alternatives: [
        { id: 'a1', label: 'Keep base', description: 'Keep base', tradeoffs: ['None'] },
        { id: 'a2', label: 'New rev', description: 'New rev', tradeoffs: ['Recompile'] }
      ],
      recommendedAlternativeId: 'a1',
      recommendationRationale: 'Keep consistent',
      recommendationTradeoffs: ['None'],
      evidence: [],
      establishedFacts: [
        {
          statement: 'Policy conflict detected',
          evidence: [],
          architecturePolicyEvidence: [
            {
              kind: 'architecture-policy-revision',
              refId: 'archpolrev-1',
              digest: 'e'.repeat(64),
              summary: 'Conflict'
            }
          ]
        }
      ],
      isDesignRelated: false,
      designReferences: [],
      createdBy: HUMAN_FOUNDER.id,
      createdAt: NOW,
      updatedAt: NOW
    });
    expect(proposal.affectedArchitecturePolicyIds).toEqual(['archpol-1']);

    // ContextManifest hash backward compatibility when architecturePolicy is omitted
    const bounds = {
      maxTotalBytes: 10000,
      maxItemBytes: 5000,
      maxSourceRevisions: 10,
      maxRepoFiles: 10,
      maxDesignTextBytes: 5000
    };
    const designContext = {
      hasDesignArtifacts: false,
      requireDesignArtifacts: false,
      pinnedArtifacts: [],
      conflicts: [],
      visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE
    };
    const hashWithoutPolicy = sha256Hex(
      buildCanonicalContextHashInput({
        productId: PRODUCT_ID,
        scope: createProductScope(PRODUCT_ID),
        operationType: 'epic-compilation',
        bounds,
        sources: [],
        designContext,
        exclusions: [],
        truncations: []
      })
    );
    const manifest = createContextManifest({
      id: 'ctx-1',
      productId: PRODUCT_ID,
      scope: createProductScope(PRODUCT_ID),
      operationType: 'epic-compilation',
      createdBy: HUMAN_FOUNDER.id,
      contextHash: hashWithoutPolicy,
      bounds,
      modelRuntime: {
        requestedMode: 'deterministic',
        effectiveMode: 'deterministic',
        advisoryApplied: false,
        recordedAt: NOW
      },
      sources: [],
      designContext,
      exclusions: [],
      truncations: []
    });
    const ctxStaleness = evaluateContextManifestStaleness({
      manifest,
      currentSourcesById: new Map(),
      currentActiveSourceRevisionsById: new Map(),
      currentDesignArtifacts: [],
      currentDesignRevisionsById: new Map(),
      architecturePolicyStaleness: { isStale: true, reasons: ['Policy superseded'] }
    });
    expect(ctxStaleness.isStale).toBe(true);
    expect(ctxStaleness.architecturePolicyStaleness?.isStale).toBe(true);

    // EpicCompilationManifest canonicalization & selective invalidation
    const m1 = createEpicCompilationInputManifest({
      productId: PRODUCT_ID,
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: {
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'acme-app'
      },
      designBranch: { mode: 'no-design', required: false },
      architecturePolicyRef: {
        policyRevisionId: 'archpolrev-1',
        policyDigest: 'a'.repeat(64),
        effectivePolicyDigest: 'b'.repeat(64),
        approvedExceptionRefs: [
          { exceptionId: 'exc-2', exceptionDigest: '2'.repeat(64) },
          { exceptionId: 'exc-1', exceptionDigest: '1'.repeat(64) }
        ]
      }
    });
    expect(m1.architecturePolicyRef?.approvedExceptionRefs?.map((e) => e.exceptionId)).toEqual([
      'exc-1',
      'exc-2'
    ]);

    const m2 = createEpicCompilationInputManifest({
      productId: PRODUCT_ID,
      initiativeId: 'init-1',
      originKind: 'direct-epic',
      target: {
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'acme-app'
      },
      designBranch: { mode: 'no-design', required: false },
      architecturePolicyRef: {
        policyRevisionId: 'archpolrev-2',
        policyDigest: 'f'.repeat(64)
      }
    });
    const inv = computeSelectiveStageInvalidation(m1.stageInputDigests, m2.stageInputDigests);
    expect(inv.preservedStages).toEqual([
      'validate-scope-and-inputs',
      'compile-epic-scope-spec',
      'resolve-design-branch'
    ]);
    expect(inv.invalidatedStages).toContain('resolve-architecture-and-foundation');

    // EpicCompilationReadiness fail-closed blockers
    const readiness = evaluateEpicCompilationReadiness({
      inputManifest: m1,
      architecturePolicyState: {
        hasApprovedPolicy: false,
        isStale: true,
        staleReasons: ['Pinned policy changed']
      },
      evaluatedAt: NOW
    });
    expect(readiness.status).toBe('blocked');
    expect(readiness.blockers.map((b) => b.code)).toContain('MISSING_APPROVED_ARCHITECTURE_POLICY');
    expect(readiness.blockers.map((b) => b.code)).toContain('STALE_ARCHITECTURE_POLICY');

    // evaluateArchitecturePolicyStaleness
    const staleEval = evaluateArchitecturePolicyStaleness(
      {
        policyRevisionId: 'archpolrev-1' as never,
        policyDigest: 'a'.repeat(64)
      },
      resolveEffectiveArchitecturePolicy({
        productId: PRODUCT_ID,
        target: {},
        policy: undefined,
        revisions: [],
        exceptions: [],
        now: NOW
      })
    );
    expect(staleEval.stale).toBe(true);
  });

  it('detects incompatible initiative stack override against every conflicting repository exception', () => {
    const template = getArchitecturePolicyProfileTemplate(
      'clean-architecture-pragmatic-ddd-modular-monolith'
    );
    const policy = createProductArchitecturePolicy({
      id: 'archpol-stack-1',
      productId: PRODUCT_ID,
      slug: 'stack-policy',
      name: 'Stack Policy',
      createdBy: HUMAN_FOUNDER.id,
      createdAt: NOW
    });
    const rev1 = createArchitecturePolicyRevision({
      id: 'archpolrev-stack-1',
      policyId: policy.id,
      productId: PRODUCT_ID,
      revisionNumber: 1,
      profileKind: template.profileKind,
      specification: template.defaultSpecification,
      rationale: 'Base policy',
      createdBy: HUMAN_FOUNDER.id,
      createdAt: NOW
    });
    const approved = approveArchitecturePolicyRevision(policy, rev1, {
      actor: HUMAN_FOUNDER,
      rationale: 'Approved',
      approvedAt: NOW
    });

    const repoExc1 = approveArchitecturePolicyException(
      createArchitecturePolicyException({
        id: 'archpolexc-repo-lang',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: approved.revision.id,
        basePolicyDigest: approved.revision.policyDigest,
        scopeKind: 'repository',
        repositoryId: REPO_ID,
        overrides: [
          {
            ruleKey: 'stack-lang',
            overrideKind: 'stack-override',
            statement: 'Pin Node 22',
            rationale: 'Repo standard',
            materiality: 'material',
            stackConstraintsOverride: { languages: ['TypeScript'] }
          }
        ],
        applicabilityNotes: 'Repo 1',
        rationale: 'Lang constraint',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      }),
      { actor: HUMAN_FOUNDER, rationale: 'Approve', approvedAt: NOW }
    );

    const repoExc2 = approveArchitecturePolicyException(
      createArchitecturePolicyException({
        id: 'archpolexc-repo-fw',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: approved.revision.id,
        basePolicyDigest: approved.revision.policyDigest,
        scopeKind: 'repository',
        repositoryId: REPO_ID,
        overrides: [
          {
            ruleKey: 'stack-fw',
            overrideKind: 'stack-override',
            statement: 'Pin Fastify',
            rationale: 'Repo standard',
            materiality: 'material',
            stackConstraintsOverride: { frameworks: ['Fastify'] }
          }
        ],
        applicabilityNotes: 'Repo 2',
        rationale: 'Framework constraint',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      }),
      { actor: HUMAN_FOUNDER, rationale: 'Approve', approvedAt: NOW }
    );

    // Initiative overrides both languages and frameworks, but only declares compatibility with repoExc1
    const initExc = approveArchitecturePolicyException(
      createArchitecturePolicyException({
        id: 'archpolexc-init-both',
        policyId: policy.id,
        productId: PRODUCT_ID,
        basePolicyRevisionId: approved.revision.id,
        basePolicyDigest: approved.revision.policyDigest,
        scopeKind: 'initiative',
        initiativeId: 'init-1' as never,
        repositoryId: REPO_ID,
        compatibleWithRepositoryExceptionIds: [repoExc1.id],
        overrides: [
          {
            ruleKey: 'stack-init',
            overrideKind: 'stack-override',
            statement: 'Override both language and framework',
            rationale: 'Initiative needs',
            materiality: 'material',
            stackConstraintsOverride: { languages: ['Python'], frameworks: ['FastAPI'] }
          }
        ],
        applicabilityNotes: 'Init',
        rationale: 'Override',
        createdBy: HUMAN_FOUNDER.id,
        createdAt: NOW
      }),
      { actor: HUMAN_FOUNDER, rationale: 'Approve', approvedAt: NOW }
    );

    const resolved = resolveEffectiveArchitecturePolicy({
      productId: PRODUCT_ID,
      target: { mode: 'greenfield', repositoryId: REPO_ID },
      initiativeId: 'init-1' as never,
      policy: approved.policy,
      revisions: [approved.revision],
      exceptions: [repoExc1, repoExc2, initExc],
      now: NOW
    });

    expect(resolved.status).toBe('blocked');
    expect(resolved.blockers).toHaveLength(1);
    expect(resolved.blockers[0]?.code).toBe('ARCHITECTURE_POLICY_CONFLICT');
    expect(resolved.blockers[0]?.exceptionIds).toContain(repoExc2.id);
    expect(resolved.blockers[0]?.exceptionIds).toContain(initExc.id);
  });
});
