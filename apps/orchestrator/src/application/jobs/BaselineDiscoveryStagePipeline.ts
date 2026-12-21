import crypto from 'node:crypto';
import {
  ArchivedScopeMutationError,
  createJobStageCheckpoint,
  CrossScopeOwnershipError,
  DomainError,
  type JobResultReference
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../ports/persistence/IRequirementsRepository.js';
import type {
  IJobStagePipeline,
  JobStageDescriptor,
  JobStageExecutionContext,
  JobStageOutcome
} from './IJobStagePipeline.js';

function sha256Json(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
}

export class BaselineDiscoveryStagePipeline implements IJobStagePipeline {
  readonly stages: readonly JobStageDescriptor[] = Object.freeze([
    {
      stageKey: 'validate-scope-and-inputs',
      stageLabel: 'Validate scope & pinned context',
      stageOrder: 0
    },
    {
      stageKey: 'prepare-discovery-baseline',
      stageLabel: 'Prepare discovery baseline inventory',
      stageOrder: 1
    },
    {
      stageKey: 'finalize-session-snapshot',
      stageLabel: 'Finalize discovery session snapshot',
      stageOrder: 2
    }
  ]);

  constructor(private readonly requirementsRepo: IRequirementsRepository) {}

  async executeStage(
    stage: JobStageDescriptor,
    context: JobStageExecutionContext
  ): Promise<JobStageOutcome> {
    context.assertActive();
    const { job } = context;

    if (stage.stageKey === 'validate-scope-and-inputs') {
      await context.reportProgress('Validating product scope and pinned context manifest');
      const product = await this.requirementsRepo.getProduct(job.scope.productId);
      if (!product) {
        throw new DomainError(`Product '${job.scope.productId}' was not found`);
      }
      if (product.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError('product', product.id, 'run discovery');
      }

      if (job.scope.kind === 'initiative') {
        const initiative = await this.requirementsRepo.getInitiative(
          job.scope.initiativeId,
          job.scope.productId
        );
        if (!initiative) {
          throw new DomainError(`Initiative '${job.scope.initiativeId}' was not found`);
        }
        if (initiative.lifecycleState === 'ARCHIVED') {
          throw new ArchivedScopeMutationError('initiative', initiative.id, 'run discovery');
        }
      }

      const resultRefs: JobResultReference[] = [];
      if (job.inputManifest.contextManifestId) {
        const manifest = await this.requirementsRepo.getContextManifest(
          job.inputManifest.contextManifestId,
          job.scope.productId
        );
        if (!manifest) {
          throw new CrossScopeOwnershipError(
            `Context manifest '${job.inputManifest.contextManifestId}' is unavailable in product '${job.scope.productId}'`
          );
        }
        if (manifest.contextHash !== job.inputManifest.contextManifestHash) {
          throw new DomainError(
            `Context manifest '${manifest.id}' hash mismatch against pinned job manifest`
          );
        }
        resultRefs.push({
          kind: 'context-manifest',
          id: manifest.id,
          digest: manifest.contextHash,
          label: `Pinned context (${manifest.completeness})`
        });
      }

      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          productId: job.scope.productId,
          contextManifestId: job.inputManifest.contextManifestId ?? null
        }),
        resultRefs,
        summary: job.inputManifest.contextManifestId
          ? `Scope verified with pinned context manifest ${job.inputManifest.contextManifestId}`
          : 'Scope and input manifest verified'
      };
    }

    if (stage.stageKey === 'prepare-discovery-baseline') {
      await context.reportProgress('Inspecting canonical requirements and findings in scope');
      if (job.scope.kind === 'initiative') {
        const [reqIds, findings] = await Promise.all([
          this.requirementsRepo.listRequirementIds(job.scope),
          this.requirementsRepo.listCandidateFindings(job.scope)
        ]);
        const openFindings = findings.filter((f) => f.disposition === 'OPEN');
        const resultRefs: JobResultReference[] = [
          ...openFindings.slice(0, 10).map((f) => ({
            kind: 'candidate-finding' as const,
            id: f.id,
            label: f.type
          }))
        ];
        return {
          kind: 'completed',
          outputDigest: sha256Json({
            stage: stage.stageKey,
            requirementCount: reqIds.length,
            findingCount: findings.length,
            openFindingCount: openFindings.length
          }),
          resultRefs,
          summary: `Baseline inventory ready (${reqIds.length} requirements, ${openFindings.length} open findings)`
        };
      }

      const sourceCount = await this.requirementsRepo.countSourcesInProduct(job.scope.productId);
      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          productId: job.scope.productId,
          sourceCount
        }),
        resultRefs: [],
        summary: `Product baseline inventory ready (${sourceCount} registered sources)`
      };
    }

    if (stage.stageKey === 'finalize-session-snapshot') {
      await context.reportProgress('Finalizing discovery session snapshot');
      const sessionRef: JobResultReference = {
        kind: 'discovery-session',
        id: job.sessionId ?? job.id,
        digest: job.inputManifest.inputDigest,
        label: 'Discovery baseline prepared'
      };
      return {
        kind: 'completed',
        outputDigest: sha256Json({
          stage: stage.stageKey,
          sessionId: job.sessionId ?? null,
          inputDigest: job.inputManifest.inputDigest
        }),
        resultRefs: [sessionRef],
        summary: 'Discovery session snapshot finalized'
      };
    }

    throw new DomainError(`Unknown discovery stage '${stage.stageKey}'`);
  }
}

export { createJobStageCheckpoint };
