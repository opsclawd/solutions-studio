import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createArchitecturePolicyId,
  createArchitecturePolicyRevision,
  createArchitecturePolicyRevisionId,
  createAuthenticatedActor,
  createBackgroundJob,
  createEpicCompilationCandidate,
  createEpicCompilationCandidateId,
  createEpicCompilationInputManifest,
  createEpicCompilationTarget,
  createInitiative,
  createInitiativeId,
  createInstant,
  createJobInputManifest,
  createProduct,
  createProductId,
  createProductArchitecturePolicy,
  createRequirementRevision,
  createRequirementsBaseline,
  createRequirementsBaselineId,
  createReviewerId,
  createSourceId,
  evaluateEpicCompilationReadiness,
  getArchitecturePolicyProfileTemplate,
  EpicSharedSolutionDesignValidationError,
  HumanActorRequiredForApprovalError,
  approveArchitecturePolicyRevision
} from '@solutions-studio/domain';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';
import { GetAuthorityBundleUseCase } from '../../../src/application/use-cases/GetAuthorityBundleUseCase.js';
import { RecordEngineeringDecisionUseCase } from '../../../src/application/use-cases/RecordEngineeringDecisionUseCase.js';
import { TransitionEngineeringDecisionUseCase } from '../../../src/application/use-cases/TransitionEngineeringDecisionUseCase.js';
import { CompileEpicArchitectureFoundationUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicArchitectureFoundationUseCase.js';
import { ApproveEpicArchitectureFoundationUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicArchitectureFoundationUseCase.js';
import { CompileEpicSharedSolutionDesignUseCase } from '../../../src/application/use-cases/epic-compilation/CompileEpicSharedSolutionDesignUseCase.js';
import { ApproveEpicSharedSolutionDesignUseCase } from '../../../src/application/use-cases/epic-compilation/ApproveEpicSharedSolutionDesignUseCase.js';
import { ResolveSharedSolutionDesignBlockerUseCase } from '../../../src/application/use-cases/epic-compilation/ResolveSharedSolutionDesignBlockerUseCase.js';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { InMemoryObjectStore } from '../../../src/infrastructure/persistence/object-store/InMemoryObjectStore.js';
import { PGliteDatabaseClient } from '../../../src/infrastructure/persistence/postgres/PGliteDatabaseClient.js';
import { PostgresArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/postgres/PostgresArchitecturePolicyRepository.js';
import { PostgresBackgroundJobRepository } from '../../../src/infrastructure/persistence/postgres/PostgresBackgroundJobRepository.js';
import { PostgresEpicCompilationRepository } from '../../../src/infrastructure/persistence/postgres/PostgresEpicCompilationRepository.js';
import { PostgresRequirementsRepository } from '../../../src/infrastructure/persistence/postgres/PostgresRequirementsRepository.js';
import { SchemaMigrationRunner } from '../../../src/infrastructure/persistence/postgres/SchemaMigrationRunner.js';

const NOW = createInstant('2026-12-22T12:00:00.000Z');
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);

const FOUNDER = createAuthenticatedActor({
  id: createActorId('founder-1'),
  name: 'Founder',
  actorType: 'human',
  capabilities: [
    'product:manage',
    'policy-constraint:author',
    'baseline:create',
    'projection:generate',
    'requirements:reconcile',
    'candidate:approve'
  ]
});

const AGENT = createAuthenticatedActor({
  id: createActorId('agent-1'),
  name: 'Agent',
  actorType: 'agent',
  capabilities: ['product:manage', 'requirements:reconcile']
});

async function setupHarness(gateway: IGenerationGateway) {
  const db = new PGliteDatabaseClient();
  await new SchemaMigrationRunner({ db }).migrate();
  const reqRepo = new PostgresRequirementsRepository({
    db,
    objectStore: new InMemoryObjectStore()
  });
  const jobRepo = new PostgresBackgroundJobRepository(db);
  const epicRepo = new PostgresEpicCompilationRepository(db, jobRepo);
  const policyRepo = new PostgresArchitecturePolicyRepository(db);
  const authz = new DefaultAuthorizationPolicy();

  await reqRepo.saveProduct(
    createProduct({
      id: 'prod-1',
      slug: 'prod-1',
      name: 'Product 1',
      createdBy: FOUNDER.id,
      createdAt: NOW
    })
  );
  await reqRepo.saveInitiative(
    createInitiative({
      id: createInitiativeId('init-1'),
      productId: createProductId('prod-1'),
      slug: 'init-1',
      name: 'Initiative 1',
      createdBy: FOUNDER.id,
      createdAt: NOW
    })
  );

  const policy = createProductArchitecturePolicy({
    id: createArchitecturePolicyId('pol-1'),
    productId: createProductId('prod-1'),
    slug: 'lightweight-layered',
    name: 'Lightweight Layered',
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  const template = getArchitecturePolicyProfileTemplate('lightweight-layered');
  const draftPolRev = createArchitecturePolicyRevision({
    id: createArchitecturePolicyRevisionId('pol-rev-1'),
    policyId: policy.id,
    productId: policy.productId,
    revisionNumber: 1,
    profileKind: template.profileKind,
    specification: template.defaultSpecification,
    rationale: 'Default policy',
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  const { policy: approvedPolicy, revision: approvedPolRev } = approveArchitecturePolicyRevision(
    policy,
    draftPolRev,
    {
      actor: FOUNDER,
      approvedAt: NOW,
      rationale: 'Approve default policy'
    }
  );
  await policyRepo.createPolicyWithInitialRevision({
    policy: approvedPolicy,
    revision: approvedPolRev
  });

  const scope = {
    kind: 'initiative' as const,
    productId: createProductId('prod-1'),
    initiativeId: createInitiativeId('init-1')
  };
  const captured = await reqRepo.captureSourceRevision({
    sourceId: createSourceId('src-1'),
    sourceType: 'knowledge-document',
    markdownText: '# Epic\nUsers can authenticate and view dashboard.',
    capturedAt: NOW,
    actorId: FOUNDER.id,
    scope
  });
  const reqRev = createRequirementRevision({
    id: 'req-rev-1' as never,
    requirementId: 'req-1' as never,
    scope,
    revision: 1,
    statement: 'Users can authenticate and view dashboard.',
    category: 'business-rule',
    origin: 'EXPLICIT',
    reviewState: 'ACCEPTED',
    resolutionState: 'CLEAR',
    evidence: [{ sourceRevisionId: captured.revision.id, locator: 'line:1' as never }],
    actorId: FOUNDER.id
  });
  await reqRepo.saveRequirementRevision(reqRev);
  await reqRepo.appendReconciliationRecord({
    id: 'rec-req-1',
    entityType: 'requirement',
    entityId: reqRev.requirementId,
    requirementRevisionId: reqRev.id,
    action: 'ACCEPT',
    previousReviewState: undefined,
    newReviewState: 'ACCEPTED',
    rationale: 'Founder accepted initial requirement',
    recordedAt: NOW,
    actorId: FOUNDER.id,
    scope
  });
  const baseline = createRequirementsBaseline({
    id: createRequirementsBaselineId('base-1'),
    requirements: [reqRev],
    policyConstraints: [],
    createdBy: createReviewerId('founder-1'),
    createdAt: NOW,
    scope
  });
  await reqRepo.saveRequirementsBaseline(baseline, [reqRev.id]);

  const job = createBackgroundJob({
    id: 'job-1' as never,
    kind: 'epic-compilation',
    scope,
    inputManifest: createJobInputManifest({
      operationType: 'epic-compilation',
      scope,
      inputDigest: SHA256_B,
      parametersSummary: 'Test',
      epicCompilationConfig: {
        candidateId: 'cand-1',
        targetMode: 'greenfield-planning-only',
        designBranchMode: 'no-design'
      }
    }),
    totalStages: 7,
    createdBy: FOUNDER.id,
    createdAt: NOW
  });
  const target = createEpicCompilationTarget({
    mode: 'greenfield-planning-only',
    targetStatus: 'prospective-unseeded',
    prospectiveRepositorySlug: 'acme-new-app'
  });
  const baselineDigest = (baseline as { readonly baselineHash?: string }).baselineHash ?? SHA256_A;
  const inputManifest = createEpicCompilationInputManifest({
    productId: createProductId('prod-1'),
    initiativeId: createInitiativeId('init-1'),
    originKind: 'roadmap-epic',
    approvedBaselineId: baseline.id,
    approvedBaselineDigest: baselineDigest,
    pinnedSourceRevisions: [],
    pinnedDecisionRevisions: [],
    target,
    designBranch: { mode: 'no-design', required: false }
  });
  const candidate = createEpicCompilationCandidate({
    id: createEpicCompilationCandidateId('cand-1'),
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateVersion: 1,
    jobId: job.id,
    inputManifest,
    readiness: evaluateEpicCompilationReadiness({ inputManifest, evaluatedAt: NOW }),
    createdAt: NOW,
    createdBy: FOUNDER.id
  });
  await epicRepo.createCandidateAndJobAtomic({ candidate, job });

  const getAuthorityBundle = new GetAuthorityBundleUseCase(reqRepo);
  const compileArch = new CompileEpicArchitectureFoundationUseCase(
    reqRepo,
    epicRepo,
    policyRepo,
    authz,
    jobRepo
  );
  const approveArch = new ApproveEpicArchitectureFoundationUseCase(
    reqRepo,
    epicRepo,
    authz,
    policyRepo,
    jobRepo
  );
  const archRes = await compileArch.execute({
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: candidate.id,
    actor: FOUNDER
  });
  await approveArch.execute({
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: candidate.id,
    revisionId: archRes.foundationRevision.id,
    rationale: 'Approve arch foundation',
    actor: FOUNDER
  });

  const compileDesign = new CompileEpicSharedSolutionDesignUseCase(
    reqRepo,
    epicRepo,
    getAuthorityBundle,
    authz,
    policyRepo,
    gateway
  );
  const approveDesign = new ApproveEpicSharedSolutionDesignUseCase(
    reqRepo,
    epicRepo,
    authz,
    policyRepo
  );
  const recordDecision = new RecordEngineeringDecisionUseCase(reqRepo);
  const transitionDecision = new TransitionEngineeringDecisionUseCase(reqRepo);
  const resolveBlocker = new ResolveSharedSolutionDesignBlockerUseCase(
    reqRepo,
    epicRepo,
    recordDecision,
    transitionDecision,
    authz,
    policyRepo
  );

  return { candidate, compileDesign, approveDesign, resolveBlocker };
}

describe('ResolveSharedSolutionDesignBlockerUseCase', () => {
  it('resolves material assumption via verify/accept/dismiss, clears staleness, and unblocks approval', async () => {
    const gateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          rationaleSummary: 'Design with material assumption and conflict',
          assumptions: [
            {
              assumptionKey: 'sso-pkce',
              statement: 'External SSO supports PKCE without client secret.',
              materiality: 'material',
              status: 'unverified',
              rationale: 'Must verify before approval'
            }
          ],
          architectureConflicts: [
            {
              conflictKey: 'session-storage',
              conflictType: 'policy-conflict',
              description: 'Stateless JWT vs server-side session store',
              materiality: 'material',
              resolutionStatus: 'open'
            }
          ]
        }),
        model: 'test-model'
      })
    };

    const h = await setupHarness(gateway);
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });
    expect(compiled.readiness.isReadyForApproval).toBe(false);
    expect(compiled.readiness.unverifiedAssumptionCount).toBe(1);
    expect(compiled.readiness.openConflictCount).toBe(1);

    // Rejects non-human actor
    await expect(
      h.resolveBlocker.resolveAssumption({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: compiled.designRevision.id,
        assumptionKey: 'sso-pkce',
        action: 'verify',
        rationale: 'Checked',
        actor: AGENT
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Rejects empty rationale
    await expect(
      h.resolveBlocker.resolveAssumption({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: compiled.designRevision.id,
        assumptionKey: 'sso-pkce',
        action: 'verify',
        rationale: '   ',
        actor: FOUNDER
      })
    ).rejects.toThrow(EpicSharedSolutionDesignValidationError);

    // Verify assumption
    const afterAssumption = await h.resolveBlocker.resolveAssumption({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: compiled.designRevision.id,
      assumptionKey: 'sso-pkce',
      action: 'verify',
      rationale: 'Verified OIDC discovery metadata supports PKCE',
      actor: FOUNDER
    });
    expect(afterAssumption.designRevision.assumptions[0].status).toBe('verified');
    expect(afterAssumption.designRevision.assumptions[0].groundedInEvidence).toBe(true);
    expect(afterAssumption.readiness.unverifiedAssumptionCount).toBe(0);
    expect(afterAssumption.readiness.openConflictCount).toBe(1);
    expect(afterAssumption.staleness.reasons).not.toContain('ENGINEERING_DECISIONS_CHANGED');

    // Accept conflict on successor revision
    const afterConflict = await h.resolveBlocker.resolveConflict({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: afterAssumption.designRevision.id,
      conflictKey: 'session-storage',
      action: 'accept',
      rationale: 'Use server-side session store for revocation support',
      actor: FOUNDER
    });
    expect(afterConflict.designRevision.architectureConflicts[0].resolutionStatus).toBe(
      'resolved-by-decision'
    );
    expect(afterConflict.readiness.openConflictCount).toBe(0);
    expect(afterConflict.readiness.blockers).toEqual([]);
    expect(afterConflict.readiness.isReadyForApproval).toBe(true);
    expect(afterConflict.staleness.isStale).toBe(false);
    expect(afterConflict.designRevision.status).toBe('READY_FOR_APPROVAL');

    // Approve now succeeds
    const approved = await h.approveDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: afterConflict.designRevision.id,
      rationale: 'All blockers verified and accepted',
      actor: FOUNDER
    });
    expect(approved.designRevision.status).toBe('APPROVED');

    // Approved revision cannot be modified
    await expect(
      h.resolveBlocker.resolveAssumption({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: h.candidate.id,
        revisionId: approved.designRevision.id,
        assumptionKey: 'sso-pkce',
        action: 'dismiss',
        rationale: 'Too late',
        actor: FOUNDER
      })
    ).rejects.toThrow(EpicSharedSolutionDesignValidationError);
  });

  it('supports accept and dismiss actions on assumptions', async () => {
    const gateway: IGenerationGateway = {
      generate: async () => ({
        text: JSON.stringify({
          rationaleSummary: 'Design with two material assumptions',
          assumptions: [
            {
              assumptionKey: 'a-accept',
              statement: 'Assumption to accept',
              materiality: 'material',
              status: 'unverified',
              rationale: 'Pending'
            },
            {
              assumptionKey: 'a-dismiss',
              statement: 'Assumption to dismiss',
              materiality: 'material',
              status: 'unverified',
              rationale: 'Pending'
            }
          ]
        }),
        model: 'test-model'
      })
    };

    const h = await setupHarness(gateway);
    const compiled = await h.compileDesign.execute({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      actor: FOUNDER
    });

    const step1 = await h.resolveBlocker.resolveAssumption({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: compiled.designRevision.id,
      assumptionKey: 'a-accept',
      action: 'accept',
      rationale: 'Accepted risk by founder',
      actor: FOUNDER
    });
    expect(step1.designRevision.assumptions[0].status).toBe('accepted-by-founder');

    const step2 = await h.resolveBlocker.resolveAssumption({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: h.candidate.id,
      revisionId: step1.designRevision.id,
      assumptionKey: 'a-dismiss',
      action: 'dismiss',
      rationale: 'Not applicable to this scope',
      actor: FOUNDER
    });
    expect(step2.designRevision.assumptions[1].status).toBe('rejected');
    expect(step2.readiness.isReadyForApproval).toBe(true);
  });
});
