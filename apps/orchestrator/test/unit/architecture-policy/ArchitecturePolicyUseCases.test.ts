import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createAuthenticatedActor,
  createInitiative,
  createInitiativeId,
  createInstant,
  createProduct,
  createProductId,
  createRegisteredRepository,
  createRepositoryContextSnapshot,
  createRegisteredRepositoryId,
  HumanActorRequiredForApprovalError,
  IdempotencyConflictError,
  CrossScopeOwnershipError
} from '@solutions-studio/domain';
import { DefaultAuthorizationPolicy } from '../../../src/infrastructure/identity/DefaultAuthorizationPolicy.js';
import { ForbiddenError } from '../../../src/application/ports/identity/index.js';
import { FilesystemArchitecturePolicyRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemArchitecturePolicyRepository.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import {
  ApproveArchitecturePolicyExceptionUseCase,
  ApproveArchitecturePolicyRevisionUseCase,
  ArchiveArchitecturePolicyUseCase,
  CreateArchitecturePolicyExceptionUseCase,
  CreateArchitecturePolicyRevisionUseCase,
  CreateArchitecturePolicyUseCase,
  GetArchitecturePolicyUseCase,
  ListArchitecturePoliciesUseCase,
  ProposePreserveExistingArchitecturePolicyUseCase,
  RaiseArchitecturePolicyDecisionProposalUseCase,
  ResolveArchitecturePolicyDecisionUseCase,
  ResolveEffectiveArchitecturePolicyUseCase,
  RevokeArchitecturePolicyExceptionUseCase
} from '../../../src/application/use-cases/architecture-policy/index.js';
import { computeArchitecturePolicyReadinessState } from '../../../src/application/use-cases/epic-compilation/resolveEpicCompilationInputs.js';
import {
  AssembleProductContextUseCase,
  GetContextManifestUseCase
} from '../../../src/application/use-cases/product/ContextAssemblyUseCases.js';

describe('ArchitecturePolicyUseCases (unit)', () => {
  let tmpDir: string;
  let reqRepo: FilesystemRequirementsRepository;
  let policyRepo: FilesystemArchitecturePolicyRepository;
  const authz = new DefaultAuthorizationPolicy();

  const founder = createAuthenticatedActor({
    id: 'founder-1',
    name: 'Founder Alice',
    actorType: 'human',
    capabilities: ['product:manage', 'policy-constraint:author', 'candidate:approve']
  });
  const agent = createAuthenticatedActor({
    id: 'agent-1',
    name: 'Agent Planner',
    actorType: 'agent',
    capabilities: ['product:manage', 'policy-constraint:author']
  });
  const viewer = createAuthenticatedActor({
    id: 'viewer-1',
    name: 'Viewer Bob',
    actorType: 'human',
    capabilities: ['product:manage']
  });

  const productId = createProductId('prod-ap-1');
  const otherProductId = createProductId('prod-ap-2');
  const initId = createInitiativeId('init-ap-1');
  const repoId = createRegisteredRepositoryId('repo-ap-1');
  const now = createInstant('2026-06-01T12:00:00.000Z');

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'arch-pol-uc-'));
    reqRepo = new FilesystemRequirementsRepository({ baseDir: tmpDir });
    policyRepo = new FilesystemArchitecturePolicyRepository(tmpDir);

    await reqRepo.saveProduct(
      createProduct({
        id: productId,
        slug: 'prod-ap-1',
        name: 'Product One',
        createdBy: founder.id,
        createdAt: now
      })
    );
    await reqRepo.saveProduct(
      createProduct({
        id: otherProductId,
        slug: 'prod-ap-2',
        name: 'Product Two',
        createdBy: founder.id,
        createdAt: now
      })
    );
    await reqRepo.saveInitiative(
      createInitiative({
        id: initId,
        productId,
        slug: 'init-ap-1',
        name: 'Initiative One',
        createdBy: founder.id,
        createdAt: now
      })
    );
    await reqRepo.saveRegisteredRepository(
      createRegisteredRepository({
        id: repoId,
        productId,
        provider: 'github',
        repositorySlug: 'acme/repo-one',
        defaultBranch: 'main',
        registeredBy: founder.id,
        registeredAt: now
      })
    );
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('supports create, idempotency, customize, human-only approval, supersession, scoped exceptions, and archive', async () => {
    const deps = {
      architecturePolicyRepo: policyRepo,
      requirementsRepo: reqRepo,
      authorizer: authz
    };
    const createUc = new CreateArchitecturePolicyUseCase(deps);
    const createRevUc = new CreateArchitecturePolicyRevisionUseCase(deps);
    const approveRevUc = new ApproveArchitecturePolicyRevisionUseCase(deps);
    const createExcUc = new CreateArchitecturePolicyExceptionUseCase(deps);
    const approveExcUc = new ApproveArchitecturePolicyExceptionUseCase(deps);
    const revokeExcUc = new RevokeArchitecturePolicyExceptionUseCase(deps);
    const resolveUc = new ResolveEffectiveArchitecturePolicyUseCase(deps);
    const archiveUc = new ArchiveArchitecturePolicyUseCase(deps);
    const getUc = new GetArchitecturePolicyUseCase(deps);
    const listUc = new ListArchitecturePoliciesUseCase(deps);

    // Unauthorized viewer cannot create
    await expect(
      createUc.execute({
        productId,
        slug: 'core-arch',
        name: 'Core Arch',
        profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
        actor: viewer
      })
    ).rejects.toThrow(ForbiddenError);

    // Idempotent create
    const c1 = await createUc.execute({
      productId,
      slug: 'core-arch',
      name: 'Core Arch',
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      actor: founder,
      idempotencyKey: 'idem-create-1'
    });
    expect(c1.replayed).toBe(false);

    const c1Replay = await createUc.execute({
      productId,
      slug: 'core-arch',
      name: 'Core Arch',
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      actor: founder,
      idempotencyKey: 'idem-create-1'
    });
    expect(c1Replay.replayed).toBe(true);
    expect(c1Replay.policy.id).toBe(c1.policy.id);

    await expect(
      createUc.execute({
        productId,
        slug: 'different-slug',
        name: 'Core Arch',
        profileKind: 'lightweight-layered',
        actor: founder,
        idempotencyKey: 'idem-create-1'
      })
    ).rejects.toThrow(IdempotencyConflictError);

    // Agent cannot approve
    await expect(
      approveRevUc.execute({
        productId,
        policyId: c1.policy.id,
        revisionId: c1.revision.id,
        rationale: 'Agent try',
        actor: agent
      })
    ).rejects.toThrow(HumanActorRequiredForApprovalError);

    // Before approval, effective resolution is missing-approval
    const beforeApprove = await resolveUc.execute({ productId, actor: viewer });
    expect(beforeApprove.status).toBe('missing-approval');

    // Founder approves v1
    const a1 = await approveRevUc.execute({
      productId,
      policyId: c1.policy.id,
      revisionId: c1.revision.id,
      rationale: 'Approved v1',
      actor: founder,
      idempotencyKey: 'idem-app-1'
    });
    expect(a1.revision.status).toBe('APPROVED');

    // Scoped repository exception
    const excDraft = await createExcUc.execute({
      productId,
      policyId: c1.policy.id,
      scopeKind: 'repository',
      repositoryId: repoId,
      overrides: [
        {
          ruleKey: 'domain.purity',
          overrideKind: 'relax-rule',
          statement: 'Allow date-fns in domain',
          rationale: 'Pragmatic utility',
          materiality: 'advisory'
        }
      ],
      applicabilityNotes: 'Repo one only',
      rationale: 'Existing date helper',
      actor: founder
    });
    const excApproved = await approveExcUc.execute({
      productId,
      policyId: c1.policy.id,
      exceptionId: excDraft.exception.id,
      rationale: 'Approved repo exception',
      actor: founder
    });
    expect(excApproved.exception.status).toBe('APPROVED');

    const resolved1 = await resolveUc.execute({
      productId,
      repositoryId: repoId,
      targetMode: 'greenfield',
      actor: viewer
    });
    expect(resolved1.status).toBe('resolved');
    expect(resolved1.appliedExceptions).toHaveLength(1);

    // Context assembly pins architecturePolicy and detects staleness after supersession
    const assembleCtxUc = new AssembleProductContextUseCase(reqRepo, undefined, policyRepo);
    const getCtxUc = new GetContextManifestUseCase(reqRepo, policyRepo);
    const assembled = await assembleCtxUc.execute({
      productId,
      actorId: founder.id,
      persist: true,
      request: {
        initiativeId: initId,
        operationType: 'epic-compilation',
        requireDesignArtifacts: false,
        requireRepositorySnapshot: false,
        relevanceMode: 'deterministic'
      }
    });
    expect(assembled.manifest.architecturePolicy?.policyRevisionId).toBe(a1.revision.id);
    expect(assembled.staleness.isStale).toBe(false);

    // Create & approve v2 -> supersedes v1
    const r2 = await createRevUc.execute({
      productId,
      policyId: c1.policy.id,
      specification: {
        ...a1.revision.specification,
        explicitNonGoals: ['No microservices in v2']
      },
      rationale: 'Update non-goals',
      actor: founder
    });
    const a2 = await approveRevUc.execute({
      productId,
      policyId: c1.policy.id,
      revisionId: r2.revision.id,
      rationale: 'Approved v2',
      actor: founder
    });
    expect(a2.revision.revisionNumber).toBe(2);

    const fetchedCtx = await getCtxUc.execute({
      productId,
      manifestId: assembled.manifest.id
    });
    expect(fetchedCtx.staleness.isStale).toBe(true);
    expect(fetchedCtx.staleness.architecturePolicyStaleness?.isStale).toBe(true);

    // Cross-product isolation check
    await expect(
      getUc.execute({ productId: otherProductId, policyId: c1.policy.id, actor: viewer })
    ).rejects.toThrow();

    // Cross-product repository rejection
    await expect(
      createExcUc.execute({
        productId,
        policyId: c1.policy.id,
        scopeKind: 'repository',
        repositoryId: 'repo-other-prod',
        overrides: [
          {
            ruleKey: 'domain.purity',
            overrideKind: 'relax-rule',
            statement: 'Relax',
            rationale: 'Reason',
            materiality: 'advisory'
          }
        ],
        applicabilityNotes: 'Cross prod',
        rationale: 'Cross prod',
        actor: founder
      })
    ).rejects.toThrow(CrossScopeOwnershipError);

    await revokeExcUc.execute({
      productId,
      policyId: c1.policy.id,
      exceptionId: excApproved.exception.id,
      rationale: 'Revoked',
      actor: founder
    });

    await archiveUc.execute({
      productId,
      policyId: c1.policy.id,
      rationale: 'Archived after lifecycle',
      actor: founder
    });

    const detail = await getUc.execute({
      productId,
      policyId: c1.policy.id,
      actor: viewer
    });
    expect(detail.policy.lifecycleState).toBe('ARCHIVED');
    expect(detail.revisions).toHaveLength(2);
    const listRes = await listUc.execute({ productId, includeArchived: true, actor: viewer });
    expect(listRes.policies).toHaveLength(1);
    expect(listRes.activePolicy).toBeUndefined();
  });

  it('proposes grounded preserve-existing policy and resolves decision proposals in product & session-less initiative scopes', async () => {
    const snapshot = createRepositoryContextSnapshot({
      id: 'snap-uc-1',
      productId,
      repositoryId: repoId,
      provider: 'github',
      repositorySlug: 'acme/repo-one',
      branch: 'main',
      commitSha: '2'.repeat(40),
      sequenceNumber: 1,
      capturedBy: founder.id,
      capturedAt: now,
      manifestDigest: 'c'.repeat(64),
      manifest: {
        commitSha: '2'.repeat(40),
        selectionPolicyVersion: '1.0',
        treeEntryCount: 1,
        treeTruncated: false,
        omittedSecretPathCount: 0,
        collectedFiles: [
          {
            path: 'src/app.ts',
            blobSha: 'b'.repeat(40),
            category: 'source',
            contentHash: 'd'.repeat(64),
            byteCount: 100,
            lineCount: 8,
            untrusted: true
          }
        ],
        omissions: [],
        totalBytesRead: 100,
        bounds: {
          maxTreeEntries: 1000,
          maxFiles: 50,
          maxFileBytes: 10000,
          maxTotalBytes: 100000,
          maxTrackerItems: 50
        },
        completeness: 'complete',
        mutableMetadata: {
          capturedAt: now,
          issues: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: 'e'.repeat(64),
            capturedAt: now,
            items: []
          },
          pullRequests: {
            available: true,
            itemCount: 0,
            truncated: false,
            snapshotHash: 'f'.repeat(64),
            capturedAt: now,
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
    await reqRepo.saveRepositoryContextSnapshot(snapshot);

    const deps = {
      architecturePolicyRepo: policyRepo,
      requirementsRepo: reqRepo,
      authorizer: authz
    };
    const proposeUc = new ProposePreserveExistingArchitecturePolicyUseCase(deps);
    const raiseUc = new RaiseArchitecturePolicyDecisionProposalUseCase(deps);
    const resolveDecisionUc = new ResolveArchitecturePolicyDecisionUseCase(deps);

    const proposed = await proposeUc.execute({
      productId,
      repositoryId: repoId,
      actor: agent
    });
    expect(proposed.revision.status).toBe('DRAFT');
    expect(proposed.revision.profileKind).toBe('preserve-existing');
    expect(proposed.observedEvidence.repositorySnapshotId).toBe(snapshot.id);

    const proposal = await raiseUc.execute({
      productId,
      initiativeId: initId,
      policyId: proposed.policy.id,
      policyRevisionId: proposed.revision.id,
      policyDigest: proposed.revision.policyDigest,
      repositoryId: repoId,
      repositorySnapshotId: snapshot.id,
      affectedScopeSummary: 'Brownfield repo policy alignment',
      question: 'Preserve existing conventions or migrate?',
      whyMaterial: 'Affects epic compilation foundation',
      alternatives: [
        {
          id: 'preserve',
          label: 'Preserve Existing',
          description: 'Adopt grounded preserve-existing policy',
          tradeoffs: ['Zero migration risk'],
          isEngineeringDefault: true
        },
        {
          id: 'migrate',
          label: 'Migrate',
          description: 'Adopt clean architecture',
          tradeoffs: ['Requires refactor']
        }
      ],
      recommendedAlternativeId: 'preserve',
      recommendationRationale: 'Avoids unapproved rewrite',
      recommendationTradeoffs: ['Zero migration risk'],
      evidence: [
        {
          kind: 'architecture-policy-revision',
          refId: proposed.revision.id,
          digest: proposed.revision.policyDigest,
          summary: 'Grounded preserve-existing draft'
        }
      ],
      establishedFacts: [
        {
          statement: 'Repository snapshot captured existing structure',
          architecturePolicyEvidence: [
            {
              kind: 'repository-snapshot',
              refId: snapshot.id,
              digest: snapshot.manifestDigest,
              summary: 'Observed repo conventions'
            }
          ]
        }
      ],
      actor: agent
    });

    const resolved = await resolveDecisionUc.execute({
      productId,
      proposalId: proposal.id,
      action: 'modify',
      modifiedDecisionContent: 'Preserve existing module layout for phase 1',
      rationale: 'Founder confirmed incremental evolution',
      expectedVersion: proposal.version,
      expectedInputDigest: proposal.inputDigest,
      actor: founder,
      idempotencyKey: 'resolve-decision-1'
    });
    expect(resolved.proposal.status).toBe('ANSWERED');
    expect(resolved.decision.action).toBe('modify');
    expect(resolved.decision.founderEvidenceSourceRevisionId).toBeDefined();
    expect(resolved.replayed).toBe(false);

    // Idempotent retry on resolveDecisionProposal
    const resolvedRetry = await resolveDecisionUc.execute({
      productId,
      proposalId: proposal.id,
      action: 'modify',
      modifiedDecisionContent: 'Preserve existing module layout for phase 1',
      rationale: 'Founder confirmed incremental evolution',
      expectedVersion: proposal.version,
      expectedInputDigest: proposal.inputDigest,
      actor: founder,
      idempotencyKey: 'resolve-decision-1'
    });
    expect(resolvedRetry.replayed).toBe(true);
    expect(resolvedRetry.decision.id).toBe(resolved.decision.id);
  });

  it('supports idempotent retries across all state-transition mutations and revision creation without derived digest drift', async () => {
    const deps = {
      architecturePolicyRepo: policyRepo,
      requirementsRepo: reqRepo,
      authorizer: authz
    };

    const createPolicyUc = new CreateArchitecturePolicyUseCase(deps);
    const createRevUc = new CreateArchitecturePolicyRevisionUseCase(deps);
    const approveRevUc = new ApproveArchitecturePolicyRevisionUseCase(deps);
    const createExcUc = new CreateArchitecturePolicyExceptionUseCase(deps);
    const approveExcUc = new ApproveArchitecturePolicyExceptionUseCase(deps);
    const revokeExcUc = new RevokeArchitecturePolicyExceptionUseCase(deps);
    const archiveUc = new ArchiveArchitecturePolicyUseCase(deps);

    const c1 = await createPolicyUc.execute({
      productId,
      slug: 'idem-pol',
      name: 'Idem Policy',
      profileKind: 'lightweight-layered',
      actor: founder,
      idempotencyKey: 'k-create-pol'
    });
    const c2 = await createPolicyUc.execute({
      productId,
      slug: 'idem-pol',
      name: 'Idem Policy',
      profileKind: 'lightweight-layered',
      actor: founder,
      idempotencyKey: 'k-create-pol'
    });
    expect(c2.replayed).toBe(true);
    expect(c2.policy.id).toBe(c1.policy.id);

    const a1 = await approveRevUc.execute({
      productId,
      policyId: c1.policy.id,
      revisionId: c1.revision.id,
      rationale: 'Approve v1',
      actor: founder,
      idempotencyKey: 'k-approve-v1'
    });
    const a2 = await approveRevUc.execute({
      productId,
      policyId: c1.policy.id,
      revisionId: c1.revision.id,
      rationale: 'Approve v1',
      actor: founder,
      idempotencyKey: 'k-approve-v1'
    });
    expect(a2.replayed).toBe(true);
    expect(a2.revision.id).toBe(a1.revision.id);

    // Create revision without explicit supersedesRevisionId (derived latestRev advances after first call)
    const r1 = await createRevUc.execute({
      productId,
      policyId: c1.policy.id,
      specification: c1.revision.specification,
      rationale: 'Draft v2',
      actor: founder,
      idempotencyKey: 'k-rev-2'
    });
    const r2 = await createRevUc.execute({
      productId,
      policyId: c1.policy.id,
      specification: c1.revision.specification,
      rationale: 'Draft v2',
      actor: founder,
      idempotencyKey: 'k-rev-2'
    });
    expect(r2.replayed).toBe(true);
    expect(r2.revision.id).toBe(r1.revision.id);

    // Exception create -> approve -> revoke idempotent retries
    const e1 = await createExcUc.execute({
      productId,
      policyId: c1.policy.id,
      scopeKind: 'repository',
      repositoryId: repoId,
      overrides: [
        {
          ruleKey: 'layer-boundaries',
          overrideKind: 'relax-rule',
          statement: 'Allow thin adapter',
          rationale: 'Migration',
          materiality: 'advisory'
        }
      ],
      applicabilityNotes: 'Repo',
      rationale: 'Exc',
      actor: founder,
      idempotencyKey: 'k-exc-create'
    });
    const e2 = await createExcUc.execute({
      productId,
      policyId: c1.policy.id,
      scopeKind: 'repository',
      repositoryId: repoId,
      overrides: [
        {
          ruleKey: 'layer-boundaries',
          overrideKind: 'relax-rule',
          statement: 'Allow thin adapter',
          rationale: 'Migration',
          materiality: 'advisory'
        }
      ],
      applicabilityNotes: 'Repo',
      rationale: 'Exc',
      actor: founder,
      idempotencyKey: 'k-exc-create'
    });
    expect(e2.replayed).toBe(true);
    expect(e2.exception.id).toBe(e1.exception.id);

    const ea1 = await approveExcUc.execute({
      productId,
      policyId: c1.policy.id,
      exceptionId: e1.exception.id,
      rationale: 'Approve exc',
      actor: founder,
      idempotencyKey: 'k-exc-approve'
    });
    const ea2 = await approveExcUc.execute({
      productId,
      policyId: c1.policy.id,
      exceptionId: e1.exception.id,
      rationale: 'Approve exc',
      actor: founder,
      idempotencyKey: 'k-exc-approve'
    });
    expect(ea2.replayed).toBe(true);
    expect(ea2.exception.id).toBe(ea1.exception.id);

    const er1 = await revokeExcUc.execute({
      productId,
      policyId: c1.policy.id,
      exceptionId: e1.exception.id,
      rationale: 'Revoke exc',
      actor: founder,
      idempotencyKey: 'k-exc-revoke'
    });
    const er2 = await revokeExcUc.execute({
      productId,
      policyId: c1.policy.id,
      exceptionId: e1.exception.id,
      rationale: 'Revoke exc',
      actor: founder,
      idempotencyKey: 'k-exc-revoke'
    });
    expect(er2.replayed).toBe(true);
    expect(er2.exception.id).toBe(er1.exception.id);
    expect(er2.exception.status).toBe('REVOKED');

    const ar1 = await archiveUc.execute({
      productId,
      policyId: c1.policy.id,
      rationale: 'Archive policy',
      actor: founder,
      idempotencyKey: 'k-archive'
    });
    const ar2 = await archiveUc.execute({
      productId,
      policyId: c1.policy.id,
      rationale: 'Archive policy',
      actor: founder,
      idempotencyKey: 'k-archive'
    });
    expect(ar2.replayed).toBe(true);
    expect(ar2.policy.id).toBe(ar1.policy.id);
    expect(ar2.policy.lifecycleState).toBe('ARCHIVED');
  });

  it('flags candidate readiness stale when an approved policy exists but pinnedRef is missing', async () => {
    const deps = {
      architecturePolicyRepo: policyRepo,
      requirementsRepo: reqRepo,
      authorizer: authz
    };

    const created = await new CreateArchitecturePolicyUseCase(deps).execute({
      productId,
      slug: 'ready-pol',
      name: 'Ready Policy',
      profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
      actor: founder
    });
    await new ApproveArchitecturePolicyRevisionUseCase(deps).execute({
      productId,
      policyId: created.policy.id,
      revisionId: created.revision.id,
      rationale: 'Approve',
      actor: founder
    });

    const state = await computeArchitecturePolicyReadinessState({
      architecturePolicyRepo: policyRepo,
      productId,
      initiativeId: initId,
      target: {
        mode: 'greenfield-planning-only',
        targetStatus: 'prospective-unseeded',
        prospectiveRepositorySlug: 'app-repo'
      },
      pinnedRef: undefined,
      now
    });

    expect(state.hasApprovedPolicy).toBe(true);
    expect(state.isStale).toBe(true);
    expect(state.staleReasons?.[0]).toContain(
      'does not pin the active approved architecture policy'
    );
  });
});
