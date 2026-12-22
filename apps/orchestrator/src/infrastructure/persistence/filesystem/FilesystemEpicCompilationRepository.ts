import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ActiveEpicCompilationJobExistsError,
  applySelectiveInvalidationToCandidate,
  computeCandidateDigest,
  createEpicCompilationStageOutputId,
  EpicCompilationCandidateNotFoundError,
  IdempotencyConflictError,
  isActiveEpicCompilationLifecycleStatus,
  StaleJobAttemptError,
  type BackgroundJobId,
  type EpicCompilationCandidate,
  type EpicCompilationCandidateId,
  type EpicCompilationLifecycleStatus,
  type EpicCompilationReadinessReport,
  type EpicCompilationStageKey,
  type EpicCompilationStageOutputRecord,
  type InitiativeId,
  type Instant,
  type JobAttemptId,
  type ProductId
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
  private mutex: Promise<void> = Promise.resolve();

  constructor(
    baseDir: string,
    private readonly jobRepo: IBackgroundJobRepository
  ) {
    this.candidatesDir = path.join(baseDir, 'epic-compilation', 'candidates');
    this.outputsDir = path.join(baseDir, 'epic-compilation', 'stage-outputs');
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
}
