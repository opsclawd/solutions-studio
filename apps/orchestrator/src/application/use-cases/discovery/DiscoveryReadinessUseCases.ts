import {
  ArchivedScopeMutationError,
  createContextManifestId,
  createDiscoverySessionId,
  createProductId,
  createProductScope,
  createRequirementRevisionId,
  createPolicyConstraintRevisionId,
  createRequirementsBaselineId,
  DomainError,
  evaluateDiscoveryReadiness,
  HumanActorRequiredForApprovalError,
  isLegacyScope,
  type AuthenticatedActor,
  type ContextManifest,
  type DesignArtifactRevision,
  type DiscoveryReadinessReport,
  type DiscoverySession,
  type DiscoveryStalenessReport,
  type InitiativeScope,
  type PolicyConstraintId,
  type PolicyConstraintRevision,
  type PolicyConstraintRevisionId,
  type RequirementId,
  type RequirementRevision,
  type RequirementRevisionId,
  type RequirementsBaseline,
  type BackgroundJob
} from '@solutions-studio/domain';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../ports/persistence/IBackgroundJobRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { DiscoverySessionNotFoundError } from '../../ports/persistence/IBackgroundJobRepository.js';
import { OperationalLogger } from '../../ports/observability/index.js';
import type { CreateRequirementsBaselineUseCase } from '../CreateRequirementsBaselineUseCase.js';
import {
  UnknownPolicyConstraintRevisionError,
  UnknownRequirementRevisionError
} from '../ReconciliationErrors.js';
import { UnknownContextManifestError } from '../product/ContextAssemblyErrors.js';
import { UnknownInitiativeError, UnknownProductError } from '../product/ProductErrors.js';
import {
  DiscoveryReadinessBlockedError,
  StaleDiscoveryReadinessError
} from '../ClarificationProposalErrors.js';
import type { CompileDiscoverySessionUseCase } from './DiscoverySessionUseCases.js';
import type { EvaluateDiscoveryStalenessUseCase } from './IterativeReconciliationUseCases.js';

export interface EvaluateDiscoveryReadinessDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly authorizationPolicy?: IAuthorizationPolicy;
}

export interface EvaluateDiscoveryReadinessInput {
  readonly productId: string;
  readonly sessionId: string;
  readonly actor?: AuthenticatedActor;
  readonly requirementRevisionIds?: readonly string[];
  readonly policyConstraintRevisionIds?: readonly string[];
  readonly contextManifestId?: string;
  readonly requireDesignArtifacts?: boolean;
}

async function resolveSessionAndScope(params: {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly productId: string;
  readonly sessionId: string;
}) {
  const productId = createProductId(params.productId);
  const product = await params.requirementsRepository.getProduct(productId);
  if (!product) {
    throw new UnknownProductError(productId);
  }

  const session = await params.jobRepository.getDiscoverySession(
    createDiscoverySessionId(params.sessionId),
    productId
  );
  if (!session || session.scope.productId !== productId || session.scope.kind !== 'initiative') {
    throw new DiscoverySessionNotFoundError(params.sessionId);
  }
  if (isLegacyScope(session.scope)) {
    throw new DiscoverySessionNotFoundError(params.sessionId);
  }

  const initiative = await params.requirementsRepository.getInitiative(
    session.scope.initiativeId,
    productId
  );
  if (!initiative) {
    throw new UnknownInitiativeError(session.scope.initiativeId, productId);
  }

  return { product, initiative, session, scope: session.scope as InitiativeScope };
}

export class EvaluateDiscoveryReadinessUseCase {
  constructor(private readonly deps: EvaluateDiscoveryReadinessDeps) {}

  async execute(input: EvaluateDiscoveryReadinessInput): Promise<DiscoveryReadinessReport> {
    const { product, initiative, session, scope } = await resolveSessionAndScope({
      requirementsRepository: this.deps.requirementsRepository,
      jobRepository: this.deps.jobRepository,
      productId: input.productId,
      sessionId: input.sessionId
    });

    const latestJob = session.latestJobId
      ? await this.deps.jobRepository.getJob(session.latestJobId, scope.productId)
      : undefined;

    const allRequirementIds = await this.deps.requirementsRepository.listRequirementIds(scope);
    const latestRequirementRevisionIdByRequirementId = new Map<
      RequirementId,
      RequirementRevisionId
    >();
    const latestRevisions: RequirementRevision[] = [];
    for (const reqId of allRequirementIds) {
      const revs = await this.deps.requirementsRepository.listRequirementRevisions(reqId, scope);
      if (revs.length > 0) {
        const latest = revs[revs.length - 1];
        latestRequirementRevisionIdByRequirementId.set(reqId, latest.id);
        latestRevisions.push(latest);
      }
    }

    let candidateRequirementRevisions: readonly RequirementRevision[];
    if (input.requirementRevisionIds && input.requirementRevisionIds.length > 0) {
      const loaded: RequirementRevision[] = [];
      for (const rawId of input.requirementRevisionIds) {
        const rev = await this.deps.requirementsRepository.getRequirementRevision(
          createRequirementRevisionId(rawId),
          scope
        );
        if (!rev) {
          throw new UnknownRequirementRevisionError(rawId);
        }
        loaded.push(rev);
      }
      candidateRequirementRevisions = loaded;
    } else {
      candidateRequirementRevisions = latestRevisions;
    }

    const allPolicyConstraintIds =
      await this.deps.requirementsRepository.listPolicyConstraintIds(scope);
    const latestPolicyConstraintRevisionIdByConstraintId = new Map<
      PolicyConstraintId,
      PolicyConstraintRevisionId
    >();
    for (const polId of allPolicyConstraintIds) {
      const revs = await this.deps.requirementsRepository.listPolicyConstraintRevisions(
        polId,
        scope
      );
      if (revs.length > 0) {
        latestPolicyConstraintRevisionIdByConstraintId.set(polId, revs[revs.length - 1].id);
      }
    }

    const candidatePolicyConstraintRevisions: PolicyConstraintRevision[] = [];
    if (input.policyConstraintRevisionIds && input.policyConstraintRevisionIds.length > 0) {
      for (const rawId of input.policyConstraintRevisionIds) {
        const polRev = await this.deps.requirementsRepository.getPolicyConstraintRevision(
          createPolicyConstraintRevisionId(rawId),
          scope
        );
        if (!polRev) {
          throw new UnknownPolicyConstraintRevisionError(rawId);
        }
        candidatePolicyConstraintRevisions.push(polRev);
      }
    }

    const [
      reconciliationRecords,
      candidateFindings,
      clarificationProposals,
      remediationPaths,
      founderDecisions,
      reconciliationRuns,
      sources,
      designArtifacts,
      existingBaselines
    ] = await Promise.all([
      this.deps.requirementsRepository.listAllReconciliationRecords(scope),
      this.deps.requirementsRepository.listCandidateFindings(scope),
      this.deps.requirementsRepository.listClarificationProposals(scope, { sessionId: session.id }),
      this.deps.requirementsRepository.listClarificationRemediationPaths(scope, {
        sessionId: session.id
      }),
      this.deps.requirementsRepository.listFounderDecisionRecords(scope, { sessionId: session.id }),
      this.deps.requirementsRepository.listDiscoveryReconciliationRuns(scope, {
        sessionId: session.id
      }),
      this.deps.requirementsRepository.listSourcesForScope(scope),
      this.deps.requirementsRepository.listDesignArtifacts(scope.productId),
      this.deps.requirementsRepository.listRequirementsBaselines(scope)
    ]);

    const sourceRevisions = [];
    for (const s of sources) {
      const revs = await this.deps.requirementsRepository.listSourceRevisions(s.id, scope);
      sourceRevisions.push(...revs);
    }

    const productScope = createProductScope(scope.productId);
    const designRevisions: DesignArtifactRevision[] = [];
    for (const da of designArtifacts) {
      const revs = await this.deps.requirementsRepository.listDesignArtifactRevisions(
        da.id,
        productScope
      );
      designRevisions.push(...revs);
    }

    let contextManifest: ContextManifest | undefined;
    const latestJobManifestRef = latestJob?.checkpoints
      .flatMap((c) => c.resultRefs)
      .find((r) => r.kind === 'context-manifest');
    const manifestId =
      input.contextManifestId !== undefined
        ? createContextManifestId(input.contextManifestId)
        : latestJobManifestRef?.id
          ? createContextManifestId(latestJobManifestRef.id)
          : (latestJob?.inputManifest.contextManifestId ?? session.contextManifestId);
    if (manifestId) {
      contextManifest = await this.deps.requirementsRepository.getContextManifest(
        manifestId,
        scope.productId
      );
      if (
        input.contextManifestId !== undefined &&
        (!contextManifest ||
          (contextManifest.scope.kind === 'initiative' &&
            contextManifest.scope.initiativeId !== scope.initiativeId))
      ) {
        throw new UnknownContextManifestError(manifestId, scope.productId);
      }
    }

    let repositorySnapshot: { readonly id: string; readonly commitSha?: string } | undefined;
    if (contextManifest?.repositorySnapshot?.snapshotId) {
      const snap = await this.deps.requirementsRepository.getRepositoryContextSnapshot(
        contextManifest.repositorySnapshot.snapshotId,
        scope.productId
      );
      if (snap) {
        repositorySnapshot = {
          id: snap.id,
          commitSha: snap.commitSha
        };
      }
    }

    const confirmedDesignObservations =
      latestJob?.inputManifest.compilationConfig?.confirmedDesignObservations ?? [];
    const requireDesignArtifacts =
      input.requireDesignArtifacts ??
      latestJob?.inputManifest.compilationConfig?.requireDesignArtifacts ??
      false;

    let actorContext:
      | {
          readonly actorId: AuthenticatedActor['id'];
          readonly actorType: AuthenticatedActor['actorType'];
          readonly hasBaselineCreateCapability: boolean;
        }
      | undefined;

    if (input.actor) {
      let hasBaselineCreateCapability = true;
      if (this.deps.authorizationPolicy) {
        try {
          this.deps.authorizationPolicy.authorize(input.actor, 'baseline:create');
        } catch {
          hasBaselineCreateCapability = false;
        }
      }
      actorContext = {
        actorId: input.actor.id,
        actorType: input.actor.actorType,
        hasBaselineCreateCapability
      };
    }

    return evaluateDiscoveryReadiness({
      ...(actorContext ? { actor: actorContext } : {}),
      product,
      initiative,
      session,
      latestJob,
      candidateRequirementRevisions,
      latestRequirementRevisionIdByRequirementId,
      candidatePolicyConstraintRevisions,
      latestPolicyConstraintRevisionIdByConstraintId,
      reconciliationRecords,
      candidateFindings,
      clarificationProposals,
      remediationPaths,
      founderDecisions,
      reconciliationRuns,
      contextManifest,
      sources,
      sourceRevisions,
      designArtifacts,
      designRevisions,
      confirmedDesignObservations,
      requireDesignArtifacts,
      existingBaselines,
      repositorySnapshot
    });
  }
}

export interface FreezeDiscoveryBaselineDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly evaluateDiscoveryReadinessUseCase: EvaluateDiscoveryReadinessUseCase;
  readonly createRequirementsBaselineUseCase: CreateRequirementsBaselineUseCase;
  readonly evaluateDiscoveryStalenessUseCase: EvaluateDiscoveryStalenessUseCase;
  readonly authorizationPolicy?: IAuthorizationPolicy;
}

export interface FreezeDiscoveryBaselineInput {
  readonly productId: string;
  readonly sessionId: string;
  readonly actor: AuthenticatedActor;
  readonly id?: string;
  readonly requirementRevisions?: readonly string[];
  readonly policyConstraintRevisions?: readonly string[];
  readonly supersedesBaselineId?: string;
  readonly supersessionRationale?: string;
  readonly expectedReadinessDigest: string;
  readonly confirmExactBaselineInput: true;
  readonly contextManifestId?: string;
}

export class FreezeDiscoveryBaselineUseCase {
  constructor(private readonly deps: FreezeDiscoveryBaselineDeps) {}

  async execute(input: FreezeDiscoveryBaselineInput): Promise<{
    readonly baseline: RequirementsBaseline;
    readonly readiness: DiscoveryReadinessReport;
    readonly staleArtifacts: DiscoveryStalenessReport;
  }> {
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Freezing a discovery baseline requires an authenticated human actor, received '${input.actor.actorType}'`
      );
    }

    if (this.deps.authorizationPolicy) {
      this.deps.authorizationPolicy.authorize(input.actor, 'baseline:create');
    }

    if (input.confirmExactBaselineInput !== true) {
      throw new DomainError('Explicit human confirmation of exact baseline input is required.');
    }

    const { product, initiative, session, scope } = await resolveSessionAndScope({
      requirementsRepository: this.deps.requirementsRepository,
      jobRepository: this.deps.jobRepository,
      productId: input.productId,
      sessionId: input.sessionId
    });

    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', product.id, 'baseline:create');
    }
    if (initiative.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('initiative', initiative.id, 'baseline:create');
    }

    let requirementRevisionIds: readonly string[];
    if (input.requirementRevisions && input.requirementRevisions.length > 0) {
      requirementRevisionIds = input.requirementRevisions;
    } else {
      const allReqIds = await this.deps.requirementsRepository.listRequirementIds(scope);
      const latestIds: string[] = [];
      for (const reqId of allReqIds) {
        const revs = await this.deps.requirementsRepository.listRequirementRevisions(reqId, scope);
        if (revs.length > 0) {
          latestIds.push(revs[revs.length - 1].id);
        }
      }
      requirementRevisionIds = latestIds;
    }

    const readiness = await this.deps.evaluateDiscoveryReadinessUseCase.execute({
      productId: input.productId,
      sessionId: input.sessionId,
      actor: input.actor,
      requirementRevisionIds,
      policyConstraintRevisionIds: input.policyConstraintRevisions,
      contextManifestId: input.contextManifestId
    });

    if (readiness.readinessInputDigest !== input.expectedReadinessDigest) {
      throw new StaleDiscoveryReadinessError(
        input.expectedReadinessDigest,
        readiness.readinessInputDigest
      );
    }

    if (!readiness.isReady) {
      throw new DiscoveryReadinessBlockedError(readiness.readinessInputDigest, readiness.blockers);
    }

    const existingBaselines =
      await this.deps.requirementsRepository.listRequirementsBaselines(scope);
    const sortedBaselines = [...existingBaselines].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const latestBaseline = sortedBaselines[0];

    let supersedesBaselineId = input.supersedesBaselineId;
    const supersessionRationale = input.supersessionRationale?.trim();

    if (latestBaseline) {
      if (!supersedesBaselineId) {
        supersedesBaselineId = latestBaseline.id;
      }
      if (!supersessionRationale) {
        throw new DomainError(
          `A non-empty supersessionRationale is required when superseding existing baseline '${supersedesBaselineId}'.`
        );
      }
    }

    const baseline = await this.deps.createRequirementsBaselineUseCase.create({
      id: input.id ? createRequirementsBaselineId(input.id) : undefined,
      requirementRevisionIds,
      policyConstraintRevisionIds: input.policyConstraintRevisions,
      createdBy: input.actor.id,
      scope,
      ...(supersedesBaselineId
        ? {
            supersedesBaselineId,
            supersessionRationale
          }
        : {}),
      contextManifestId: readiness.inputReferences.contextManifestId ?? undefined,
      contextManifestHash: readiness.inputReferences.contextManifestHash,
      pinnedDesignRevisions: readiness.inputReferences.pinnedDesignRevisions,
      sessionId: session.id
    });

    const staleArtifacts = await this.deps.evaluateDiscoveryStalenessUseCase.execute({
      productId: scope.productId,
      sessionId: session.id
    });

    OperationalLogger.log('command.executed', {
      command: 'freeze_discovery_baseline',
      productId: scope.productId,
      initiativeId: scope.initiativeId,
      sessionId: session.id,
      baselineId: baseline.id,
      supersedesBaselineId,
      readinessInputDigest: readiness.readinessInputDigest,
      actorId: input.actor.id
    });

    return { baseline, readiness, staleArtifacts };
  }
}

export interface ReopenDiscoveryScopeDeps {
  readonly requirementsRepository: IRequirementsRepository;
  readonly jobRepository: IBackgroundJobRepository;
  readonly compileDiscoverySessionUseCase: CompileDiscoverySessionUseCase;
  readonly authorizationPolicy?: IAuthorizationPolicy;
}

export interface ReopenDiscoveryScopeInput {
  readonly productId: string;
  readonly sessionId: string;
  readonly actor: AuthenticatedActor;
  readonly featureIntent?: string;
  readonly featureIntentSummary?: string;
  readonly rationale: string;
  readonly contextManifestId?: string;
  readonly productDesignSystemRevisionId?: string;
  readonly initiativeDesignPackageRevisionId?: string;
  readonly requireDesignArtifacts?: boolean;
  readonly confirmedDesignObservations?: readonly {
    readonly observationId: string;
    readonly designArtifactId: string;
    readonly designRevisionId: string;
    readonly screenId: string;
    readonly regionRef?: string;
    readonly observedElement: string;
    readonly behavioralNote?: string;
  }[];
  readonly pauseForDecisions?: boolean;
  readonly idempotencyKey?: string;
}

export class ReopenDiscoveryScopeUseCase {
  constructor(private readonly deps: ReopenDiscoveryScopeDeps) {}

  async execute(input: ReopenDiscoveryScopeInput): Promise<{
    readonly session: DiscoverySession;
    readonly job: BackgroundJob;
    readonly previousBaselineId?: string;
    readonly idempotentReplay: boolean;
  }> {
    if (input.actor.actorType !== 'human') {
      throw new HumanActorRequiredForApprovalError(
        `Reopening discovery scope requires an authenticated human actor, received '${input.actor.actorType}'`
      );
    }

    if (this.deps.authorizationPolicy) {
      this.deps.authorizationPolicy.authorize(input.actor, 'product:manage');
    }

    const { product, initiative, session, scope } = await resolveSessionAndScope({
      requirementsRepository: this.deps.requirementsRepository,
      jobRepository: this.deps.jobRepository,
      productId: input.productId,
      sessionId: input.sessionId
    });

    if (product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', product.id, 'reopen discovery scope');
    }
    if (initiative.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('initiative', initiative.id, 'reopen discovery scope');
    }

    const existingBaselines =
      await this.deps.requirementsRepository.listRequirementsBaselines(scope);
    const sortedBaselines = [...existingBaselines].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const previousBaselineId = sortedBaselines[0]?.id;

    const compiled = await this.deps.compileDiscoverySessionUseCase.execute({
      productId: input.productId,
      sessionId: session.id,
      featureIntent: input.featureIntent,
      featureIntentSummary: input.featureIntentSummary,
      contextManifestId: input.contextManifestId,
      productDesignSystemRevisionId: input.productDesignSystemRevisionId,
      initiativeDesignPackageRevisionId: input.initiativeDesignPackageRevisionId,
      requireDesignArtifacts: input.requireDesignArtifacts,
      confirmedDesignObservations: input.confirmedDesignObservations,
      pauseForDecisions: input.pauseForDecisions,
      idempotencyKey: input.idempotencyKey,
      actor: input.actor
    });

    if (!compiled.idempotentReplay) {
      OperationalLogger.log('command.executed', {
        command: 'reopen_discovery_scope',
        productId: scope.productId,
        initiativeId: scope.initiativeId,
        sessionId: compiled.session.id,
        jobId: compiled.job.id,
        previousBaselineId,
        rationale: input.rationale,
        actorId: input.actor.id
      });
    }

    return {
      session: compiled.session,
      job: compiled.job,
      ...(previousBaselineId ? { previousBaselineId } : {}),
      idempotentReplay: compiled.idempotentReplay
    };
  }
}
