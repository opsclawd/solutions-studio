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
  IdempotencyConflictError,
  isActiveEpicCompilationLifecycleStatus,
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
  type EpicSharedSolutionDesignRevision,
  type EpicSharedSolutionDesignRevisionId,
  type GreenfieldSeedEvidence,
  type InitiativeId,
  type Instant,
  type JobAttemptId,
  type ProductId,
  type RegisteredRepositoryId,
  type RequirementsBaselineId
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
    this.seedEvidenceDir = path.join(baseDir, 'epic-compilation', 'seed-evidence');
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
          ? { lifecycleStatus: candidate.lifecycleStatus }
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
      const next = [...existing];
      next[idx] = input.updatedRevision;
      await writeJsonAtomic(filePath, next);
      return input.updatedRevision;
    });
  }
}
