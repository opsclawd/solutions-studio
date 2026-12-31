import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ActiveEpicCompilationJobExistsError,
  applySelectiveInvalidationToCandidate,
  computeCandidateDigest,
  createEpicCompilationInputManifest,
  createEpicCompilationStageOutputId,
  EpicArchitectureFoundationApprovalBlockedError,
  EpicArchitectureFoundationNotFoundError,
  EpicBehavioralSpecApprovalBlockedError,
  EpicBehavioralSpecNotFoundError,
  EpicCompilationCandidateNotFoundError,
  EpicSharedSolutionDesignApprovalBlockedError,
  EpicSharedSolutionDesignNotFoundError,
  EpicVisualIntentContractApprovalBlockedError,
  EpicVisualIntentContractNotFoundError,
  EpicConditionalArtifactPlanApprovalBlockedError,
  EpicConditionalArtifactPlanNotFoundError,
  EpicStorySetApprovalBlockedError,
  EpicStorySetNotFoundError,
  EpicStorySetValidationError,
  EpicIndependentReviewNotFoundError,
  EpicCandidateApprovalConflictError,
  EpicCandidateApprovalNotFoundError,
  IdempotencyConflictError,
  isActiveEpicCompilationLifecycleStatus,
  resolveCompiledLifecycleStatus,
  StaleJobAttemptError,
  type BackgroundJobId,
  type ConfirmedDesignObservation,
  type EpicArchitectureFoundationRevision,
  type EpicArchitectureFoundationRevisionId,
  type EpicBehavioralSpecRevision,
  type EpicBehavioralSpecRevisionId,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicCompilationLifecycleStatus,
  type EpicCompilationReadinessReport,
  type EpicCompilationStageKey,
  type EpicCompilationStageOutputRecord,
  type EpicExportRun,
  type EpicExportRunId,
  type SdlcBatchManifestId,
  type SdlcBatchManifestRecord,
  type EpicDesignBriefRevision,
  type EpicDesignBriefRevisionId,
  type EpicSharedSolutionDesignRevision,
  type EpicSharedSolutionDesignRevisionId,
  type EpicVisualIntentContractRevision,
  type EpicVisualIntentContractRevisionId,
  type EpicConditionalArtifactPlanRevision,
  type EpicConditionalArtifactPlanRevisionId,
  type EpicStorySetRevision,
  type EpicStorySetRevisionId,
  type EpicIndependentReview,
  type EpicIndependentReviewId,
  type EpicAcceptanceContractRevision,
  type EpicAcceptanceContractRevisionId,
  type EpicCandidateApprovalRecord,
  type ApprovedSourceDisclosureExcerpt,
  type EpicHandoffPackageId,
  type EpicHandoffPackageRecord,
  type ExternalDesignAssetLocator,
  type GreenfieldSeedEvidence,
  type InitiativeId,
  type Instant,
  type JobAttemptId,
  type ProductId,
  type RegisteredRepositoryId,
  type RequirementsBaselineId,
  type VisualInspectionRecord,
  type VisualInspectionRecordId,
  type VisualTransmissionConsent,
  type VisualTransmissionConsentId
} from '@solutions-studio/domain';
import {
  BackgroundJobNotFoundError,
  type IBackgroundJobRepository
} from '../../../application/ports/persistence/IBackgroundJobRepository.js';
import type {
  ApplyEpicRefreshAndInvalidationAtomicInput,
  ApplyEpicRefreshAndInvalidationAtomicResult,
  CommitEpicStageOutputFencedInput,
  CompleteEpicCandidateFencedInput,
  CreateEpicCompilationCandidateAndJobInput,
  CreateEpicCompilationCandidateAndJobResult,
  FailEpicCandidateFencedInput,
  IEpicCompilationRepository,
  TransitionEpicCandidateWaitingFencedInput
} from '../../../application/ports/persistence/IEpicCompilationRepository.js';

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

async function readJson<T>(filePath: string): Promise<T | undefined> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw err;
  }
}

async function writeJsonAtomic(filePath: string, value: unknown): Promise<void> {
  await ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.tmp-${process.pid}-${crypto.randomUUID()}`;
  await fs.writeFile(tmpPath, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

export class FilesystemEpicCompilationRepository implements IEpicCompilationRepository {
  private readonly candidatesDir: string;
  private readonly outputsDir: string;
  private readonly behavioralSpecsDir: string;
  private readonly architectureFoundationsDir: string;
  private readonly sharedSolutionDesignsDir: string;
  private readonly seedEvidenceDir: string;
  private readonly independentReviewsDir: string;
  private readonly acceptanceContractsDir: string;
  private readonly candidateApprovalsDir: string;
  private mutex: Promise<void> = Promise.resolve();

  constructor(
    baseDir: string,
    private readonly jobRepo: IBackgroundJobRepository
  ) {
    this.candidatesDir = path.join(baseDir, 'epic-compilation', 'candidates');
    this.outputsDir = path.join(baseDir, 'epic-compilation', 'stage-outputs');
    this.behavioralSpecsDir = path.join(baseDir, 'epic-compilation', 'behavioral-specs');
    this.architectureFoundationsDir = path.join(
      baseDir,
      'epic-compilation',
      'architecture-foundations'
    );
    this.sharedSolutionDesignsDir = path.join(
      baseDir,
      'epic-compilation',
      'shared-solution-designs'
    );
    this.independentReviewsDir = path.join(baseDir, 'epic-compilation', 'independent-reviews');
    this.acceptanceContractsDir = path.join(baseDir, 'epic-compilation', 'acceptance-contracts');
    this.candidateApprovalsDir = path.join(baseDir, 'epic-compilation', 'candidate-approvals');
    this.seedEvidenceDir = path.join(baseDir, 'epic-compilation', 'seed-evidence');
    this.designBriefsDir = path.join(baseDir, 'epic-compilation', 'design-briefs');
    this.visualInspectionsDir = path.join(baseDir, 'epic-compilation', 'visual-inspections');
    this.visualIntentContractsDir = path.join(
      baseDir,
      'epic-compilation',
      'visual-intent-contracts'
    );
    this.conditionalArtifactPlansDir = path.join(
      baseDir,
      'epic-compilation',
      'conditional-artifact-plans'
    );
    this.storySetsDir = path.join(baseDir, 'epic-compilation', 'story-sets');
  }

  private readonly designBriefsDir: string;
  private readonly visualInspectionsDir: string;
  private readonly visualIntentContractsDir: string;
  private readonly conditionalArtifactPlansDir: string;
  private readonly storySetsDir: string;

  private designBriefFilePath(candidateId: string): string {
    return path.join(this.designBriefsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private visualInspectionFilePath(candidateId: string): string {
    return path.join(this.visualInspectionsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private visualIntentContractFilePath(candidateId: string): string {
    return path.join(this.visualIntentContractsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private conditionalArtifactPlanFilePath(candidateId: string): string {
    return path.join(this.conditionalArtifactPlansDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private storySetFilePath(candidateId: string): string {
    return path.join(this.storySetsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private async readAllFromDir<T>(dir: string): Promise<T[]> {
    try {
      const entries = await fs.readdir(dir);
      const out: T[] = [];
      for (const entry of entries) {
        if (!entry.endsWith('.json')) continue;
        const list = await readJson<T[]>(path.join(dir, entry));
        if (list) out.push(...list);
      }
      return out;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  private architectureFoundationFilePath(candidateId: string): string {
    return path.join(this.architectureFoundationsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private sharedSolutionDesignFilePath(candidateId: string): string {
    return path.join(this.sharedSolutionDesignsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private async readAllSharedSolutionDesigns(): Promise<EpicSharedSolutionDesignRevision[]> {
    try {
      const entries = await fs.readdir(this.sharedSolutionDesignsDir);
      const out: EpicSharedSolutionDesignRevision[] = [];
      for (const entry of entries) {
        if (!entry.endsWith('.json')) continue;
        const list = await readJson<EpicSharedSolutionDesignRevision[]>(
          path.join(this.sharedSolutionDesignsDir, entry)
        );
        if (list) out.push(...list);
      }
      return out;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw err;
    }
  }

  private seedEvidenceFilePath(candidateId: string): string {
    return path.join(this.seedEvidenceDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private async readAllArchitectureFoundations(): Promise<EpicArchitectureFoundationRevision[]> {
    try {
      const entries = await fs.readdir(this.architectureFoundationsDir);
      const out: EpicArchitectureFoundationRevision[] = [];
      for (const entry of entries) {
        if (!entry.endsWith('.json')) continue;
        const list = await readJson<EpicArchitectureFoundationRevision[]>(
          path.join(this.architectureFoundationsDir, entry)
        );
        if (list) out.push(...list);
      }
      return out;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  private behavioralSpecFilePath(candidateId: string): string {
    return path.join(this.behavioralSpecsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private confirmedObservationsFilePath(candidateId: string): string {
    return path.join(
      this.behavioralSpecsDir,
      `${encodeURIComponent(candidateId)}.confirmed-observations.json`
    );
  }

  private async readAllBehavioralSpecs(): Promise<EpicBehavioralSpecRevision[]> {
    try {
      const entries = await fs.readdir(this.behavioralSpecsDir);
      const out: EpicBehavioralSpecRevision[] = [];
      for (const entry of entries) {
        if (!entry.endsWith('.json')) continue;
        const list = await readJson<EpicBehavioralSpecRevision[]>(
          path.join(this.behavioralSpecsDir, entry)
        );
        if (list) out.push(...list);
      }
      return out;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  private withMutex<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.mutex.then(fn, fn);
    this.mutex = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private candidatePath(id: string): string {
    return path.join(this.candidatesDir, `${encodeURIComponent(id)}.json`);
  }

  private outputsFilePath(candidateId: string): string {
    return path.join(this.outputsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private async readAllCandidates(): Promise<EpicCompilationCandidate[]> {
    try {
      const entries = await fs.readdir(this.candidatesDir);
      const out: EpicCompilationCandidate[] = [];
      for (const entry of entries) {
        if (!entry.endsWith('.json')) continue;
        const item = await readJson<EpicCompilationCandidate>(path.join(this.candidatesDir, entry));
        if (item) out.push(item);
      }
      return out;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  }

  async createCandidateAndJobAtomic(
    input: CreateEpicCompilationCandidateAndJobInput
  ): Promise<CreateEpicCompilationCandidateAndJobResult> {
    return this.withMutex(async () => {
      const { candidate, job } = input;
      if (job.idempotencyKey) {
        const existingJob = await this.jobRepo.findJobByIdempotencyKey(
          job.scope,
          job.kind,
          job.idempotencyKey
        );
        if (existingJob) {
          if (existingJob.inputManifest.inputDigest !== job.inputManifest.inputDigest) {
            throw new IdempotencyConflictError(job.idempotencyKey, existingJob.id);
          }
          const all = await this.readAllCandidates();
          const existingCand = all.find(
            (c) => c.jobId === existingJob.id && c.productId === candidate.productId
          );
          if (existingCand) {
            return { candidate: existingCand, job: existingJob, reusedExisting: true };
          }
        }
      }

      const all = await this.readAllCandidates();
      const active = all.find(
        (c) =>
          c.productId === candidate.productId &&
          c.initiativeId === candidate.initiativeId &&
          isActiveEpicCompilationLifecycleStatus(c.lifecycleStatus)
      );
      if (active) {
        throw new ActiveEpicCompilationJobExistsError(
          candidate.productId,
          candidate.initiativeId,
          active.id,
          active.jobId
        );
      }

      const jobResult = await this.jobRepo.createJobWithIdempotency(job);
      await writeJsonAtomic(this.candidatePath(candidate.id), candidate);
      return { candidate, job: jobResult.job, reusedExisting: false };
    });
  }

  async getCandidate(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicCompilationCandidate | undefined> {
    const item = await readJson<EpicCompilationCandidate>(this.candidatePath(candidateId));
    if (!item || item.productId !== productId) return undefined;
    return item;
  }

  async getCandidateByJobId(
    jobId: BackgroundJobId,
    productId: ProductId
  ): Promise<EpicCompilationCandidate | undefined> {
    const all = await this.readAllCandidates();
    return all.find((c) => c.jobId === jobId && c.productId === productId);
  }

  async listCandidates(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<readonly EpicCompilationCandidate[]> {
    const all = await this.readAllCandidates();
    return all
      .filter((c) => c.productId === productId && c.initiativeId === initiativeId)
      .sort((a, b) => b.candidateVersion - a.candidateVersion);
  }

  async getNextCandidateVersion(productId: ProductId, initiativeId: InitiativeId): Promise<number> {
    const list = await this.listCandidates(productId, initiativeId);
    const maxVer = list.reduce((acc, c) => Math.max(acc, c.candidateVersion), 0);
    return maxVer + 1;
  }

  async listStageOutputs(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicCompilationStageOutputRecord[]> {
    const cand = await this.getCandidate(candidateId, productId);
    if (!cand) return [];
    const list =
      (await readJson<EpicCompilationStageOutputRecord[]>(this.outputsFilePath(candidateId))) ?? [];
    return [...list].sort((a, b) => a.stageOrder - b.stageOrder);
  }

  async findCommittedStageOutput(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    stageKey: EpicCompilationStageKey,
    stageInputDigest: string
  ): Promise<EpicCompilationStageOutputRecord | undefined> {
    const list = await this.listStageOutputs(candidateId, productId);
    return list.find((o) => o.stageKey === stageKey && o.stageInputDigest === stageInputDigest);
  }

  private async assertAttemptFenced(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    attemptId: JobAttemptId
  ): Promise<EpicCompilationCandidate> {
    const candidate = await this.getCandidate(candidateId, productId);
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(candidateId, productId);
    }
    const job = await this.jobRepo.getJob(candidate.jobId, productId);
    if (!job) {
      throw new BackgroundJobNotFoundError(candidate.jobId);
    }
    if (job.status !== 'running' || job.currentAttemptId !== attemptId) {
      throw new StaleJobAttemptError(job.id, attemptId, job.currentAttemptId);
    }
    return candidate;
  }

  async markStageRunningFenced(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly attemptId: JobAttemptId;
    readonly stageKey: EpicCompilationStageKey;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const candidate = await this.assertAttemptFenced(
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const nextStages = candidate.stages.map((s) =>
        s.stageKey === input.stageKey
          ? Object.freeze({
              ...s,
              status: 'running' as const,
              attemptId: input.attemptId,
              updatedAt: input.now
            })
          : s
      );
      const next: EpicCompilationCandidate = Object.freeze({
        ...candidate,
        lifecycleStatus: 'running',
        activeAttemptId: input.attemptId,
        stages: Object.freeze(nextStages),
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async commitStageOutputFenced(
    input: CommitEpicStageOutputFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const candidate = await this.assertAttemptFenced(
        input.candidateId,
        input.productId,
        input.attemptId
      );

      const outputRecord: EpicCompilationStageOutputRecord = Object.freeze({
        id: createEpicCompilationStageOutputId(input.stageOutputId),
        candidateId: input.candidateId,
        productId: input.productId,
        initiativeId: input.initiativeId,
        stageKey: input.stageKey,
        stageOrder: input.stageOrder,
        stageInputDigest: input.stageInputDigest,
        outputDigest: input.outputDigest,
        status: input.status,
        attemptId: input.attemptId,
        resultRefs: input.resultRefs,
        summary: input.summary,
        committedAt: input.now
      });

      const existingOutputs =
        (await readJson<EpicCompilationStageOutputRecord[]>(
          this.outputsFilePath(input.candidateId)
        )) ?? [];
      const filtered = existingOutputs.filter(
        (o) => !(o.stageKey === input.stageKey && o.stageInputDigest === input.stageInputDigest)
      );
      filtered.push(outputRecord);
      await writeJsonAtomic(this.outputsFilePath(input.candidateId), filtered);

      const nextStages = candidate.stages.map((s) => {
        if (s.stageKey !== input.stageKey) return s;
        const rest = { ...s };
        delete (rest as { invalidationReason?: string }).invalidationReason;
        return Object.freeze({
          ...rest,
          status: input.status,
          stageInputDigest: input.stageInputDigest,
          outputDigest: input.outputDigest,
          attemptId: input.attemptId,
          resultRefs: input.resultRefs,
          summary: input.summary,
          updatedAt: input.now
        });
      });

      const next: EpicCompilationCandidate = Object.freeze({
        ...candidate,
        stages: Object.freeze(nextStages),
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async transitionCandidateWaitingFenced(
    input: TransitionEpicCandidateWaitingFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const candidate = await this.assertAttemptFenced(
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const rest = { ...candidate };
      delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: input.lifecycleStatus,
        readiness: input.readiness,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async completeCandidateFenced(
    input: CompleteEpicCandidateFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const candidate = await this.assertAttemptFenced(
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const rest = { ...candidate };
      delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: input.lifecycleStatus,
        readiness: input.readiness,
        candidateDigest: input.candidateDigest,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async failCandidateFenced(
    input: FailEpicCandidateFencedInput
  ): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const candidate = await this.assertAttemptFenced(
        input.candidateId,
        input.productId,
        input.attemptId
      );
      const rest = { ...candidate };
      delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: 'failed',
        readiness: input.readiness,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async applyRefreshAndSelectiveInvalidationAtomic(
    input: ApplyEpicRefreshAndInvalidationAtomicInput
  ): Promise<ApplyEpicRefreshAndInvalidationAtomicResult> {
    return this.withMutex(async () => {
      const candidate = await this.getCandidate(input.candidateId, input.productId);
      if (!candidate) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }

      const currentJob = await this.jobRepo.getJob(candidate.jobId, input.productId);
      if (!currentJob) {
        throw new BackgroundJobNotFoundError(candidate.jobId);
      }

      const job =
        currentJob.status === 'succeeded' && input.invalidatedStages.length === 0
          ? currentJob
          : await this.jobRepo.resumeJob({
              jobId: candidate.jobId,
              productId: input.productId,
              actorId: input.actorId,
              now: input.now,
              rationale: input.rationale,
              ...(input.decisionRef ? { decisionRef: input.decisionRef } : {}),
              invalidateStageKeys: input.invalidatedStages,
              updatedInputManifest: input.updatedJobManifest
            });

      const updated = applySelectiveInvalidationToCandidate({
        candidate,
        nextManifest: input.nextManifest,
        invalidatedStages: input.invalidatedStages,
        invalidationReasons: input.invalidationReasons,
        nextReadiness: input.nextReadiness,
        now: input.now
      });

      const candidateDigest = computeCandidateDigest({
        inputManifest: updated.inputManifest,
        stages: updated.stages,
        readiness: updated.readiness
      });

      const finalCandidate = Object.freeze({
        ...updated,
        ...(currentJob.status === 'succeeded' && input.invalidatedStages.length === 0
          ? {
              lifecycleStatus: resolveCompiledLifecycleStatus(
                candidate.lifecycleStatus,
                updated.readiness
              )
            }
          : {}),
        candidateDigest
      });
      await writeJsonAtomic(this.candidatePath(finalCandidate.id), finalCandidate);
      return { candidate: finalCandidate, job };
    });
  }

  async syncCandidateLifecycleStatus(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly lifecycleStatus: EpicCompilationLifecycleStatus;
    readonly readiness?: EpicCompilationReadinessReport;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const current = await this.getCandidate(input.candidateId, input.productId);
      if (!current) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const rest = { ...current };
      if (!isActiveEpicCompilationLifecycleStatus(input.lifecycleStatus)) {
        delete (rest as { activeAttemptId?: JobAttemptId }).activeAttemptId;
      }
      const next: EpicCompilationCandidate = Object.freeze({
        ...rest,
        lifecycleStatus: input.lifecycleStatus,
        ...(input.readiness ? { readiness: input.readiness } : {}),
        updatedAt: input.now,
        version: current.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async updateCandidateBaselinePin(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly approvedBaselineId: RequirementsBaselineId;
    readonly approvedBaselineDigest: string;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate> {
    return this.withMutex(async () => {
      const current = await this.getCandidate(input.candidateId, input.productId);
      if (!current) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      const nextManifest = createEpicCompilationInputManifest({
        ...current.inputManifest,
        approvedBaselineId: input.approvedBaselineId,
        approvedBaselineDigest: input.approvedBaselineDigest
      });
      const candidateDigest = computeCandidateDigest({
        inputManifest: nextManifest,
        stages: current.stages,
        readiness: current.readiness
      });
      const next: EpicCompilationCandidate = Object.freeze({
        ...current,
        inputManifest: nextManifest,
        candidateDigest,
        updatedAt: input.now,
        version: current.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  async createBehavioralSpecRevision(
    revision: EpicBehavioralSpecRevision
  ): Promise<EpicBehavioralSpecRevision> {
    return this.withMutex(async () => {
      const filePath = this.behavioralSpecFilePath(revision.candidateId);
      const existing = (await readJson<EpicBehavioralSpecRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-specification' as const,
            updatedAt: revision.createdAt
          });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async getLatestBehavioralSpecRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicBehavioralSpecRevision | undefined> {
    const items = await this.listBehavioralSpecRevisions(candidateId, productId);
    return items[0];
  }

  async getBehavioralSpecRevision(
    revisionId: EpicBehavioralSpecRevisionId,
    productId: ProductId
  ): Promise<EpicBehavioralSpecRevision | undefined> {
    const all = await this.readAllBehavioralSpecs();
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listBehavioralSpecRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicBehavioralSpecRevision[]> {
    const existing =
      (await readJson<EpicBehavioralSpecRevision[]>(this.behavioralSpecFilePath(candidateId))) ??
      [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async approveBehavioralSpecRevision(input: {
    readonly revisionId: EpicBehavioralSpecRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicBehavioralSpecRevision;
  }): Promise<EpicBehavioralSpecRevision> {
    return this.withMutex(async () => {
      const filePath = this.behavioralSpecFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicBehavioralSpecRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicBehavioralSpecNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicBehavioralSpecApprovalBlockedError(input.revisionId, [
          `Specification revision in status '${current.status}' cannot be approved`
        ]);
      }
      if (input.updatedRevision.specContentDigest !== current.specContentDigest) {
        throw new EpicBehavioralSpecApprovalBlockedError(input.revisionId, [
          `Approving behavioral specification revision cannot alter specContentDigest (${current.specContentDigest} -> ${input.updatedRevision.specContentDigest})`
        ]);
      }
      const next = [...existing];
      next[idx] = input.updatedRevision;
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async upsertCandidateConfirmedDesignObservations(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly observations: readonly ConfirmedDesignObservation[];
  }): Promise<void> {
    if (input.observations.length === 0) return;
    await this.withMutex(async () => {
      const filePath = this.confirmedObservationsFilePath(input.candidateId);
      const existing =
        (await readJson<
          { readonly productId: ProductId; readonly observation: ConfirmedDesignObservation }[]
        >(filePath)) ?? [];
      const map = new Map<
        string,
        { readonly productId: ProductId; readonly observation: ConfirmedDesignObservation }
      >();
      for (const entry of existing) {
        map.set(entry.observation.observationId, entry);
      }
      for (const obs of input.observations) {
        map.set(obs.observationId, { productId: input.productId, observation: obs });
      }
      await writeJsonAtomic(filePath, Array.from(map.values()));
    });
  }

  async listCandidateConfirmedDesignObservations(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ConfirmedDesignObservation[]> {
    const filePath = this.confirmedObservationsFilePath(candidateId);
    const existing =
      (await readJson<
        { readonly productId: ProductId; readonly observation: ConfirmedDesignObservation }[]
      >(filePath)) ?? [];
    return existing
      .filter((entry) => entry.productId === productId)
      .map((entry) => entry.observation);
  }

  async createArchitectureFoundationRevision(
    revision: EpicArchitectureFoundationRevision
  ): Promise<EpicArchitectureFoundationRevision> {
    return this.withMutex(async () => {
      const filePath = this.architectureFoundationFilePath(revision.candidateId);
      const existing = (await readJson<EpicArchitectureFoundationRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-foundation' as const,
            supersededByRevisionId: revision.id
          });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async getLatestArchitectureFoundationRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicArchitectureFoundationRevision | undefined> {
    const items = await this.listArchitectureFoundationRevisions(candidateId, productId);
    return items[0];
  }

  async getArchitectureFoundationRevision(
    revisionId: EpicArchitectureFoundationRevisionId,
    productId: ProductId
  ): Promise<EpicArchitectureFoundationRevision | undefined> {
    const all = await this.readAllArchitectureFoundations();
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listArchitectureFoundationRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicArchitectureFoundationRevision[]> {
    const existing =
      (await readJson<EpicArchitectureFoundationRevision[]>(
        this.architectureFoundationFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async approveArchitectureFoundationRevision(input: {
    readonly revisionId: EpicArchitectureFoundationRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicArchitectureFoundationRevision;
  }): Promise<EpicArchitectureFoundationRevision> {
    return this.withMutex(async () => {
      const filePath = this.architectureFoundationFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicArchitectureFoundationRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicArchitectureFoundationNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
          `Foundation revision in status '${current.status}' cannot be approved`
        ]);
      }
      if (input.updatedRevision.foundationContentDigest !== current.foundationContentDigest) {
        throw new EpicArchitectureFoundationApprovalBlockedError(input.revisionId, [
          `Approving architecture foundation revision cannot alter foundationContentDigest (${current.foundationContentDigest} -> ${input.updatedRevision.foundationContentDigest})`
        ]);
      }
      const next = [...existing];
      next[idx] = input.updatedRevision;
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async recordGreenfieldSeedEvidence(
    evidence: GreenfieldSeedEvidence
  ): Promise<GreenfieldSeedEvidence> {
    return this.withMutex(async () => {
      const filePath = this.seedEvidenceFilePath(evidence.candidateId);
      const existing = (await readJson<GreenfieldSeedEvidence[]>(filePath)) ?? [];
      existing.push(evidence);
      await writeJsonAtomic(filePath, existing);
      return evidence;
    });
  }

  async getLatestGreenfieldSeedEvidence(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly repositoryId?: RegisteredRepositoryId;
  }): Promise<GreenfieldSeedEvidence | undefined> {
    const items = await this.listGreenfieldSeedEvidence(input.candidateId, input.productId);
    if (input.repositoryId) {
      return items.find((e) => e.observedFacts.repositoryId === input.repositoryId);
    }
    return items[0];
  }

  async listGreenfieldSeedEvidence(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly GreenfieldSeedEvidence[]> {
    const existing =
      (await readJson<GreenfieldSeedEvidence[]>(this.seedEvidenceFilePath(candidateId))) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }

  async createSharedSolutionDesignRevision(
    revision: EpicSharedSolutionDesignRevision
  ): Promise<EpicSharedSolutionDesignRevision> {
    return this.withMutex(async () => {
      const filePath = this.sharedSolutionDesignFilePath(revision.candidateId);
      const existing = (await readJson<EpicSharedSolutionDesignRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-shared-design' as const,
            supersededByRevisionId: revision.id
          });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async getLatestSharedSolutionDesignRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicSharedSolutionDesignRevision | undefined> {
    const items = await this.listSharedSolutionDesignRevisions(candidateId, productId);
    return items[0];
  }

  async getSharedSolutionDesignRevision(
    revisionId: EpicSharedSolutionDesignRevisionId,
    productId: ProductId
  ): Promise<EpicSharedSolutionDesignRevision | undefined> {
    const all = await this.readAllSharedSolutionDesigns();
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listSharedSolutionDesignRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicSharedSolutionDesignRevision[]> {
    const existing =
      (await readJson<EpicSharedSolutionDesignRevision[]>(
        this.sharedSolutionDesignFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async approveSharedSolutionDesignRevision(input: {
    readonly revisionId: EpicSharedSolutionDesignRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicSharedSolutionDesignRevision;
  }): Promise<EpicSharedSolutionDesignRevision> {
    return this.withMutex(async () => {
      const filePath = this.sharedSolutionDesignFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicSharedSolutionDesignRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicSharedSolutionDesignNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicSharedSolutionDesignApprovalBlockedError(input.revisionId, [
          `Shared solution design revision in status '${current.status}' cannot be approved`
        ]);
      }
      if (input.updatedRevision.contentDigest !== current.contentDigest) {
        throw new EpicSharedSolutionDesignApprovalBlockedError(input.revisionId, [
          `Approving shared solution design revision cannot alter contentDigest (${current.contentDigest} -> ${input.updatedRevision.contentDigest})`
        ]);
      }
      const next = [...existing];
      next[idx] = input.updatedRevision;
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async createDesignBriefRevision(
    revision: EpicDesignBriefRevision
  ): Promise<EpicDesignBriefRevision> {
    return this.withMutex(async () => {
      const filePath = this.designBriefFilePath(revision.candidateId);
      const existing = (await readJson<EpicDesignBriefRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId
        ) {
          return Object.freeze({ ...item, status: 'SUPERSEDED' as const });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async getLatestDesignBriefRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicDesignBriefRevision | undefined> {
    const items = await this.listDesignBriefRevisions(candidateId, productId);
    return items[0];
  }

  async getDesignBriefRevision(
    revisionId: EpicDesignBriefRevisionId,
    productId: ProductId
  ): Promise<EpicDesignBriefRevision | undefined> {
    const all = await this.readAllFromDir<EpicDesignBriefRevision>(this.designBriefsDir);
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listDesignBriefRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicDesignBriefRevision[]> {
    const existing =
      (await readJson<EpicDesignBriefRevision[]>(this.designBriefFilePath(candidateId))) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async recordVisualInspection(record: VisualInspectionRecord): Promise<VisualInspectionRecord> {
    return this.withMutex(async () => {
      const filePath = this.visualInspectionFilePath(record.candidateId);
      const existing = (await readJson<VisualInspectionRecord[]>(filePath)) ?? [];
      existing.push(record);
      await writeJsonAtomic(filePath, existing);
      return record;
    });
  }

  async getVisualInspectionRecord(
    recordId: VisualInspectionRecordId,
    productId: ProductId
  ): Promise<VisualInspectionRecord | undefined> {
    const all = await this.readAllFromDir<VisualInspectionRecord>(this.visualInspectionsDir);
    return all.find((item) => item.id === recordId && item.productId === productId);
  }

  async listVisualInspectionRecords(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly VisualInspectionRecord[]> {
    const existing =
      (await readJson<VisualInspectionRecord[]>(this.visualInspectionFilePath(candidateId))) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async findVisualTransmissionConsent(
    consentId: VisualTransmissionConsentId,
    productId: ProductId
  ): Promise<VisualTransmissionConsent | undefined> {
    const all = await this.readAllFromDir<VisualInspectionRecord>(this.visualInspectionsDir);
    const match = all.find(
      (item) => item.consent.consentId === consentId && item.productId === productId
    );
    return match?.consent;
  }

  async createVisualIntentContractRevision(
    revision: EpicVisualIntentContractRevision
  ): Promise<EpicVisualIntentContractRevision> {
    return this.withMutex(async () => {
      const filePath = this.visualIntentContractFilePath(revision.candidateId);
      const existing = (await readJson<EpicVisualIntentContractRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-visual-intent-contract' as const
          });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async getLatestVisualIntentContractRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicVisualIntentContractRevision | undefined> {
    const items = await this.listVisualIntentContractRevisions(candidateId, productId);
    return items[0];
  }

  async getVisualIntentContractRevision(
    revisionId: EpicVisualIntentContractRevisionId,
    productId: ProductId
  ): Promise<EpicVisualIntentContractRevision | undefined> {
    const all = await this.readAllFromDir<EpicVisualIntentContractRevision>(
      this.visualIntentContractsDir
    );
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listVisualIntentContractRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicVisualIntentContractRevision[]> {
    const existing =
      (await readJson<EpicVisualIntentContractRevision[]>(
        this.visualIntentContractFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async approveVisualIntentContractRevision(input: {
    readonly revisionId: EpicVisualIntentContractRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicVisualIntentContractRevision;
  }): Promise<EpicVisualIntentContractRevision> {
    return this.withMutex(async () => {
      const filePath = this.visualIntentContractFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicVisualIntentContractRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicVisualIntentContractNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicVisualIntentContractApprovalBlockedError(input.revisionId, [
          `Visual intent contract revision in status '${current.status}' cannot be approved`
        ]);
      }
      const next = [...existing];
      next[idx] = input.updatedRevision;
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async createConditionalArtifactPlanRevision(
    revision: EpicConditionalArtifactPlanRevision
  ): Promise<EpicConditionalArtifactPlanRevision> {
    return this.withMutex(async () => {
      const filePath = this.conditionalArtifactPlanFilePath(revision.candidateId);
      const existing = (await readJson<EpicConditionalArtifactPlanRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId &&
          item.status !== 'APPROVED'
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-artifact-plan' as const
          });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async getLatestConditionalArtifactPlanRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicConditionalArtifactPlanRevision | undefined> {
    const items = await this.listConditionalArtifactPlanRevisions(candidateId, productId);
    return items[0];
  }

  async getConditionalArtifactPlanRevision(
    revisionId: EpicConditionalArtifactPlanRevisionId,
    productId: ProductId
  ): Promise<EpicConditionalArtifactPlanRevision | undefined> {
    const all = await this.readAllFromDir<EpicConditionalArtifactPlanRevision>(
      this.conditionalArtifactPlansDir
    );
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listConditionalArtifactPlanRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicConditionalArtifactPlanRevision[]> {
    const existing =
      (await readJson<EpicConditionalArtifactPlanRevision[]>(
        this.conditionalArtifactPlanFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async approveConditionalArtifactPlanRevision(input: {
    readonly revisionId: EpicConditionalArtifactPlanRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicConditionalArtifactPlanRevision;
  }): Promise<EpicConditionalArtifactPlanRevision> {
    return this.withMutex(async () => {
      const filePath = this.conditionalArtifactPlanFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicConditionalArtifactPlanRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicConditionalArtifactPlanNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicConditionalArtifactPlanApprovalBlockedError(input.revisionId, [
          `Conditional artifact plan revision in status '${current.status}' cannot be approved`
        ]);
      }
      const next = existing.map((item, i) => {
        if (i === idx) return input.updatedRevision;
        if (
          item.productId === input.productId &&
          item.candidateId === current.candidateId &&
          item.status === 'APPROVED'
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-artifact-plan' as const
          });
        }
        return item;
      });
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async createStorySetRevision(revision: EpicStorySetRevision): Promise<EpicStorySetRevision> {
    return this.withMutex(async () => {
      const filePath = this.storySetFilePath(revision.candidateId);
      const existing = (await readJson<EpicStorySetRevision[]>(filePath)) ?? [];
      const updated = existing.map((item) => {
        if (
          revision.supersedesRevisionId &&
          item.id === revision.supersedesRevisionId &&
          item.productId === revision.productId &&
          item.status !== 'APPROVED'
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-story-set' as const,
            supersededByRevisionId: revision.id
          });
        }
        return item;
      });
      updated.push(revision);
      await writeJsonAtomic(filePath, updated);
      return revision;
    });
  }

  async updateStagedStorySetRevision(input: {
    readonly revisionId: EpicStorySetRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicStorySetRevision;
  }): Promise<EpicStorySetRevision> {
    return this.withMutex(async () => {
      const filePath = this.storySetFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicStorySetRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicStorySetNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (
        (current.status !== 'DRAFT' && current.status !== 'PENDING_DECISIONS') ||
        current.promotionStatus !== 'staged'
      ) {
        throw new EpicStorySetValidationError(
          `Cannot update staged story set revision '${input.revisionId}' in status '${current.status}' (${current.promotionStatus})`
        );
      }
      const next = [...existing];
      next[idx] = input.updatedRevision;
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async getLatestStorySetRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicStorySetRevision | undefined> {
    const items = await this.listStorySetRevisions(candidateId, productId);
    return items[0];
  }

  async getStorySetRevision(
    revisionId: EpicStorySetRevisionId,
    productId: ProductId
  ): Promise<EpicStorySetRevision | undefined> {
    const all = await this.readAllFromDir<EpicStorySetRevision>(this.storySetsDir);
    return all.find((item) => item.id === revisionId && item.productId === productId);
  }

  async listStorySetRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicStorySetRevision[]> {
    const existing =
      (await readJson<EpicStorySetRevision[]>(this.storySetFilePath(candidateId))) ?? [];
    return existing
      .filter((item) => item.productId === productId && item.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async approveStorySetRevision(input: {
    readonly revisionId: EpicStorySetRevisionId;
    readonly productId: ProductId;
    readonly updatedRevision: EpicStorySetRevision;
  }): Promise<EpicStorySetRevision> {
    return this.withMutex(async () => {
      const filePath = this.storySetFilePath(input.updatedRevision.candidateId);
      const existing = (await readJson<EpicStorySetRevision[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (item) => item.id === input.revisionId && item.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicStorySetNotFoundError(input.revisionId, input.productId);
      }
      const current = existing[idx];
      if (current.status === 'APPROVED' || current.status === 'SUPERSEDED') {
        throw new EpicStorySetApprovalBlockedError(input.revisionId, [
          `Story set revision in status '${current.status}' cannot be approved`
        ]);
      }
      const next = existing.map((item, i) => {
        if (i === idx) return input.updatedRevision;
        if (
          item.productId === input.productId &&
          item.candidateId === current.candidateId &&
          item.status === 'APPROVED'
        ) {
          return Object.freeze({
            ...item,
            status: 'SUPERSEDED' as const,
            authorityClassification: 'superseded-story-set' as const,
            supersededByRevisionId: input.revisionId
          });
        }
        return item;
      });
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }

  async invalidateCandidateApproval(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly staleReason: string;
    readonly now: Instant;
  }): Promise<EpicCompilationCandidate | undefined> {
    return this.withMutex(async () => {
      const current = await this.getCandidate(input.candidateId, input.productId);
      if (!current) {
        return undefined;
      }
      if (current.approvalStatus !== 'approved') {
        return current;
      }
      const next: EpicCompilationCandidate = Object.freeze({
        ...current,
        approvalStatus: 'stale',
        approvalStaleReason: input.staleReason,
        updatedAt: input.now,
        version: current.version + 1
      });
      await writeJsonAtomic(this.candidatePath(next.id), next);
      return next;
    });
  }

  private independentReviewFilePath(candidateId: EpicCompilationCandidateId): string {
    return path.join(this.independentReviewsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  async createIndependentReview(review: EpicIndependentReview): Promise<EpicIndependentReview> {
    return this.withMutex(async () => {
      const filePath = this.independentReviewFilePath(review.candidateId);
      const existing = (await readJson<EpicIndependentReview[]>(filePath)) ?? [];
      if (existing.some((r) => r.id === review.id || r.reviewNumber === review.reviewNumber)) {
        throw new IdempotencyConflictError(review.idempotencyKey ?? review.id, review.id);
      }
      await writeJsonAtomic(filePath, [...existing, review]);
      return review;
    });
  }

  async updateIndependentReview(input: {
    readonly reviewId: EpicIndependentReviewId;
    readonly productId: ProductId;
    readonly updatedReview: EpicIndependentReview;
  }): Promise<EpicIndependentReview> {
    return this.withMutex(async () => {
      const filePath = this.independentReviewFilePath(input.updatedReview.candidateId);
      const existing = (await readJson<EpicIndependentReview[]>(filePath)) ?? [];
      const idx = existing.findIndex(
        (r) => r.id === input.reviewId && r.productId === input.productId
      );
      if (idx === -1) {
        throw new EpicIndependentReviewNotFoundError(input.reviewId, input.productId);
      }
      const next = existing.map((r, i) => (i === idx ? input.updatedReview : r));
      await writeJsonAtomic(filePath, next);
      return input.updatedReview;
    });
  }

  async getIndependentReview(
    reviewId: EpicIndependentReviewId,
    productId: ProductId
  ): Promise<EpicIndependentReview | undefined> {
    let files: string[] = [];
    try {
      files = await fs.readdir(this.independentReviewsDir);
    } catch {
      return undefined;
    }
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const items =
        (await readJson<EpicIndependentReview[]>(path.join(this.independentReviewsDir, file))) ??
        [];
      const found = items.find((r) => r.id === reviewId && r.productId === productId);
      if (found) return found;
    }
    return undefined;
  }

  async getLatestIndependentReview(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicIndependentReview | undefined> {
    const list = await this.listIndependentReviews(candidateId, productId);
    return list[0];
  }

  async findIndependentReviewByIdempotencyKey(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    idempotencyKey: string
  ): Promise<EpicIndependentReview | undefined> {
    const list = await this.listIndependentReviews(candidateId, productId);
    return list.find((r) => r.idempotencyKey === idempotencyKey);
  }

  async findIndependentReviewByInputDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    storySetRevisionId: EpicStorySetRevisionId,
    reviewInputDigest: string
  ): Promise<EpicIndependentReview | undefined> {
    const list = await this.listIndependentReviews(candidateId, productId);
    return list.find(
      (r) =>
        (r.initialStorySetRevisionId === storySetRevisionId &&
          r.initialReviewInputDigest === reviewInputDigest) ||
        (r.finalStorySetRevisionId === storySetRevisionId &&
          r.finalReviewInputDigest === reviewInputDigest)
    );
  }

  async listIndependentReviews(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicIndependentReview[]> {
    const existing =
      (await readJson<EpicIndependentReview[]>(this.independentReviewFilePath(candidateId))) ?? [];
    return existing
      .filter((r) => r.productId === productId && r.candidateId === candidateId)
      .sort((a, b) => b.reviewNumber - a.reviewNumber);
  }

  private acceptanceContractFilePath(candidateId: EpicCompilationCandidateId): string {
    return path.join(this.acceptanceContractsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  private candidateApprovalFilePath(candidateId: EpicCompilationCandidateId): string {
    return path.join(this.candidateApprovalsDir, `${encodeURIComponent(candidateId)}.json`);
  }

  async createAcceptanceContractRevision(
    revision: EpicAcceptanceContractRevision
  ): Promise<EpicAcceptanceContractRevision> {
    return this.withMutex(async () => {
      const filePath = this.acceptanceContractFilePath(revision.candidateId);
      const existing = (await readJson<EpicAcceptanceContractRevision[]>(filePath)) ?? [];
      if (
        existing.some(
          (r) =>
            r.id === revision.id ||
            r.revisionNumber === revision.revisionNumber ||
            (revision.idempotencyKey && r.idempotencyKey === revision.idempotencyKey)
        )
      ) {
        throw new IdempotencyConflictError(revision.idempotencyKey ?? revision.id, revision.id);
      }
      await writeJsonAtomic(filePath, [...existing, revision]);
      return revision;
    });
  }

  async getAcceptanceContractRevision(
    revisionId: EpicAcceptanceContractRevisionId,
    productId: ProductId
  ): Promise<EpicAcceptanceContractRevision | undefined> {
    const all = await this.readAllFromDir<EpicAcceptanceContractRevision>(
      this.acceptanceContractsDir
    );
    return all.find((r) => r.id === revisionId && r.productId === productId);
  }

  async getLatestAcceptanceContractRevision(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicAcceptanceContractRevision | undefined> {
    const list = await this.listAcceptanceContractRevisions(candidateId, productId);
    return list[0];
  }

  async listAcceptanceContractRevisions(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicAcceptanceContractRevision[]> {
    const existing =
      (await readJson<EpicAcceptanceContractRevision[]>(
        this.acceptanceContractFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((r) => r.productId === productId && r.candidateId === candidateId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }

  async findAcceptanceContractByIdempotencyKey(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    idempotencyKey: string
  ): Promise<EpicAcceptanceContractRevision | undefined> {
    const list = await this.listAcceptanceContractRevisions(candidateId, productId);
    return list.find((r) => r.idempotencyKey === idempotencyKey);
  }

  async approveCandidateAtomic(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly expectedCandidateVersion: number;
    readonly expectedCandidateDigest: string;
    readonly approvalRecord: EpicCandidateApprovalRecord;
    readonly updatedReadiness: EpicCompilationReadinessReport;
    readonly now: Instant;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly candidate: EpicCompilationCandidate;
  }> {
    return this.withMutex(async () => {
      const candidatePath = path.join(
        this.candidatesDir,
        `${encodeURIComponent(input.candidateId)}.json`
      );
      const candidate = await readJson<EpicCompilationCandidate>(candidatePath);
      if (!candidate || candidate.productId !== input.productId) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }
      if (candidate.version !== input.expectedCandidateVersion) {
        throw new EpicCandidateApprovalConflictError(
          input.candidateId,
          `Expected candidate version ${input.expectedCandidateVersion}, found ${candidate.version}`
        );
      }

      const approvalPath = this.candidateApprovalFilePath(input.candidateId);
      const existingApprovals = (await readJson<EpicCandidateApprovalRecord[]>(approvalPath)) ?? [];
      const nextApprovals = existingApprovals.map((a) =>
        a.status === 'ACTIVE' ? Object.freeze({ ...a, status: 'SUPERSEDED' as const }) : a
      );
      nextApprovals.push(input.approvalRecord);
      await writeJsonAtomic(approvalPath, nextApprovals);

      const restCandidate = { ...candidate };
      Reflect.deleteProperty(restCandidate, 'approvalStaleReason');
      const updatedCandidate: EpicCompilationCandidate = Object.freeze({
        ...restCandidate,
        lifecycleStatus: resolveCompiledLifecycleStatus(
          candidate.lifecycleStatus,
          input.updatedReadiness
        ),
        readiness: input.updatedReadiness,
        approvalStatus: 'approved',
        approvalRef: input.approvalRecord.id,
        candidateDigest: input.expectedCandidateDigest,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(candidatePath, updatedCandidate);

      return {
        approval: input.approvalRecord,
        candidate: updatedCandidate
      };
    });
  }

  async revokeCandidateApprovalAtomic(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly revokedApproval: EpicCandidateApprovalRecord;
    readonly staleReason: string;
    readonly now: Instant;
  }): Promise<{
    readonly approval: EpicCandidateApprovalRecord;
    readonly candidate: EpicCompilationCandidate;
  }> {
    return this.withMutex(async () => {
      const candidatePath = path.join(
        this.candidatesDir,
        `${encodeURIComponent(input.candidateId)}.json`
      );
      const candidate = await readJson<EpicCompilationCandidate>(candidatePath);
      if (!candidate || candidate.productId !== input.productId) {
        throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
      }

      const approvalPath = this.candidateApprovalFilePath(input.candidateId);
      const existingApprovals = (await readJson<EpicCandidateApprovalRecord[]>(approvalPath)) ?? [];
      const idx = existingApprovals.findIndex(
        (a) =>
          a.id === input.revokedApproval.id &&
          a.productId === input.productId &&
          a.status === 'ACTIVE'
      );
      if (idx === -1) {
        throw new EpicCandidateApprovalNotFoundError(input.revokedApproval.id, input.productId);
      }
      const nextApprovals = existingApprovals.map((a, i) =>
        i === idx ? input.revokedApproval : a
      );
      await writeJsonAtomic(approvalPath, nextApprovals);

      const updatedCandidate: EpicCompilationCandidate = Object.freeze({
        ...candidate,
        approvalStatus: 'stale',
        approvalStaleReason: input.staleReason,
        updatedAt: input.now,
        version: candidate.version + 1
      });
      await writeJsonAtomic(candidatePath, updatedCandidate);

      return {
        approval: input.revokedApproval,
        candidate: updatedCandidate
      };
    });
  }

  async getLatestCandidateApproval(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<EpicCandidateApprovalRecord | undefined> {
    const list = await this.listCandidateApprovals(candidateId, productId);
    return list[0];
  }

  async listCandidateApprovals(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicCandidateApprovalRecord[]> {
    const existing =
      (await readJson<EpicCandidateApprovalRecord[]>(
        this.candidateApprovalFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((a) => a.productId === productId && a.candidateId === candidateId)
      .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
  }

  private externalLocatorsFilePath(candidateId: EpicCompilationCandidateId): string {
    return path.join(this.candidateApprovalsDir, `external-design-locators-${candidateId}.json`);
  }

  private approvedExcerptsFilePath(candidateId: EpicCompilationCandidateId): string {
    return path.join(this.candidateApprovalsDir, `approved-source-excerpts-${candidateId}.json`);
  }

  private handoffPackagesFilePath(candidateId: EpicCompilationCandidateId): string {
    return path.join(this.candidateApprovalsDir, `handoff-packages-${candidateId}.json`);
  }

  async upsertExternalDesignAssetLocators(input: {
    readonly candidateId: EpicCompilationCandidateId;
    readonly productId: ProductId;
    readonly locators: readonly ExternalDesignAssetLocator[];
  }): Promise<readonly ExternalDesignAssetLocator[]> {
    return this.withMutex(async () => {
      const filePath = this.externalLocatorsFilePath(input.candidateId);
      const existing = (await readJson<ExternalDesignAssetLocator[]>(filePath)) ?? [];
      const byKey = new Map<string, ExternalDesignAssetLocator>();
      for (const item of existing) {
        byKey.set(`${item.designRevisionId}:${item.assetRelativePath}`, item);
      }
      for (const loc of input.locators) {
        byKey.set(`${loc.designRevisionId}:${loc.assetRelativePath}`, loc);
      }
      const next = [...byKey.values()].sort((a, b) =>
        a.assetRelativePath.localeCompare(b.assetRelativePath)
      );
      await writeJsonAtomic(filePath, next);
      return next.filter((l) => l.productId === input.productId);
    });
  }

  async listExternalDesignAssetLocators(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ExternalDesignAssetLocator[]> {
    const existing =
      (await readJson<ExternalDesignAssetLocator[]>(this.externalLocatorsFilePath(candidateId))) ??
      [];
    return existing
      .filter((l) => l.productId === productId && l.candidateId === candidateId)
      .sort((a, b) => a.assetRelativePath.localeCompare(b.assetRelativePath));
  }

  async saveApprovedSourceDisclosureExcerpt(
    excerpt: ApprovedSourceDisclosureExcerpt
  ): Promise<ApprovedSourceDisclosureExcerpt> {
    return this.withMutex(async () => {
      const filePath = this.approvedExcerptsFilePath(excerpt.candidateId);
      const existing = (await readJson<ApprovedSourceDisclosureExcerpt[]>(filePath)) ?? [];
      const next = [excerpt, ...existing];
      await writeJsonAtomic(filePath, next);
      return excerpt;
    });
  }

  async listApprovedSourceDisclosureExcerpts(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly ApprovedSourceDisclosureExcerpt[]> {
    const existing =
      (await readJson<ApprovedSourceDisclosureExcerpt[]>(
        this.approvedExcerptsFilePath(candidateId)
      )) ?? [];
    return existing
      .filter((e) => e.productId === productId && e.candidateId === candidateId)
      .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt));
  }

  async saveHandoffPackage(record: EpicHandoffPackageRecord): Promise<EpicHandoffPackageRecord> {
    return this.withMutex(async () => {
      const filePath = this.handoffPackagesFilePath(record.candidateId);
      const existing = (await readJson<EpicHandoffPackageRecord[]>(filePath)) ?? [];
      const next = [record, ...existing];
      await writeJsonAtomic(filePath, next);
      return record;
    });
  }

  async getHandoffPackage(
    packageId: EpicHandoffPackageId,
    productId: ProductId
  ): Promise<EpicHandoffPackageRecord | undefined> {
    const files = await fs.readdir(this.candidateApprovalsDir).catch(() => [] as string[]);
    for (const file of files) {
      if (!file.startsWith('handoff-packages-') || !file.endsWith('.json')) continue;
      const list =
        (await readJson<EpicHandoffPackageRecord[]>(path.join(this.candidateApprovalsDir, file))) ??
        [];
      const found = list.find((p) => p.id === packageId && p.productId === productId);
      if (found) return found;
    }
    return undefined;
  }

  async getHandoffPackageByDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    packageDigest: string
  ): Promise<EpicHandoffPackageRecord | undefined> {
    const list = await this.listHandoffPackages(candidateId, productId);
    return list.find((p) => p.packageDigest === packageDigest);
  }

  async listHandoffPackages(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicHandoffPackageRecord[]> {
    const existing =
      (await readJson<EpicHandoffPackageRecord[]>(this.handoffPackagesFilePath(candidateId))) ?? [];
    return existing
      .filter((p) => p.productId === productId && p.candidateId === candidateId)
      .sort((a, b) => b.packageVersion - a.packageVersion);
  }

  async getNextHandoffPackageVersion(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<number> {
    const existing = await this.listHandoffPackages(candidateId, productId);
    if (existing.length === 0) return 1;
    return Math.max(...existing.map((p) => p.packageVersion)) + 1;
  }

  private epicExportRunsFilePath(candidateId: string): string {
    return path.join(this.candidateApprovalsDir, `epic-export-runs-${candidateId}.json`);
  }

  async saveEpicExportRun(run: EpicExportRun): Promise<EpicExportRun> {
    return this.withMutex(async () => {
      const filePath = this.epicExportRunsFilePath(run.candidateId);
      const existing = (await readJson<EpicExportRun[]>(filePath)) ?? [];
      const next = [run, ...existing];
      await writeJsonAtomic(filePath, next);
      return run;
    });
  }

  async getEpicExportRun(
    runId: EpicExportRunId,
    productId: ProductId
  ): Promise<EpicExportRun | undefined> {
    const files = await fs.readdir(this.candidateApprovalsDir).catch(() => [] as string[]);
    for (const file of files) {
      if (!file.startsWith('epic-export-runs-') || !file.endsWith('.json')) continue;
      const list =
        (await readJson<EpicExportRun[]>(path.join(this.candidateApprovalsDir, file))) ?? [];
      const found = list.find((r) => r.id === runId && r.scope.productId === productId);
      if (found) return found;
    }
    return undefined;
  }

  async listEpicExportRuns(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly EpicExportRun[]> {
    const existing =
      (await readJson<EpicExportRun[]>(this.epicExportRunsFilePath(candidateId))) ?? [];
    return existing
      .filter((r) => r.scope.productId === productId && r.candidateId === candidateId)
      .sort((a, b) => b.authorizedAt.localeCompare(a.authorizedAt) || b.id.localeCompare(a.id));
  }

  private sdlcBatchManifestsFilePath(candidateId: string): string {
    return path.join(this.candidateApprovalsDir, `sdlc-batch-manifests-${candidateId}.json`);
  }

  async saveSdlcBatchManifest(record: SdlcBatchManifestRecord): Promise<SdlcBatchManifestRecord> {
    return this.withMutex(async () => {
      const filePath = this.sdlcBatchManifestsFilePath(record.candidateId);
      const existing = (await readJson<SdlcBatchManifestRecord[]>(filePath)) ?? [];
      const byDigest = existing.find((r) => r.manifestDigest === record.manifestDigest);
      if (byDigest) {
        throw new IdempotencyConflictError(record.manifestDigest, byDigest.id);
      }
      const byVersion = existing.find((r) => r.manifestVersion === record.manifestVersion);
      if (byVersion) {
        throw new IdempotencyConflictError(
          `manifestVersion:${record.manifestVersion}`,
          byVersion.id
        );
      }
      const next = [record, ...existing];
      await writeJsonAtomic(filePath, next);
      return record;
    });
  }

  async getSdlcBatchManifest(
    manifestId: SdlcBatchManifestId,
    productId: ProductId
  ): Promise<SdlcBatchManifestRecord | undefined> {
    const files = await fs.readdir(this.candidateApprovalsDir).catch(() => [] as string[]);
    for (const file of files) {
      if (!file.startsWith('sdlc-batch-manifests-') || !file.endsWith('.json')) continue;
      const list =
        (await readJson<SdlcBatchManifestRecord[]>(path.join(this.candidateApprovalsDir, file))) ??
        [];
      const found = list.find((r) => r.id === manifestId && r.productId === productId);
      if (found) return found;
    }
    return undefined;
  }

  async getSdlcBatchManifestByDigest(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId,
    manifestDigest: string
  ): Promise<SdlcBatchManifestRecord | undefined> {
    const existing =
      (await readJson<SdlcBatchManifestRecord[]>(this.sdlcBatchManifestsFilePath(candidateId))) ??
      [];
    return existing.find(
      (r) =>
        r.productId === productId &&
        r.candidateId === candidateId &&
        r.manifestDigest === manifestDigest
    );
  }

  async listSdlcBatchManifests(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<readonly SdlcBatchManifestRecord[]> {
    const existing =
      (await readJson<SdlcBatchManifestRecord[]>(this.sdlcBatchManifestsFilePath(candidateId))) ??
      [];
    return existing
      .filter((r) => r.productId === productId && r.candidateId === candidateId)
      .sort(
        (a, b) => b.manifestVersion - a.manifestVersion || b.createdAt.localeCompare(a.createdAt)
      );
  }

  async getNextSdlcBatchManifestVersion(
    candidateId: EpicCompilationCandidateId,
    productId: ProductId
  ): Promise<number> {
    const existing = await this.listSdlcBatchManifests(candidateId, productId);
    const maxVer = existing.reduce((max, r) => Math.max(max, r.manifestVersion), 0);
    return maxVer + 1;
  }
}
