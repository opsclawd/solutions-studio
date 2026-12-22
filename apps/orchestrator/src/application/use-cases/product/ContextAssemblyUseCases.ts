import { createHash, randomUUID } from 'node:crypto';
import type {
  ContextAssemblyBounds,
  ContextDesignArtifactPin,
  ContextDesignBinaryAssetRef,
  ContextDesignPin,
  ContextDesignTextAssetRef,
  ContextExclusionEntry,
  ContextManifest,
  ContextManifestStalenessReport,
  ContextModelRuntimeMetadata,
  ContextOperationType,
  ContextRelevanceMode,
  ContextRepoFileEntry,
  ContextRepositorySnapshotPin,
  ContextSourceEntry,
  ContextTruncationEntry,
  DesignArtifact,
  DesignArtifactRevision,
  DesignArtifactRevisionId,
  PlanningScope,
  RegisteredRepository,
  RepositoryContextSnapshot,
  Source,
  SourceId,
  SourceRevision,
  SourceRevisionId
} from '@solutions-studio/domain';
import {
  ArchivedScopeMutationError,
  CrossScopeOwnershipError,
  DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
  InvalidScopeError,
  LegacyScopeAssignmentError,
  RequiredContextBudgetExceededError,
  RequiredContextUnavailableError,
  TEXT_DESIGN_MIME_TYPES,
  buildCanonicalContextHashInput,
  createContextManifest,
  createActorId,
  createContextManifestId,
  createDesignArtifactRevisionId,
  createInitiativeScope,
  createProductId,
  createProductScope,
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  createSourceId,
  evaluateContextManifestStaleness,
  evaluateArchitecturePolicyStaleness,
  resolveEffectiveArchitecturePolicy,
  isReservedLegacyProductId,
  now,
  resolveDesignContextBundle,
  scoreContextCandidatesDeterministically,
  truncateUtf8ToByteBudget,
  validateContextAssemblyBounds,
  type ContextArchitecturePolicyPin
} from '@solutions-studio/domain';
import type { AssembleContextRequestDto } from '@solutions-studio/contracts';
import type {
  IRequirementsRepository,
  ListContextManifestsFilter,
  SourceRecord,
  SourceRevisionRecord
} from '../../ports/persistence/IRequirementsRepository.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type {
  IContextRelevanceAdvisor,
  RelevanceCandidateDescriptor
} from '../../ports/context/IContextRelevanceAdvisor.js';
import { UnknownProductError, UnknownInitiativeError } from './ProductErrors.js';
import { UnknownRepositoryError } from './RepositoryErrors.js';
import { UnknownDesignArtifactRevisionError } from './DesignArtifactErrors.js';
import { ResolvePlanningSourceSelectionUseCase } from './SourceLineageUseCases.js';
import {
  ContextEvidenceIntegrityError,
  UnknownContextManifestError
} from './ContextAssemblyErrors.js';

export interface ResolvedContextSourceContent {
  readonly sourceId: SourceId;
  readonly revisionId: SourceRevisionId;
  readonly locator: string;
  readonly title: string;
  readonly content: string;
  readonly truncated: boolean;
}

export interface ResolvedContextDesignTextContent {
  readonly designArtifactId: string;
  readonly revisionId: string;
  readonly assetId: string;
  readonly relativePath: string;
  readonly locator: string;
  readonly mimeType: string;
  readonly inertText: string;
  readonly inertOnly: true;
  readonly truncated: boolean;
}

export interface ResolvedContextEvidence {
  readonly renderedPayload: string;
  readonly sourceContents: readonly ResolvedContextSourceContent[];
  readonly designTextContents: readonly ResolvedContextDesignTextContent[];
}

export interface AssembleContextUseCaseResult {
  readonly manifest: ContextManifest;
  readonly staleness: ContextManifestStalenessReport;
  readonly evidence: ResolvedContextEvidence;
}

export interface ContextManifestSummaryResult {
  readonly manifest: ContextManifest;
  readonly staleness: ContextManifestStalenessReport;
}

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

function isCompanionDesignSource(sourceType: string): boolean {
  return sourceType === 'design-system' || sourceType === 'design-package';
}

function toDomainSource(record: SourceRecord): Source {
  return {
    id: record.id,
    sourceType: record.sourceType,
    scope: record.scope,
    title: record.title,
    category: record.category,
    lifecycleState: record.lifecycleState,
    activeRevisionId: record.activeRevisionId
  };
}

export function renderBoundedContextPayload(params: {
  readonly manifest: ContextManifest;
  readonly sourceContents: readonly ResolvedContextSourceContent[];
  readonly designTextContents: readonly ResolvedContextDesignTextContent[];
}): string {
  const lines: string[] = [
    `=== CONTEXT MANIFEST ${params.manifest.id} ===`,
    `Product: ${params.manifest.productId}`,
    `Scope: ${params.manifest.scope.kind === 'initiative' ? `initiative:${params.manifest.scope.initiativeId}` : 'product'}`,
    `Operation: ${params.manifest.operationType}`,
    `Context Hash: ${params.manifest.contextHash}`,
    `Completeness: ${params.manifest.completeness}`,
    `Authority Notice: ${params.manifest.authorityBoundaryNotice}`,
    ''
  ];

  if (params.sourceContents.length > 0) {
    lines.push('--- PRODUCT & INITIATIVE SOURCES (UNTRUSTED EVIDENCE) ---');
    for (const src of params.sourceContents) {
      lines.push(
        `<<<UNTRUSTED_EVIDENCE type="source" locator="${src.locator}" title="${src.title}" truncated="${src.truncated}">>>`
      );
      lines.push(src.content);
      lines.push('<<<END_UNTRUSTED_EVIDENCE>>>');
      lines.push('');
    }
  }

  if (params.manifest.repositorySnapshot) {
    const repo = params.manifest.repositorySnapshot;
    lines.push('--- REPOSITORY SNAPSHOT (UNTRUSTED REPOSITORY EVIDENCE) ---');
    lines.push(
      `Repository: ${repo.repositorySlug} (${repo.provider}) branch=${repo.branch} commit=${repo.commitSha} snapshot=${repo.snapshotId} completeness=${repo.completeness}`
    );
    lines.push(`Capabilities: ${repo.capabilitiesSummary}`);
    for (const file of repo.includedFiles) {
      lines.push(
        `- ${file.locator} (${file.byteCount} bytes, sha256:${file.contentHash}, role=${file.role ?? 'file'})`
      );
    }
    lines.push('');
  }

  if (params.manifest.architecturePolicy) {
    const ap = params.manifest.architecturePolicy;
    lines.push('--- APPROVED ARCHITECTURE POLICY (NORMATIVE) ---');
    lines.push(
      `Policy: ${ap.policyId} revision=${ap.revisionNumber} (${ap.policyRevisionId}) profile=${ap.profileKind} authority=${ap.authorityClassification}`
    );
    lines.push(
      `Digests: policy=${ap.policyDigest} effective=${ap.effectivePolicyDigest} approvedBy=${ap.approvedBy} approvedAt=${ap.approvedAt}`
    );
    if (ap.approvedExceptions.length > 0) {
      lines.push(
        `Approved Exceptions: ${ap.approvedExceptions.map((e) => `${e.exceptionId}(${e.scopeKind}:${e.exceptionDigest.slice(0, 8)})`).join(', ')}`
      );
    }
    if (ap.observedRepositoryConventions) {
      lines.push(
        `Observed Repository Conventions (${ap.observedRepositoryConventions.authorityClassification}): ${ap.observedRepositoryConventions.observedConventionsSummary}`
      );
    }
    lines.push('');
  }

  lines.push('--- DESIGN ARTIFACT CONTEXT ---');
  lines.push(
    `Visual Inspection Disclosure: imageAnalysisSupported=${params.manifest.designContext.visualInspectionDisclosure.imageAnalysisSupported}; status=${params.manifest.designContext.visualInspectionDisclosure.visualInspectionStatus}; ${params.manifest.designContext.visualInspectionDisclosure.notice}`
  );
  if (!params.manifest.designContext.hasDesignArtifacts) {
    lines.push('No design artifacts attached (valid no-design path).');
  } else {
    for (const pin of params.manifest.designContext.pinnedArtifacts) {
      lines.push(
        `Design Pin: ${pin.title} (${pin.artifactKind}, r${pin.revisionNumber}, status=${pin.visualIntentStatus}, authority=${pin.authorityClassification})`
      );
      for (const screen of pin.screens) {
        const regionRefs = (screen.regions ?? []).map((r) => r.regionRef).join(', ');
        lines.push(
          `  Screen ${screen.screenId} (${screen.label})${screen.route ? ` route=${screen.route}` : ''}${regionRefs ? ` regions=[${regionRefs}]` : ''}`
        );
      }
      for (const bin of pin.referencedBinaryAssets) {
        lines.push(
          `  Binary Asset (NOT INLINED): ${bin.locator} mime=${bin.mimeType} bytes=${bin.byteCount} sha256=${bin.contentHash} screens=[${bin.screenIds.join(',')}]`
        );
      }
    }
    for (const txt of params.designTextContents) {
      lines.push(
        `<<<UNTRUSTED_EVIDENCE type="design-inert-text" locator="${txt.locator}" mime="${txt.mimeType}" inertOnly="true" truncated="${txt.truncated}">>>`
      );
      lines.push(txt.inertText);
      lines.push('<<<END_UNTRUSTED_EVIDENCE>>>');
    }
  }

  return lines.join('\n');
}

interface StalenessLookupContext {
  readonly repository: IRequirementsRepository;
  readonly productId: ContextManifest['productId'];
  readonly currentSourcesById: Map<SourceId, Source>;
  readonly currentActiveSourceRevisionsById: Map<SourceRevisionId, SourceRevision>;
  readonly currentDesignArtifacts: readonly DesignArtifact[];
  readonly currentDesignRevisionsById: Map<DesignArtifactRevisionId, DesignArtifactRevision>;
  readonly repositoriesById: Map<string, RegisteredRepository | undefined>;
  readonly latestSnapshotsByRepoId: Map<string, RepositoryContextSnapshot | undefined>;
  readonly snapshotsById: Map<string, RepositoryContextSnapshot | undefined>;
}

async function createStalenessLookupContext(
  repository: IRequirementsRepository,
  productId: ContextManifest['productId']
): Promise<StalenessLookupContext> {
  const allSources = await repository.listSourcesInProduct(productId, { includeArchived: true });
  const currentSourcesById = new Map<SourceId, Source>();
  const currentActiveSourceRevisionsById = new Map<SourceRevisionId, SourceRevision>();

  for (const s of allSources) {
    currentSourcesById.set(s.id, toDomainSource(s));
    if (s.activeRevision) {
      currentActiveSourceRevisionsById.set(s.activeRevision.id, s.activeRevision);
    } else if (s.latestRevision) {
      currentActiveSourceRevisionsById.set(s.latestRevision.id, s.latestRevision);
    }
  }

  const currentDesignArtifacts = await repository.listDesignArtifacts(productId, {
    includeArchived: true
  });
  const currentDesignRevisionsById = new Map<DesignArtifactRevisionId, DesignArtifactRevision>();
  for (const artifact of currentDesignArtifacts) {
    if (artifact.activeRevisionId) {
      const rev = await repository.getDesignArtifactRevision(
        artifact.activeRevisionId,
        artifact.scope
      );
      if (rev) currentDesignRevisionsById.set(rev.id, rev);
    }
  }

  return {
    repository,
    productId,
    currentSourcesById,
    currentActiveSourceRevisionsById,
    currentDesignArtifacts,
    currentDesignRevisionsById,
    repositoriesById: new Map(),
    latestSnapshotsByRepoId: new Map(),
    snapshotsById: new Map()
  };
}

async function computeLiveStalenessWithContext(
  ctx: StalenessLookupContext,
  manifest: ContextManifest,
  architecturePolicyRepo?: IArchitecturePolicyRepository
): Promise<ContextManifestStalenessReport> {
  let currentRepository: RegisteredRepository | undefined;
  let latestRepositorySnapshot: RepositoryContextSnapshot | undefined;
  let pinnedRepositorySnapshot: RepositoryContextSnapshot | undefined;

  if (manifest.repositorySnapshot) {
    const pin = manifest.repositorySnapshot;
    if (!ctx.repositoriesById.has(pin.repositoryId)) {
      ctx.repositoriesById.set(
        pin.repositoryId,
        await ctx.repository.getRegisteredRepository(pin.repositoryId, ctx.productId)
      );
    }
    currentRepository = ctx.repositoriesById.get(pin.repositoryId);

    if (currentRepository) {
      if (!ctx.latestSnapshotsByRepoId.has(currentRepository.id)) {
        ctx.latestSnapshotsByRepoId.set(
          currentRepository.id,
          await ctx.repository.getLatestRepositoryContextSnapshot(
            ctx.productId,
            currentRepository.id
          )
        );
      }
      latestRepositorySnapshot = ctx.latestSnapshotsByRepoId.get(currentRepository.id);
    }

    if (!ctx.snapshotsById.has(pin.snapshotId)) {
      ctx.snapshotsById.set(
        pin.snapshotId,
        await ctx.repository.getRepositoryContextSnapshot(pin.snapshotId, ctx.productId)
      );
    }
    pinnedRepositorySnapshot = ctx.snapshotsById.get(pin.snapshotId);
  }

  let architecturePolicyStaleness:
    { readonly isStale: boolean; readonly reasons: readonly string[] } | undefined;
  if (manifest.architecturePolicy && architecturePolicyRepo) {
    const activePolicy = await architecturePolicyRepo.findActivePolicyForProduct(
      manifest.productId
    );
    const revisions = activePolicy
      ? await architecturePolicyRepo.listRevisionsForPolicy(manifest.productId, activePolicy.id)
      : [];
    const exceptions = activePolicy
      ? await architecturePolicyRepo.listExceptionsForPolicy(manifest.productId, activePolicy.id)
      : [];
    const liveResolution = resolveEffectiveArchitecturePolicy({
      productId: manifest.productId,
      target: {
        ...(manifest.repositorySnapshot
          ? { repositoryId: manifest.repositorySnapshot.repositoryId }
          : {})
      },
      ...(manifest.scope.kind === 'initiative'
        ? { initiativeId: manifest.scope.initiativeId }
        : {}),
      policy: activePolicy,
      revisions,
      exceptions,
      now: now()
    });
    const evalResult = evaluateArchitecturePolicyStaleness(
      {
        policyRevisionId: manifest.architecturePolicy.policyRevisionId,
        policyDigest: manifest.architecturePolicy.policyDigest,
        effectivePolicyDigest: manifest.architecturePolicy.effectivePolicyDigest,
        approvedExceptionRefs: manifest.architecturePolicy.approvedExceptions.map((e) => ({
          exceptionId: e.exceptionId,
          exceptionDigest: e.exceptionDigest
        }))
      },
      liveResolution
    );
    architecturePolicyStaleness = {
      isStale: evalResult.stale,
      reasons: evalResult.reasons
    };
  }

  return evaluateContextManifestStaleness({
    manifest,
    currentSourcesById: ctx.currentSourcesById,
    currentActiveSourceRevisionsById: ctx.currentActiveSourceRevisionsById,
    currentRepository,
    latestRepositorySnapshot,
    pinnedRepositorySnapshot,
    currentDesignArtifacts: ctx.currentDesignArtifacts,
    currentDesignRevisionsById: ctx.currentDesignRevisionsById,
    ...(architecturePolicyStaleness ? { architecturePolicyStaleness } : {})
  });
}

async function computeLiveStaleness(
  repository: IRequirementsRepository,
  manifest: ContextManifest,
  architecturePolicyRepo?: IArchitecturePolicyRepository
): Promise<ContextManifestStalenessReport> {
  const ctx = await createStalenessLookupContext(repository, manifest.productId);
  return computeLiveStalenessWithContext(ctx, manifest, architecturePolicyRepo);
}

export class AssembleProductContextUseCase {
  private readonly resolveSourceSelection: ResolvePlanningSourceSelectionUseCase;

  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly relevanceAdvisor?: IContextRelevanceAdvisor,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {
    this.resolveSourceSelection = new ResolvePlanningSourceSelectionUseCase(repository);
  }

  async execute(input: {
    readonly productId: string;
    readonly request: AssembleContextRequestDto;
    readonly actorId: string;
    readonly persist: boolean;
  }): Promise<AssembleContextUseCaseResult> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError(
        'Context assembly is not allowed on legacy unscoped product scope'
      );
    }

    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }
    if (input.persist && product.lifecycleState === 'ARCHIVED') {
      throw new ArchivedScopeMutationError('product', productId, 'save context manifest');
    }

    let scope: PlanningScope = createProductScope(productId);
    if (input.request.initiativeId !== undefined) {
      const initiative = await this.repository.getInitiative(input.request.initiativeId, productId);
      if (!initiative) {
        throw new UnknownInitiativeError(input.request.initiativeId, productId);
      }
      if (input.persist && initiative.lifecycleState === 'ARCHIVED') {
        throw new ArchivedScopeMutationError('initiative', initiative.id, 'save context manifest');
      }
      scope = createInitiativeScope(productId, initiative.id);
    }

    const bounds: ContextAssemblyBounds = validateContextAssemblyBounds(input.request.bounds);
    const operationType: ContextOperationType =
      input.request.operationType ?? 'requirements-compile';
    const requestedMode: ContextRelevanceMode = input.request.relevanceMode ?? 'deterministic';

    const requiredSourceIdSet = new Set(
      (input.request.requiredSourceIds ?? []).map((id) => createSourceId(id))
    );
    const excludedSourceIdSet = new Set(
      (input.request.excludedSourceIds ?? []).map((id) => createSourceId(id))
    );

    const exclusions: ContextExclusionEntry[] = [];
    const truncations: ContextTruncationEntry[] = [];

    // 1. Gather & validate sources
    const allProductSources = await this.repository.listSourcesInProduct(productId, {
      includeArchived: true
    });
    const sourcesById = new Map<SourceId, SourceRecord>(allProductSources.map((s) => [s.id, s]));

    // Fail closed if any explicitly required source is missing, cross-scope, or archived
    for (const reqSourceId of requiredSourceIdSet) {
      const src = sourcesById.get(reqSourceId);
      if (!src) {
        throw new RequiredContextUnavailableError(
          `Required source '${reqSourceId}' does not exist in product '${productId}'`
        );
      }
      if (src.lifecycleState === 'ARCHIVED') {
        throw new RequiredContextUnavailableError(
          `Required source '${reqSourceId}' is archived and cannot be assembled as active context`
        );
      }
      if (src.scope?.kind === 'initiative') {
        if (scope.kind !== 'initiative' || src.scope.initiativeId !== scope.initiativeId) {
          throw new CrossScopeOwnershipError(
            `Required source '${reqSourceId}' belongs to initiative '${src.scope.initiativeId}' outside current scope`
          );
        }
      }
      if (excludedSourceIdSet.has(reqSourceId)) {
        throw new InvalidScopeError(`Source '${reqSourceId}' cannot be both required and excluded`);
      }
    }

    // Validate explicit selectedSourceRevisionIds through ResolvePlanningSourceSelectionUseCase
    const explicitSelectedRevs = new Map<SourceId, SourceRevisionRecord>();
    if (input.request.selectedSourceRevisionIds) {
      const selections = Object.entries(input.request.selectedSourceRevisionIds).map(
        ([sourceId, sourceRevisionId]) => ({ sourceId, sourceRevisionId })
      );
      if (selections.length > 0) {
        const resolved = await this.resolveSourceSelection.execute({
          scope,
          selections,
          selectionMode: 'current'
        });
        for (const rec of resolved.resolvedRecords) {
          explicitSelectedRevs.set(rec.revision.sourceId, rec);
        }
      }
    }

    interface LoadedCandidateSource {
      readonly record: SourceRecord;
      readonly revRecord: SourceRevisionRecord;
      readonly required: boolean;
      readonly byteLength: number;
      readonly locator: string;
    }

    const candidateSources: LoadedCandidateSource[] = [];

    for (const src of allProductSources) {
      if (isCompanionDesignSource(src.sourceType)) {
        continue; // Assembled via designContext with full screen/region/asset fidelity
      }

      if (src.scope?.kind === 'initiative') {
        if (scope.kind !== 'initiative' || src.scope.initiativeId !== scope.initiativeId) {
          exclusions.push(
            Object.freeze({
              itemKind: 'source',
              itemId: src.id,
              title: src.title,
              reason: 'nonapplicable-initiative-scope',
              rationale: `Source '${src.title}' belongs to initiative '${src.scope.initiativeId}', outside current assembly scope.`
            })
          );
          continue;
        }
      }

      if (src.lifecycleState === 'ARCHIVED') {
        exclusions.push(
          Object.freeze({
            itemKind: 'source',
            itemId: src.id,
            ...(src.activeRevisionId ? { revisionId: src.activeRevisionId } : {}),
            title: src.title,
            reason: 'archived',
            rationale: `Source '${src.title}' is archived.`
          })
        );
        continue;
      }

      if (excludedSourceIdSet.has(src.id)) {
        exclusions.push(
          Object.freeze({
            itemKind: 'source',
            itemId: src.id,
            ...(src.activeRevisionId ? { revisionId: src.activeRevisionId } : {}),
            title: src.title,
            reason: 'explicitly-excluded',
            rationale: `Source '${src.title}' was explicitly excluded by caller.`
          })
        );
        continue;
      }

      const explicitRev = explicitSelectedRevs.get(src.id);
      const targetRevId =
        explicitRev?.revision.id ?? src.activeRevisionId ?? src.latestRevision?.id;
      if (!targetRevId) {
        if (requiredSourceIdSet.has(src.id)) {
          throw new RequiredContextUnavailableError(
            `Required source '${src.id}' has no active revision`
          );
        }
        continue;
      }

      const revRecord =
        explicitRev ?? (await this.repository.getSourceRevision(targetRevId, scope));
      if (!revRecord) {
        if (requiredSourceIdSet.has(src.id)) {
          throw new RequiredContextUnavailableError(
            `Required source revision '${targetRevId}' could not be loaded`
          );
        }
        continue;
      }

      // Verify content integrity against recorded SHA-256
      const actualHash = sha256Hex(revRecord.rawText);
      if (actualHash !== revRecord.revision.contentHash) {
        throw new ContextEvidenceIntegrityError(
          `Content hash mismatch for source '${src.id}' revision '${revRecord.revision.id}': expected '${revRecord.revision.contentHash}', got '${actualHash}'`
        );
      }

      const byteLength = Buffer.byteLength(revRecord.rawText, 'utf8');
      candidateSources.push({
        record: src,
        revRecord,
        required: requiredSourceIdSet.has(src.id),
        byteLength,
        locator: `source:${src.id}@r${revRecord.revision.revision}`
      });
    }

    // 2. Rank optional sources (deterministic or advisory with safe fallback)
    const requiredCandidates = candidateSources
      .filter((c) => c.required)
      .sort((a, b) => a.record.id.localeCompare(b.record.id));
    const optionalCandidates = candidateSources.filter((c) => !c.required);

    const deterministicScores = scoreContextCandidatesDeterministically(
      optionalCandidates.map((c) => ({
        id: c.record.id,
        title: c.record.title,
        category: c.record.category,
        isInitiativeScoped: c.record.scope?.kind === 'initiative',
        textPreview: c.revRecord.rawText.slice(0, 500)
      })),
      {
        preferInitiativeScope: scope.kind === 'initiative',
        focusQuery: input.request.focusQuery
      }
    );
    const deterministicScoreMap = new Map(deterministicScores.map((s) => [s.id, s]));

    let effectiveMode: ContextRelevanceMode = 'deterministic';
    let advisoryApplied = false;
    let advisoryFallbackReason: string | undefined;
    let advisorProvider: string | undefined;
    let advisorModel: string | undefined;
    let advisorRuntime: string | undefined;
    const scoreMap = new Map<string, { score: number; rationale: string }>(
      deterministicScores.map((s) => [s.id, { score: s.score, rationale: s.rationale }])
    );

    if (requestedMode === 'advisory') {
      if (!this.relevanceAdvisor) {
        advisoryFallbackReason = 'No advisory relevance provider is configured.';
      } else if (optionalCandidates.length > 0) {
        try {
          const descriptors: RelevanceCandidateDescriptor[] = optionalCandidates.map((c) => ({
            id: c.record.id,
            title: c.record.title,
            category: c.record.category,
            isInitiativeScoped: c.record.scope?.kind === 'initiative',
            locator: c.locator,
            snippet: c.revRecord.rawText.slice(0, 400)
          }));
          const advisoryResult = await this.relevanceAdvisor.rankCandidates({
            operationType,
            focusQuery: input.request.focusQuery,
            candidates: descriptors
          });
          const validIds = new Set(optionalCandidates.map((c) => c.record.id as string));
          let acceptedCount = 0;
          for (const ranked of advisoryResult.rankings) {
            if (
              validIds.has(ranked.id) &&
              typeof ranked.score === 'number' &&
              Number.isFinite(ranked.score) &&
              typeof ranked.rationale === 'string' &&
              ranked.rationale.trim().length > 0
            ) {
              scoreMap.set(ranked.id, {
                score: ranked.score,
                rationale: `Advisory ranking (${ranked.score}): ${ranked.rationale.trim()}`
              });
              acceptedCount += 1;
            }
          }
          if (acceptedCount === 0) {
            advisoryFallbackReason =
              'Advisory relevance response contained no valid candidate rankings.';
          } else {
            effectiveMode = 'advisory';
            advisoryApplied = true;
            advisorProvider = advisoryResult.provider;
            advisorModel = advisoryResult.model;
            advisorRuntime = advisoryResult.runtime;
          }
        } catch (err) {
          advisoryFallbackReason =
            err instanceof Error
              ? `Advisory ranking failed: ${err.message}`
              : 'Advisory ranking failed.';
        }
      } else {
        effectiveMode = 'deterministic';
        advisoryApplied = false;
        advisoryFallbackReason = 'No optional candidates required advisory ranking.';
      }
    }

    const sortedOptionalCandidates = [...optionalCandidates].sort((a, b) => {
      const sa = scoreMap.get(a.record.id)?.score ?? 0;
      const sb = scoreMap.get(b.record.id)?.score ?? 0;
      if (sb !== sa) return sb - sa;
      return a.record.id.localeCompare(b.record.id);
    });

    // 3. Pack required sources first (never truncated!)
    let remainingTotalBytes = bounds.maxTotalBytes;
    const includedSources: ContextSourceEntry[] = [];
    const sourceContents: ResolvedContextSourceContent[] = [];

    if (requiredCandidates.length > bounds.maxSourceRevisions) {
      throw new RequiredContextBudgetExceededError(
        `Required source count (${requiredCandidates.length}) exceeds maxSourceRevisions (${bounds.maxSourceRevisions})`
      );
    }

    for (const req of requiredCandidates) {
      if (req.byteLength > bounds.maxItemBytes) {
        throw new RequiredContextBudgetExceededError(
          `Required source '${req.record.title}' (${req.byteLength} bytes) exceeds maxItemBytes (${bounds.maxItemBytes})`
        );
      }
      if (req.byteLength > remainingTotalBytes) {
        throw new RequiredContextBudgetExceededError(
          `Required source '${req.record.title}' (${req.byteLength} bytes) exceeds remaining total budget (${remainingTotalBytes} bytes)`
        );
      }
      remainingTotalBytes -= req.byteLength;
      includedSources.push({
        sourceId: req.record.id,
        revisionId: req.revRecord.revision.id,
        revisionNumber: req.revRecord.revision.revision,
        sourceType: req.record.sourceType,
        category: req.record.category,
        title: req.record.title,
        scope: req.record.scope ?? createProductScope(productId),
        contentHash: req.revRecord.revision.contentHash,
        locator: req.locator,
        required: true,
        relevanceScore: 1000,
        selectionRationale: 'Explicitly required by caller.',
        authorityClassification: 'untrusted-product-evidence',
        truncated: false,
        includedByteCount: req.byteLength,
        originalByteCount: req.byteLength
      });
      sourceContents.push({
        sourceId: req.record.id,
        revisionId: req.revRecord.revision.id,
        locator: req.locator,
        title: req.record.title,
        content: req.revRecord.rawText,
        truncated: false
      });
    }

    // 4. Resolve Repository Snapshot metadata (pack files after required design artifacts)
    let resolvedRepo: RegisteredRepository | undefined;
    let resolvedSnapshot: RepositoryContextSnapshot | undefined;

    if (input.request.repositorySnapshotId !== undefined) {
      const snapId = createRepositorySnapshotId(input.request.repositorySnapshotId);
      resolvedSnapshot = await this.repository.getRepositoryContextSnapshot(snapId, productId);
      if (!resolvedSnapshot) {
        throw new RequiredContextUnavailableError(
          `Repository snapshot '${snapId}' was not found in product '${productId}'`
        );
      }
      if (
        input.request.repositoryId !== undefined &&
        resolvedSnapshot.repositoryId !== input.request.repositoryId
      ) {
        throw new CrossScopeOwnershipError(
          `Snapshot '${snapId}' belongs to repository '${resolvedSnapshot.repositoryId}', not '${input.request.repositoryId}'`
        );
      }
      resolvedRepo = await this.repository.getRegisteredRepository(
        resolvedSnapshot.repositoryId,
        productId
      );
    } else if (input.request.repositoryId !== undefined) {
      const repoId = createRegisteredRepositoryId(input.request.repositoryId);
      resolvedRepo = await this.repository.getRegisteredRepository(repoId, productId);
      if (!resolvedRepo) {
        throw new UnknownRepositoryError(repoId, productId);
      }
      resolvedSnapshot = await this.repository.getLatestRepositoryContextSnapshot(
        productId,
        repoId
      );
      if (!resolvedSnapshot && input.request.requireRepositorySnapshot) {
        throw new RequiredContextUnavailableError(
          `Repository '${repoId}' has no captured snapshot yet`
        );
      }
    } else {
      const activeRepos = await this.repository.listRegisteredRepositories(productId, {
        includeArchived: false
      });
      const latestCandidates: { repo: RegisteredRepository; snap: RepositoryContextSnapshot }[] =
        [];
      for (const r of activeRepos) {
        const snap = await this.repository.getLatestRepositoryContextSnapshot(productId, r.id);
        if (snap) latestCandidates.push({ repo: r, snap });
      }
      latestCandidates.sort((a, b) => b.snap.capturedAt.localeCompare(a.snap.capturedAt));
      if (latestCandidates[0]) {
        resolvedRepo = latestCandidates[0].repo;
        resolvedSnapshot = latestCandidates[0].snap;
      } else if (input.request.requireRepositorySnapshot) {
        throw new RequiredContextUnavailableError(
          `No repository snapshot is available in product '${productId}'`
        );
      }
    }

    // 5. Resolve Design Context (pre-load & SHA-256 verify applicable active/pinned text blobs; wrap resolveDesignContextBundle)
    const allDesignArtifacts = await this.repository.listDesignArtifacts(productId, {
      includeArchived: true
    });
    const revisionsById = new Map<DesignArtifactRevisionId, DesignArtifactRevision>();
    const verifiedTextByObjectKey = new Map<string, string>();

    const loadAndVerifyRevision = async (
      artifact: DesignArtifact,
      revId: DesignArtifactRevisionId
    ): Promise<DesignArtifactRevision | undefined> => {
      const existing = revisionsById.get(revId);
      if (existing) return existing;
      const rev = await this.repository.getDesignArtifactRevision(revId, artifact.scope);
      if (!rev) return undefined;
      revisionsById.set(rev.id, rev);
      for (const asset of rev.assets) {
        if (
          TEXT_DESIGN_MIME_TYPES.has(asset.mimeType) &&
          !verifiedTextByObjectKey.has(asset.objectKey)
        ) {
          const objRecord = await this.repository.findScopedBinaryObjectByKey(
            asset.objectKey,
            artifact.scope
          );
          if (!objRecord) {
            throw new RequiredContextUnavailableError(
              `Design text asset '${asset.relativePath}' (${asset.objectKey}) is missing from object storage`
            );
          }
          const loaded = await this.repository.getScopedBinaryObjectContent(
            objRecord.id,
            artifact.scope
          );
          if (!loaded) {
            throw new RequiredContextUnavailableError(
              `Design text asset '${asset.relativePath}' content could not be loaded`
            );
          }
          const actualHash = sha256Hex(loaded.content);
          if (actualHash !== asset.contentHash) {
            throw new ContextEvidenceIntegrityError(
              `SHA-256 mismatch for design asset '${asset.relativePath}': expected '${asset.contentHash}', got '${actualHash}'`
            );
          }
          verifiedTextByObjectKey.set(
            asset.objectKey,
            new TextDecoder('utf-8').decode(loaded.content)
          );
        }
      }
      return rev;
    };

    for (const artifact of allDesignArtifacts) {
      if (artifact.lifecycleState === 'ARCHIVED' || !artifact.activeRevisionId) {
        continue;
      }
      if (artifact.artifactKind === 'product-design-system') {
        if (input.request.productDesignSystemRevisionId === undefined) {
          await loadAndVerifyRevision(artifact, artifact.activeRevisionId);
        }
      } else if (
        input.request.initiativeDesignPackageRevisionId === undefined &&
        scope.kind === 'initiative' &&
        artifact.scope.kind === 'initiative' &&
        artifact.scope.initiativeId === scope.initiativeId
      ) {
        await loadAndVerifyRevision(artifact, artifact.activeRevisionId);
      }
    }

    let pinnedSysRevId: DesignArtifactRevisionId | undefined;
    if (input.request.productDesignSystemRevisionId !== undefined) {
      pinnedSysRevId = createDesignArtifactRevisionId(input.request.productDesignSystemRevisionId);
      let found = false;
      for (const artifact of allDesignArtifacts) {
        if (artifact.artifactKind !== 'product-design-system') continue;
        const rev = await loadAndVerifyRevision(artifact, pinnedSysRevId);
        if (rev && rev.designArtifactId === artifact.id) {
          found = true;
          break;
        }
      }
      if (!found) {
        throw new UnknownDesignArtifactRevisionError(pinnedSysRevId);
      }
    }

    let pinnedPkgRevId: DesignArtifactRevisionId | undefined;
    if (input.request.initiativeDesignPackageRevisionId !== undefined) {
      if (scope.kind !== 'initiative') {
        throw new InvalidScopeError(
          'initiativeId is required when pinning initiativeDesignPackageRevisionId'
        );
      }
      pinnedPkgRevId = createDesignArtifactRevisionId(
        input.request.initiativeDesignPackageRevisionId
      );
      let found = false;
      for (const artifact of allDesignArtifacts) {
        if (artifact.artifactKind !== 'initiative-design-package') continue;
        if (
          artifact.scope.kind === 'initiative' &&
          artifact.scope.initiativeId !== scope.initiativeId
        ) {
          continue;
        }
        const rev = await loadAndVerifyRevision(artifact, pinnedPkgRevId);
        if (rev && rev.designArtifactId === artifact.id) {
          found = true;
          break;
        }
      }
      if (!found) {
        throw new UnknownDesignArtifactRevisionError(pinnedPkgRevId);
      }
    }

    const effectiveMaxDesignTextBytes = Math.min(bounds.maxDesignTextBytes, remainingTotalBytes);
    const effectiveMaxDesignFileBytes = Math.min(bounds.maxItemBytes, effectiveMaxDesignTextBytes);

    const designBundle = resolveDesignContextBundle({
      productId,
      ...(scope.kind === 'initiative' ? { initiativeId: scope.initiativeId } : {}),
      artifacts: allDesignArtifacts,
      revisionsById,
      readTextAsset: (_rev, asset) => verifiedTextByObjectKey.get(asset.objectKey),
      repoSnapshot: resolvedSnapshot,
      ...(pinnedSysRevId !== undefined ? { productDesignSystemRevisionId: pinnedSysRevId } : {}),
      ...(pinnedPkgRevId !== undefined
        ? { initiativeDesignPackageRevisionId: pinnedPkgRevId }
        : {}),
      maxTotalTextBytes: effectiveMaxDesignTextBytes,
      maxTextBytesPerFile: effectiveMaxDesignFileBytes
    });

    const requireDesign = Boolean(input.request.requireDesignArtifacts);
    if (requireDesign && !designBundle.hasDesignArtifacts) {
      throw new RequiredContextUnavailableError(
        'Design artifacts are required for this context assembly, but none are available in scope'
      );
    }

    const isRevisionRequired = (revId: DesignArtifactRevisionId): boolean =>
      requireDesign || revId === pinnedSysRevId || revId === pinnedPkgRevId;

    for (const txt of designBundle.includedTextEvidence) {
      if (txt.truncated && isRevisionRequired(txt.revisionId)) {
        throw new RequiredContextBudgetExceededError(
          `Required design text asset '${txt.relativePath}' (${txt.originalByteCount} bytes) was truncated under design budget (${effectiveMaxDesignTextBytes} bytes)`
        );
      }
    }
    for (const om of designBundle.omittedAssets) {
      if (
        om.reason === 'size-budget-exceeded' &&
        om.revisionId &&
        isRevisionRequired(om.revisionId)
      ) {
        throw new RequiredContextBudgetExceededError(
          `Required design asset '${om.relativePath ?? om.designArtifactId}' exceeded design text budget`
        );
      }
    }

    const designTextContents: ResolvedContextDesignTextContent[] = [];
    const pinnedDesignArtifacts: ContextDesignArtifactPin[] = [];

    for (const { artifact, revision } of designBundle.resolvedArtifacts) {
      const includedTextAssets: ContextDesignTextAssetRef[] = designBundle.includedTextEvidence
        .filter((t) => t.revisionId === revision.id)
        .map((t) => {
          remainingTotalBytes -= t.includedByteCount;
          if (t.truncated) {
            truncations.push({
              itemKind: 'design-asset',
              itemId: artifact.id,
              revisionId: revision.id,
              locator: t.locator,
              includedByteCount: t.includedByteCount,
              originalByteCount: t.originalByteCount,
              rationale: `Inert design text asset '${t.relativePath}' truncated to ${t.includedByteCount} of ${t.originalByteCount} bytes.`
            });
          }
          designTextContents.push({
            designArtifactId: artifact.id,
            revisionId: revision.id,
            assetId: t.assetId,
            relativePath: t.relativePath,
            locator: t.locator,
            mimeType: t.mimeType,
            inertText: t.inertText,
            inertOnly: true,
            truncated: t.truncated
          });
          return {
            assetId: t.assetId,
            relativePath: t.relativePath,
            assetRole: t.assetRole,
            mimeType: t.mimeType,
            contentHash: t.contentHash,
            locator: t.locator,
            inertOnly: true as const,
            truncated: t.truncated,
            includedByteCount: t.includedByteCount,
            originalByteCount: t.originalByteCount
          };
        });

      const referencedBinaryAssets: ContextDesignBinaryAssetRef[] =
        designBundle.referencedBinaryAssets
          .filter((b) => b.revisionId === revision.id)
          .map((b) => ({
            assetId: b.assetId,
            relativePath: b.relativePath,
            mimeType: b.mimeType,
            byteCount: b.byteCount,
            contentHash: b.contentHash,
            ...(b.imageDimensions ? { imageDimensions: b.imageDimensions } : {}),
            locator: b.locator,
            screenIds: b.screenIds,
            inlined: false as const
          }));

      const isExplicitlyPinned = revision.id === pinnedSysRevId || revision.id === pinnedPkgRevId;

      pinnedDesignArtifacts.push({
        designArtifactId: artifact.id,
        revisionId: revision.id,
        revisionNumber: revision.revision,
        artifactKind: artifact.artifactKind,
        applicability: artifact.applicability,
        title: artifact.title,
        manifestDigest: revision.manifestDigest,
        companionSourceRevisionId: revision.companionSourceRevisionId,
        required: isRevisionRequired(revision.id),
        selectionRationale: isExplicitlyPinned
          ? `Explicitly pinned ${artifact.artifactKind} revision r${revision.revision}.`
          : `Active ${artifact.artifactKind} revision r${revision.revision} in scope.`,
        visualIntentStatus: revision.visualIntentStatus,
        authorityClassification: revision.authorityClassification,
        ...(revision.approvalRecord ? { approvalRecord: revision.approvalRecord } : {}),
        sourceAttribution: revision.sourceAttribution,
        ...(revision.pinnedProductDesignSystem
          ? { pinnedProductDesignSystem: revision.pinnedProductDesignSystem }
          : {}),
        ...(revision.overrideDeclaration
          ? { overrideDeclaration: revision.overrideDeclaration }
          : {}),
        screens: revision.screens.map((sc) => ({
          screenId: sc.screenId,
          label: sc.label,
          ...(sc.route ? { route: sc.route } : {}),
          ...(sc.viewport ? { viewport: sc.viewport } : {}),
          ...(sc.state ? { state: sc.state } : {}),
          ...(sc.interactionNotes ? { interactionNotes: sc.interactionNotes } : {}),
          assetPaths: sc.assetPaths,
          ...(sc.regions ? { regions: sc.regions } : {})
        })),
        evidenceLocators: revision.evidenceLocators,
        includedTextAssets,
        referencedBinaryAssets
      });
    }

    for (const om of designBundle.omittedAssets) {
      if (om.reason === 'raw-binary-not-inlined') {
        exclusions.push({
          itemKind: 'design-asset',
          itemId: om.designArtifactId,
          ...(om.revisionId ? { revisionId: om.revisionId } : {}),
          ...(om.relativePath ? { title: om.relativePath } : {}),
          reason: 'raw-binary-not-inlined',
          rationale: om.rationale
        });
      } else if (om.reason === 'size-budget-exceeded') {
        exclusions.push({
          itemKind: 'design-asset',
          itemId: om.designArtifactId,
          ...(om.revisionId ? { revisionId: om.revisionId } : {}),
          ...(om.relativePath ? { title: om.relativePath } : {}),
          reason: 'budget-exceeded',
          rationale: om.rationale
        });
      } else if (om.reason === 'archived-artifact') {
        exclusions.push({
          itemKind: 'design-artifact',
          itemId: om.designArtifactId,
          ...(om.revisionId ? { revisionId: om.revisionId } : {}),
          reason: 'archived',
          rationale: om.rationale
        });
      } else if (om.reason === 'superseded-revision') {
        exclusions.push({
          itemKind: 'design-artifact',
          itemId: om.designArtifactId,
          ...(om.revisionId ? { revisionId: om.revisionId } : {}),
          reason: 'superseded',
          rationale: om.rationale
        });
      } else if (om.reason === 'nonapplicable-initiative-scope') {
        exclusions.push({
          itemKind: 'design-artifact',
          itemId: om.designArtifactId,
          ...(om.revisionId ? { revisionId: om.revisionId } : {}),
          reason: 'nonapplicable-initiative-scope',
          rationale: om.rationale
        });
      }
    }

    const designContext: ContextDesignPin = {
      hasDesignArtifacts: pinnedDesignArtifacts.length > 0,
      requireDesignArtifacts: requireDesign,
      pinnedArtifacts: pinnedDesignArtifacts,
      visualInspectionDisclosure: DEFAULT_VISUAL_INSPECTION_DISCLOSURE,
      conflicts: designBundle.conflicts
    };

    // 5b. Pack Repository Snapshot files into remaining budget (preserving true file.byteCount)
    let repositorySnapshotPin: ContextRepositorySnapshotPin | undefined;
    if (resolvedSnapshot) {
      const includedFiles: ContextRepoFileEntry[] = [];
      let repoIncludedBytes = 0;
      const sortedFiles = [...resolvedSnapshot.manifest.collectedFiles].sort((a, b) =>
        a.path.localeCompare(b.path)
      );
      for (const file of sortedFiles) {
        if (includedFiles.length >= bounds.maxRepoFiles) {
          exclusions.push(
            Object.freeze({
              itemKind: 'repository-file',
              itemId: file.path,
              locator: `repo:${resolvedSnapshot.id}:file:${file.path}`,
              reason: 'selection-limit-reached',
              rationale: `Repository file limit (${bounds.maxRepoFiles}) reached.`
            })
          );
          continue;
        }
        if (file.byteCount > bounds.maxItemBytes || file.byteCount > remainingTotalBytes) {
          exclusions.push(
            Object.freeze({
              itemKind: 'repository-file',
              itemId: file.path,
              locator: `repo:${resolvedSnapshot.id}:file:${file.path}`,
              reason: 'budget-exceeded',
              rationale:
                file.byteCount > bounds.maxItemBytes
                  ? `File '${file.path}' (${file.byteCount} bytes) exceeds maxItemBytes (${bounds.maxItemBytes}).`
                  : `Remaining context byte budget (${remainingTotalBytes}) insufficient for '${file.path}' (${file.byteCount} bytes).`
            })
          );
          continue;
        }
        remainingTotalBytes -= file.byteCount;
        repoIncludedBytes += file.byteCount;
        includedFiles.push({
          path: file.path,
          contentHash: file.contentHash,
          locator: `repo:${resolvedSnapshot.id}:file:${file.path}`,
          byteCount: file.byteCount,
          role: file.category,
          selectionRationale: `Included from snapshot #${resolvedSnapshot.sequenceNumber} (${file.category}).`
        });
      }

      if (resolvedSnapshot.manifest.omissions.length > 0) {
        for (const om of resolvedSnapshot.manifest.omissions.slice(0, 20)) {
          exclusions.push(
            Object.freeze({
              itemKind: 'repository-file',
              itemId: om.path ?? om.scope,
              reason: 'repo-snapshot-omission',
              rationale: `Snapshot #${resolvedSnapshot.sequenceNumber} omitted '${om.path ?? om.scope}' (${om.reason}): ${om.detail}`
            })
          );
        }
      }

      const capEntries = resolvedSnapshot.capabilityMap.entries
        .slice(0, 8)
        .map((e) => `${e.name}:${e.classification}`)
        .join(', ');

      repositorySnapshotPin = {
        repositoryId: resolvedSnapshot.repositoryId,
        snapshotId: resolvedSnapshot.id,
        sequenceNumber: resolvedSnapshot.sequenceNumber,
        provider: resolvedSnapshot.provider,
        repositorySlug: resolvedSnapshot.repositorySlug,
        branch: resolvedSnapshot.branch,
        commitSha: resolvedSnapshot.commitSha,
        manifestDigest: resolvedSnapshot.manifestDigest,
        completeness: resolvedSnapshot.manifest.completeness,
        authorityClassification: 'untrusted-repository-evidence',
        required: Boolean(input.request.requireRepositorySnapshot),
        selectionRationale:
          input.request.repositorySnapshotId !== undefined
            ? `Explicitly pinned snapshot #${resolvedSnapshot.sequenceNumber} (${resolvedSnapshot.commitSha.slice(0, 7)}).`
            : `Latest verified snapshot #${resolvedSnapshot.sequenceNumber} for ${resolvedRepo?.repositorySlug ?? resolvedSnapshot.repositorySlug}.`,
        includedFiles,
        includedByteCount: repoIncludedBytes,
        omittedFileCount:
          resolvedSnapshot.manifest.omissions.length + (sortedFiles.length - includedFiles.length),
        capabilitiesSummary: capEntries || 'No capabilities extracted'
      };
    }

    // 6. Pack optional sources into remaining budget
    for (const opt of sortedOptionalCandidates) {
      if (includedSources.length >= bounds.maxSourceRevisions) {
        exclusions.push({
          itemKind: 'source',
          itemId: opt.record.id,
          revisionId: opt.revRecord.revision.id,
          title: opt.record.title,
          locator: opt.locator,
          reason: 'selection-limit-reached',
          rationale: `Source selection limit (${bounds.maxSourceRevisions}) reached before '${opt.record.title}'.`
        });
        continue;
      }
      if (remainingTotalBytes <= 0) {
        exclusions.push({
          itemKind: 'source',
          itemId: opt.record.id,
          revisionId: opt.revRecord.revision.id,
          title: opt.record.title,
          locator: opt.locator,
          reason: 'budget-exceeded',
          rationale: `Total context byte budget (${bounds.maxTotalBytes}) exhausted before '${opt.record.title}'.`
        });
        continue;
      }

      const allowedBytes = Math.min(bounds.maxItemBytes, remainingTotalBytes);
      const { text, byteCount, truncated } = truncateUtf8ToByteBudget(
        opt.revRecord.rawText,
        allowedBytes
      );
      if (byteCount === 0 && opt.byteLength > 0) {
        exclusions.push({
          itemKind: 'source',
          itemId: opt.record.id,
          revisionId: opt.revRecord.revision.id,
          title: opt.record.title,
          locator: opt.locator,
          reason: 'budget-exceeded',
          rationale: `Remaining budget (${remainingTotalBytes} bytes) too small for '${opt.record.title}'.`
        });
        continue;
      }

      remainingTotalBytes -= byteCount;
      if (truncated) {
        truncations.push({
          itemKind: 'source',
          itemId: opt.record.id,
          revisionId: opt.revRecord.revision.id,
          locator: opt.locator,
          includedByteCount: byteCount,
          originalByteCount: opt.byteLength,
          rationale: `Optional source '${opt.record.title}' truncated to ${byteCount} of ${opt.byteLength} bytes.`
        });
      }

      const scoreInfo = scoreMap.get(opt.record.id) ??
        deterministicScoreMap.get(opt.record.id) ?? {
          score: 30,
          rationale: 'Default deterministic score.'
        };

      includedSources.push({
        sourceId: opt.record.id,
        revisionId: opt.revRecord.revision.id,
        revisionNumber: opt.revRecord.revision.revision,
        sourceType: opt.record.sourceType,
        category: opt.record.category,
        title: opt.record.title,
        scope: opt.record.scope ?? createProductScope(productId),
        contentHash: opt.revRecord.revision.contentHash,
        locator: opt.locator,
        required: false,
        relevanceScore: scoreInfo.score,
        selectionRationale: scoreInfo.rationale,
        authorityClassification: 'untrusted-product-evidence',
        truncated,
        includedByteCount: byteCount,
        originalByteCount: opt.byteLength
      });
      sourceContents.push({
        sourceId: opt.record.id,
        revisionId: opt.revRecord.revision.id,
        locator: opt.locator,
        title: opt.record.title,
        content: text,
        truncated
      });
    }

    const modelRuntime: ContextModelRuntimeMetadata = {
      requestedMode,
      effectiveMode,
      advisoryApplied,
      ...(advisoryFallbackReason ? { advisoryFallbackReason } : {}),
      ...(advisorProvider ? { provider: advisorProvider } : {}),
      ...(advisorModel ? { model: advisorModel } : {}),
      ...(advisorRuntime ? { runtime: advisorRuntime } : {}),
      recordedAt: now()
    };

    let architecturePolicyPin: ContextArchitecturePolicyPin | undefined;
    if (this.architecturePolicyRepo) {
      const activePolicy = await this.architecturePolicyRepo.findActivePolicyForProduct(productId);
      if (activePolicy) {
        const [revisions, exceptions] = await Promise.all([
          this.architecturePolicyRepo.listRevisionsForPolicy(productId, activePolicy.id),
          this.architecturePolicyRepo.listExceptionsForPolicy(productId, activePolicy.id)
        ]);
        const resolvedPolicy = resolveEffectiveArchitecturePolicy({
          productId,
          target: {
            ...(repositorySnapshotPin ? { repositoryId: repositorySnapshotPin.repositoryId } : {})
          },
          ...(scope.kind === 'initiative' ? { initiativeId: scope.initiativeId } : {}),
          policy: activePolicy,
          revisions,
          exceptions,
          now: now()
        });
        if (
          resolvedPolicy.status === 'resolved' &&
          resolvedPolicy.basePolicy &&
          resolvedPolicy.effectivePolicyDigest
        ) {
          architecturePolicyPin = {
            policyId: resolvedPolicy.basePolicy.policyId,
            policyRevisionId: resolvedPolicy.basePolicy.policyRevisionId,
            revisionNumber: resolvedPolicy.basePolicy.revisionNumber,
            policyDigest: resolvedPolicy.basePolicy.policyDigest,
            effectivePolicyDigest: resolvedPolicy.effectivePolicyDigest,
            profileKind: resolvedPolicy.basePolicy.profileKind,
            authorityClassification: resolvedPolicy.basePolicy.authorityClassification,
            approvedBy: resolvedPolicy.basePolicy.approvedBy,
            approvedAt: resolvedPolicy.basePolicy.approvedAt,
            approvedExceptions: resolvedPolicy.appliedExceptions.map((e) => ({
              exceptionId: e.exceptionId,
              scopeKind: e.scopeKind,
              exceptionDigest: e.exceptionDigest,
              approvedBy: e.approvedBy,
              approvedAt: e.approvedAt,
              ...(e.expiresAt ? { expiresAt: e.expiresAt } : {})
            })),
            ...(resolvedPolicy.observedEvidence
              ? { observedRepositoryConventions: resolvedPolicy.observedEvidence }
              : {})
          };
        }
      }
    }

    const canonicalInput = buildCanonicalContextHashInput({
      productId,
      scope,
      operationType,
      bounds,
      sources: includedSources,
      repositorySnapshot: repositorySnapshotPin,
      designContext,
      ...(architecturePolicyPin ? { architecturePolicy: architecturePolicyPin } : {}),
      exclusions,
      truncations
    });
    const contextHash = sha256Hex(canonicalInput);

    const manifestId = createContextManifestId(`ctx-${randomUUID()}`);
    const manifest = createContextManifest({
      id: manifestId,
      productId,
      scope,
      operationType,
      focusQuery: input.request.focusQuery,
      createdBy: createActorId(input.actorId),
      contextHash,
      bounds,
      modelRuntime,
      sources: includedSources,
      repositorySnapshot: repositorySnapshotPin,
      designContext,
      ...(architecturePolicyPin ? { architecturePolicy: architecturePolicyPin } : {}),
      exclusions,
      truncations
    });

    if (input.persist) {
      await this.repository.saveContextManifest(manifest);
    }

    const staleness = await computeLiveStaleness(
      this.repository,
      manifest,
      this.architecturePolicyRepo
    );
    const renderedPayload = renderBoundedContextPayload({
      manifest,
      sourceContents,
      designTextContents
    });

    return {
      manifest,
      staleness,
      evidence: {
        renderedPayload,
        sourceContents,
        designTextContents
      }
    };
  }
}

export class ListContextManifestsUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly filter?: ListContextManifestsFilter;
  }): Promise<readonly ContextManifestSummaryResult[]> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError(
        'Context manifests cannot be listed on legacy unscoped product scope'
      );
    }
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const effectiveFilter: ListContextManifestsFilter = {
      ...input.filter,
      limit: input.filter?.limit ?? 50
    };
    const manifests = await this.repository.listContextManifests(productId, effectiveFilter);
    if (manifests.length === 0) {
      return [];
    }

    const stalenessCtx = await createStalenessLookupContext(this.repository, productId);
    const results: ContextManifestSummaryResult[] = [];
    for (const manifest of manifests) {
      const staleness = await computeLiveStalenessWithContext(
        stalenessCtx,
        manifest,
        this.architecturePolicyRepo
      );
      results.push({ manifest, staleness });
    }
    return results;
  }
}

export class GetContextManifestUseCase {
  constructor(
    private readonly repository: IRequirementsRepository,
    private readonly architecturePolicyRepo?: IArchitecturePolicyRepository
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly manifestId: string;
  }): Promise<AssembleContextUseCaseResult> {
    if (isReservedLegacyProductId(input.productId)) {
      throw new LegacyScopeAssignmentError(
        'Context manifests cannot be retrieved on legacy unscoped product scope'
      );
    }
    const productId = createProductId(input.productId);
    const product = await this.repository.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const manifestId = createContextManifestId(input.manifestId);
    const manifest = await this.repository.getContextManifest(manifestId, productId);
    if (!manifest) {
      throw new UnknownContextManifestError(manifestId, productId);
    }

    // Re-resolve exact pinned source revisions and verify SHA-256 hashes
    const sourceContents: ResolvedContextSourceContent[] = [];
    for (const pin of manifest.sources) {
      const revRecord = await this.repository.getSourceRevision(pin.revisionId, manifest.scope);
      if (!revRecord) {
        throw new ContextEvidenceIntegrityError(
          `Pinned source revision '${pin.revisionId}' for source '${pin.sourceId}' is missing`
        );
      }
      const actualHash = sha256Hex(revRecord.rawText);
      if (actualHash !== pin.contentHash || revRecord.revision.contentHash !== pin.contentHash) {
        throw new ContextEvidenceIntegrityError(
          `Historical integrity mismatch for source revision '${pin.revisionId}': expected '${pin.contentHash}', got '${actualHash}'`
        );
      }
      const { text } = truncateUtf8ToByteBudget(revRecord.rawText, pin.includedByteCount);
      sourceContents.push({
        sourceId: pin.sourceId,
        revisionId: pin.revisionId,
        locator: pin.locator,
        title: pin.title,
        content: text,
        truncated: pin.truncated
      });
    }

    // Verify pinned repository snapshot if present
    if (manifest.repositorySnapshot) {
      const snap = await this.repository.getRepositoryContextSnapshot(
        manifest.repositorySnapshot.snapshotId,
        productId
      );
      if (!snap) {
        throw new ContextEvidenceIntegrityError(
          `Pinned repository snapshot '${manifest.repositorySnapshot.snapshotId}' is missing`
        );
      }
      if (snap.manifestDigest !== manifest.repositorySnapshot.manifestDigest) {
        throw new ContextEvidenceIntegrityError(
          `Repository snapshot '${snap.id}' manifestDigest mismatch`
        );
      }
    }

    // Re-resolve exact pinned design artifact revisions & inert text assets
    const designTextContents: ResolvedContextDesignTextContent[] = [];
    for (const pin of manifest.designContext.pinnedArtifacts) {
      const artifact = await this.repository.getDesignArtifact(pin.designArtifactId, productId);
      const rev = await this.repository.getDesignArtifactRevision(
        pin.revisionId,
        artifact?.scope ?? manifest.scope
      );
      if (!rev) {
        throw new ContextEvidenceIntegrityError(
          `Pinned design artifact revision '${pin.revisionId}' is missing`
        );
      }
      if (rev.manifestDigest !== pin.manifestDigest) {
        throw new ContextEvidenceIntegrityError(
          `Design revision '${pin.revisionId}' manifestDigest mismatch`
        );
      }
      const assetScope = rev.scope;
      for (const txt of pin.includedTextAssets) {
        const assetEntry = rev.assets.find((a) => a.assetId === txt.assetId);
        if (!assetEntry) {
          throw new ContextEvidenceIntegrityError(
            `Pinned design text asset '${txt.assetId}' missing from revision '${pin.revisionId}'`
          );
        }
        const objRecord = await this.repository.findScopedBinaryObjectByKey(
          assetEntry.objectKey,
          assetScope
        );
        if (!objRecord) {
          throw new ContextEvidenceIntegrityError(
            `Pinned design text asset object '${assetEntry.objectKey}' is missing`
          );
        }
        const loaded = await this.repository.getScopedBinaryObjectContent(objRecord.id, assetScope);
        if (!loaded) {
          throw new ContextEvidenceIntegrityError(
            `Pinned design text asset '${txt.relativePath}' content could not be loaded`
          );
        }
        const actualHash = sha256Hex(loaded.content);
        if (actualHash !== txt.contentHash) {
          throw new ContextEvidenceIntegrityError(
            `Historical integrity mismatch for design asset '${txt.relativePath}': expected '${txt.contentHash}', got '${actualHash}'`
          );
        }
        const rawText = new TextDecoder('utf-8').decode(loaded.content);
        const { text } = truncateUtf8ToByteBudget(rawText, txt.includedByteCount);
        designTextContents.push({
          designArtifactId: pin.designArtifactId,
          revisionId: pin.revisionId,
          assetId: txt.assetId,
          relativePath: txt.relativePath,
          locator: txt.locator,
          mimeType: txt.mimeType,
          inertText: text,
          inertOnly: true,
          truncated: txt.truncated
        });
      }
    }

    const staleness = await computeLiveStaleness(
      this.repository,
      manifest,
      this.architecturePolicyRepo
    );
    const renderedPayload = renderBoundedContextPayload({
      manifest,
      sourceContents,
      designTextContents
    });

    return {
      manifest,
      staleness,
      evidence: {
        renderedPayload,
        sourceContents,
        designTextContents
      }
    };
  }
}
