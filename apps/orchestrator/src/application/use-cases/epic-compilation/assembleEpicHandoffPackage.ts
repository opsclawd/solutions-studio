import { createHash } from 'node:crypto';
import {
  buildStoryDependencyGraph,
  canonicalJsonStringify,
  checkDesignMarkupInertness,
  computeDisclosurePreviewDigest,
  computeEpicHandoffPackageDigest,
  evaluateDesignBranchPolicy,
  evaluateEpicCandidateApprovalStatus,
  isSensitiveAssetPath,
  now as nowInstant,
  PLANNING_ONLY_WATERMARK,
  renderApprovedSourceExcerptsMarkdown,
  renderArchitectureFoundationFiles,
  renderDependencyGraphMarkdown,
  renderEpicAcceptanceContractMarkdown,
  renderEpicSpecificationMarkdown,
  renderHandoffReadmeMarkdown,
  renderProvenanceJson,
  renderScreenManifestJson,
  renderSelfContainedStoryMarkdown,
  renderSharedSolutionDesignMarkdown,
  renderVisualIntentContractMarkdown,
  safeStoryPackagePath,
  scanTextForSecrets,
  validateSafePackagePath,
  type ApprovedSourceDisclosureExcerpt,
  type DesignArtifactRevision,
  type EpicCompilationCandidate,
  type EpicCompilationReadinessReport,
  type EpicHandoffPackageManifest,
  type ExternalDesignAssetVerificationOutcome,
  type HandoffDisclosureClassification,
  type HandoffEntryCategory,
  type HandoffExcludedItem,
  type HandoffPackageBlocker,
  type HandoffPackageEntry,
  type HandoffPackageKind,
  type HandoffPinnedExternalLocatorManifestEntry,
  type HandoffSourceProvenanceRef,
  type HandoffStoryManifestEntry,
  type SecretScanFinding,
  type Story
} from '@solutions-studio/domain';
import type { IExternalArtifactVerifierPort } from '../../ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IArchitecturePolicyRepository } from '../../ports/persistence/IArchitecturePolicyRepository.js';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IObjectStore } from '../../ports/persistence/IObjectStore.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../GetEngineeringHandoffBundleUseCase.js';
import {
  buildLiveCandidateDigestManifest,
  loadLiveEpicAcceptanceInputs
} from './resolveAcceptanceContractLiveState.js';
import { evaluateLiveCandidateReadiness } from './resolveEpicCompilationInputs.js';

export interface AssembledPackageBinaryEntry {
  readonly path: string;
  readonly category: HandoffEntryCategory;
  readonly mimeType: string;
  readonly disclosureClassification: HandoffDisclosureClassification;
  readonly data: Buffer;
  readonly sha256: string;
  readonly byteCount: number;
}

export interface AssembledEpicHandoffPackage {
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly liveReadiness: EpicCompilationReadinessReport;
  readonly packageKind: HandoffPackageKind;
  readonly isExportReady: boolean;
  readonly isPlanningDownloadable: boolean;
  readonly packageDigest: string;
  readonly disclosurePreviewDigest: string;
  readonly manifest: EpicHandoffPackageManifest;
  readonly entries: readonly AssembledPackageBinaryEntry[];
  readonly excludedItems: readonly HandoffExcludedItem[];
  readonly secretFindings: readonly SecretScanFinding[];
  readonly externalDesignVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly blockers: readonly HandoffPackageBlocker[];
}

function sha256Buffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function makeTextEntry(params: {
  readonly path: string;
  readonly category: HandoffEntryCategory;
  readonly mimeType: string;
  readonly disclosureClassification: HandoffDisclosureClassification;
  readonly content: string;
}): AssembledPackageBinaryEntry {
  const safePath = validateSafePackagePath(params.path);
  const data = Buffer.from(params.content, 'utf8');
  return {
    path: safePath,
    category: params.category,
    mimeType: params.mimeType,
    disclosureClassification: params.disclosureClassification,
    data,
    sha256: sha256Buffer(data),
    byteCount: data.byteLength
  };
}

export async function assembleEpicHandoffPackage(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly requestedPackageKind: HandoffPackageKind;
  readonly epicCompilationRepo: IEpicCompilationRepository;
  readonly requirementsRepo: IRequirementsRepository;
  readonly architecturePolicyRepo?: IArchitecturePolicyRepository;
  readonly objectStore?: IObjectStore;
  readonly getEngineeringHandoffBundleUseCase?: GetEngineeringHandoffBundleUseCase;
  readonly externalArtifactVerifier?: IExternalArtifactVerifierPort;
  readonly allowedArtifactRepositories?: readonly string[];
  readonly allowedArtifactOrigins?: readonly string[];
}): Promise<AssembledEpicHandoffPackage> {
  const { candidate } = params;
  const scope = {
    kind: 'initiative' as const,
    productId: candidate.productId,
    initiativeId: candidate.initiativeId
  };
  const now = nowInstant();

  const [readiness, live, latestApproval, externalLocators, approvedExcerpts] = await Promise.all([
    evaluateLiveCandidateReadiness({
      candidate,
      requirementsRepo: params.requirementsRepo,
      epicCompilationRepo: params.epicCompilationRepo,
      architecturePolicyRepo: params.architecturePolicyRepo,
      requireWholeEpicArtifacts: true,
      now
    }),
    loadLiveEpicAcceptanceInputs({
      candidate,
      requirementsRepo: params.requirementsRepo,
      epicCompilationRepo: params.epicCompilationRepo,
      architecturePolicyRepo: params.architecturePolicyRepo,
      now
    }),
    params.epicCompilationRepo.getLatestCandidateApproval(candidate.id, candidate.productId),
    params.epicCompilationRepo.listExternalDesignAssetLocators(candidate.id, candidate.productId),
    params.epicCompilationRepo.listApprovedSourceDisclosureExcerpts(
      candidate.id,
      candidate.productId
    )
  ]);

  const blockers: HandoffPackageBlocker[] = [];
  const excludedItems: HandoffExcludedItem[] = [];
  const secretFindings: SecretScanFinding[] = [];
  const externalDesignVerifications: ExternalDesignAssetVerificationOutcome[] = [];

  for (const b of readiness.blockers) {
    blockers.push({ code: b.code, message: b.message, refId: b.refId });
  }

  const baselineId = live.baseline?.id ?? candidate.inputManifest.approvedBaselineId;
  let handoffBundle: Awaited<ReturnType<GetEngineeringHandoffBundleUseCase['execute']>> | undefined;
  if (baselineId && params.getEngineeringHandoffBundleUseCase) {
    try {
      handoffBundle = await params.getEngineeringHandoffBundleUseCase.execute({
        baselineId,
        scope
      });
      if (!handoffBundle.summary.isHandoffReady) {
        blockers.push({
          code: 'ENGINEERING_HANDOFF_BUNDLE_NOT_READY',
          message: `Engineering handoff bundle is not ready (${handoffBundle.summary.openBlockingFindings} blocking findings, ${handoffBundle.summary.nonReadyStories} non-ready stories)`
        });
      }
      if (handoffBundle.unresolvedRequirements.length > 0) {
        blockers.push({
          code: 'UNRESOLVED_REQUIREMENTS_PRESENT',
          message: `${handoffBundle.unresolvedRequirements.length} unresolved requirement(s) in baseline`
        });
      }
      if (!handoffBundle.dependencyGraph.validation.isValid) {
        blockers.push({
          code: 'DEPENDENCY_GRAPH_INVALID',
          message: handoffBundle.dependencyGraph.validation.errors.join('; ')
        });
      }
    } catch (err) {
      blockers.push({
        code: 'ENGINEERING_HANDOFF_BUNDLE_ERROR',
        message: err instanceof Error ? err.message : String(err)
      });
    }
  }

  const digestResult = live.latestAcceptanceContract
    ? buildLiveCandidateDigestManifest({
        live,
        acceptanceContract: live.latestAcceptanceContract
      })
    : undefined;
  const candidateDigest =
    digestResult?.candidateDigest ?? candidate.candidateDigest ?? '0'.repeat(64);

  if (!live.latestAcceptanceContract || !digestResult) {
    blockers.push({
      code: 'ACCEPTANCE_CONTRACT_MISSING',
      message: 'Compiled epic acceptance contract is required'
    });
  }

  const approvalEval = evaluateEpicCandidateApprovalStatus({
    candidate,
    liveReadiness: readiness,
    liveCandidateDigest: digestResult?.candidateDigest,
    latestApproval,
    evaluatedAt: now
  });

  if (params.requestedPackageKind === 'executable-handoff-package') {
    if (approvalEval.disposition !== 'APPROVED' || !approvalEval.isApprovedForExecution) {
      blockers.push({
        code:
          approvalEval.disposition === 'STALE_APPROVAL'
            ? 'STALE_CANDIDATE_APPROVAL'
            : 'CANDIDATE_NOT_APPROVED',
        message:
          approvalEval.staleReasons.length > 0
            ? approvalEval.staleReasons.join('; ')
            : `Candidate approval disposition is '${approvalEval.disposition}'`
      });
    }
    if (!readiness.isExecutionReady) {
      blockers.push({
        code: 'CANDIDATE_NOT_EXECUTION_READY',
        message: `Candidate readiness is '${readiness.status}'`
      });
    }
  }

  // Architecture policy & foundation check (fail closed when missing/unapproved)
  const isArchitectureRequired =
    Boolean(candidate.inputManifest.architecturePolicyRef) ||
    candidate.inputManifest.target.mode === 'greenfield-planning-only' ||
    Boolean(live.architecturePolicy) ||
    Boolean(live.architectureFoundation);

  if (isArchitectureRequired) {
    if (!live.architecturePolicy || live.architecturePolicy.status !== 'APPROVED') {
      blockers.push({
        code: 'MISSING_REQUIRED_ARCHITECTURE_POLICY',
        message: 'Approved product architecture policy revision is required for handoff package'
      });
    }
    if (!live.architectureFoundation || live.architectureFoundation.status !== 'APPROVED') {
      blockers.push({
        code: 'MISSING_REQUIRED_ARCHITECTURE_FOUNDATION',
        message: 'Approved epic architecture foundation revision is required for handoff package'
      });
    }
  }

  // Verify story normative hashes against acceptance contract pinned inputs
  if (live.latestAcceptanceContract) {
    const expectedByStoryId = new Map<string, string>(
      live.latestAcceptanceContract.pinnedInputs.orderedImplementationStoryHashes.map((h) => [
        h.storyId,
        h.normativeContentHash
      ])
    );
    for (const story of live.implementationStories) {
      const expectedHash = expectedByStoryId.get(story.id);
      if (
        expectedHash &&
        story.normativeContentHash &&
        story.normativeContentHash !== expectedHash
      ) {
        blockers.push({
          code: 'STORY_NORMATIVE_HASH_MISMATCH',
          message: `Story '${story.id}' normativeContentHash '${story.normativeContentHash}' does not match pinned contract hash '${expectedHash}'`,
          refId: story.id
        });
      }
    }
  }

  // Source provenance metadata (raw private source text is excluded by default)
  const sourceProvenanceRefs: HandoffSourceProvenanceRef[] = [];
  for (const pinnedSource of candidate.inputManifest.pinnedSourceRevisions) {
    const src = await params.requirementsRepo.getSource(pinnedSource.sourceId, candidate.productId);
    const srcRev = await params.requirementsRepo.getSourceRevision(pinnedSource.revisionId, scope);
    sourceProvenanceRefs.push({
      sourceId: pinnedSource.sourceId,
      sourceRevisionId: pinnedSource.revisionId,
      title: src?.title,
      category: src?.category,
      contentHash: srcRev?.revision.contentHash ?? pinnedSource.contentHash,
      locator: srcRev?.locatorIndex[0]?.locator,
      rawContentIncluded: false
    });
    excludedItems.push({
      itemRef: `source-revision:${pinnedSource.revisionId}`,
      category: 'raw-source',
      reason:
        'Raw source content is excluded by default; only provenance metadata and explicitly approved excerpts are included.'
    });
  }

  const textEntries: AssembledPackageBinaryEntry[] = [];
  const binaryEntries: AssembledPackageBinaryEntry[] = [];
  const packagePathByAssetKey = new Map<string, string>();
  const designRevisions: DesignArtifactRevision[] = [];

  // Load & verify approved design revisions and bytes from IObjectStore
  const designConfig = candidate.inputManifest.designBranch;
  const designPolicy = evaluateDesignBranchPolicy(
    designConfig ?? { mode: 'no-design', required: false }
  );
  const designRequired = designPolicy.requiresExternalLocatorsForPackage;
  const pinnedDesignRevisionIds: Array<{
    readonly prefix: 'system' | 'initiative';
    readonly revisionId: string;
  }> = [];
  if (designConfig?.productDesignSystemRevisionId) {
    pinnedDesignRevisionIds.push({
      prefix: 'system',
      revisionId: designConfig.productDesignSystemRevisionId
    });
  }
  if (designConfig?.initiativeDesignPackageRevisionId) {
    pinnedDesignRevisionIds.push({
      prefix: 'initiative',
      revisionId: designConfig.initiativeDesignPackageRevisionId
    });
  }

  const locatorByKey = new Map(
    externalLocators.map((loc) => [`${loc.designRevisionId}:${loc.assetRelativePath}`, loc])
  );
  const allowedRepos = new Set<string>(params.allowedArtifactRepositories ?? []);
  if (candidate.inputManifest.target.mode === 'registered-execution') {
    allowedRepos.add(candidate.inputManifest.target.repositorySlug);
  }

  if (
    designRequired &&
    (!live.visualIntentContract || live.visualIntentContract.status !== 'APPROVED')
  ) {
    blockers.push({
      code: 'VISUAL_INTENT_CONTRACT_NOT_APPROVED',
      message: 'Approved visual intent contract is required when design is required'
    });
  }

  for (const item of pinnedDesignRevisionIds) {
    const rev = await params.requirementsRepo.getDesignArtifactRevision(item.revisionId, scope);
    if (!rev) {
      if (designRequired) {
        blockers.push({
          code: 'MISSING_DESIGN_ARTIFACT_REVISION',
          message: `Pinned design artifact revision '${item.revisionId}' not found`,
          refId: item.revisionId
        });
      }
      continue;
    }
    if (rev.visualIntentStatus !== 'APPROVED_VISUAL_INTENT') {
      excludedItems.push({
        itemRef: `design-revision:${rev.id}`,
        category: 'design-asset',
        reason: `Unapproved design revision (status=${rev.visualIntentStatus}) excluded`
      });
      if (designRequired) {
        blockers.push({
          code: 'UNAPPROVED_DESIGN_REVISION',
          message: `Design revision '${rev.id}' is not approved (${rev.visualIntentStatus})`,
          refId: rev.id
        });
      }
      continue;
    }
    designRevisions.push(rev);

    for (const asset of rev.assets) {
      if (isSensitiveAssetPath(asset.relativePath)) {
        excludedItems.push({
          itemRef: `design-asset:${rev.id}:${asset.relativePath}`,
          category: 'design-asset',
          reason: 'Sensitive design asset path excluded by default'
        });
        if (designRequired) {
          blockers.push({
            code: 'SENSITIVE_DESIGN_ASSET_EXCLUDED',
            message: `Sensitive design asset path '${asset.relativePath}' cannot be included in export`,
            refId: asset.relativePath
          });
        }
        continue;
      }

      const rawBytes = params.objectStore
        ? await params.objectStore.getObject(asset.objectKey)
        : undefined;
      if (!rawBytes) {
        if (designRequired) {
          blockers.push({
            code: 'MISSING_DESIGN_ASSET_BYTES',
            message: `Approved design asset bytes missing in object store for '${asset.relativePath}' (${asset.objectKey})`,
            refId: asset.relativePath
          });
        }
        continue;
      }

      const actualHash = sha256Buffer(rawBytes);
      if (actualHash !== asset.contentHash) {
        blockers.push({
          code: 'DESIGN_ASSET_HASH_MISMATCH',
          message: `Design asset '${asset.relativePath}' hash mismatch: expected '${asset.contentHash}', got '${actualHash}'`,
          refId: asset.relativePath
        });
        continue;
      }

      if (asset.mimeType === 'text/html' || asset.mimeType === 'text/css') {
        const inertCheck = checkDesignMarkupInertness(rawBytes.toString('utf8'), asset.mimeType);
        if (!inertCheck.safe) {
          blockers.push({
            code: 'UNSAFE_DESIGN_HTML_OR_CSS',
            message: `Unsafe ${asset.mimeType} content in '${asset.relativePath}': ${inertCheck.reasons.join('; ')}`,
            refId: asset.relativePath
          });
          continue;
        }
      }

      const pkgPath = validateSafePackagePath(`design/${item.prefix}/${asset.relativePath}`);
      packagePathByAssetKey.set(`${rev.id}:${asset.relativePath}`, pkgPath);
      binaryEntries.push({
        path: pkgPath,
        category: 'design-asset',
        mimeType: asset.mimeType,
        disclosureClassification: 'approved-design-asset',
        data: rawBytes,
        sha256: actualHash,
        byteCount: rawBytes.byteLength
      });

      const shouldTrackExternalLocator = designPolicy.isDesignActive;
      if (shouldTrackExternalLocator) {
        const locator = locatorByKey.get(`${rev.id}:${asset.relativePath}`);
        if (!locator) {
          const outcome: ExternalDesignAssetVerificationOutcome = {
            assetRelativePath: asset.relativePath,
            designArtifactId: rev.designArtifactId,
            designRevisionId: rev.id,
            expectedContentHash: asset.contentHash,
            status: 'missing_locator',
            message: `No external execution-accessible locator pinned for '${asset.relativePath}'`
          };
          externalDesignVerifications.push(outcome);
          if (designRequired) {
            blockers.push({
              code: 'REQUIRED_EXTERNAL_VISUAL_LOCATOR_MISSING',
              message: outcome.message,
              refId: asset.relativePath
            });
          }
        } else if (params.externalArtifactVerifier) {
          const outcome = await params.externalArtifactVerifier.verifyDesignAssetLocator({
            locator,
            expectedMimeType: asset.mimeType,
            allowedRepositorySlugs: [...allowedRepos],
            allowedArtifactOrigins: params.allowedArtifactOrigins ?? []
          });
          externalDesignVerifications.push(outcome);
          if (outcome.status !== 'verified') {
            blockers.push({
              code:
                outcome.status === 'hash_mismatch'
                  ? 'EXTERNAL_VISUAL_ASSET_HASH_MISMATCH'
                  : outcome.status === 'unauthorized_location'
                    ? 'EXTERNAL_VISUAL_LOCATOR_UNSAFE_OR_MUTABLE'
                    : 'EXTERNAL_VISUAL_ASSET_UNAVAILABLE',
              message: outcome.message,
              refId: asset.relativePath
            });
          }
        } else {
          const outcome: ExternalDesignAssetVerificationOutcome = {
            assetRelativePath: asset.relativePath,
            designArtifactId: rev.designArtifactId,
            designRevisionId: rev.id,
            expectedContentHash: asset.contentHash,
            status: 'inaccessible',
            locatorRef: locator.id,
            target: locator.target,
            message: `External artifact verifier is unavailable to verify '${asset.relativePath}'`
          };
          externalDesignVerifications.push(outcome);
          blockers.push({
            code: 'EXTERNAL_VISUAL_VERIFIER_UNAVAILABLE',
            message: outcome.message,
            refId: asset.relativePath
          });
        }
      }
    }
  }

  // Assemble story list (ordered implementation stories + final integration story)
  const implStories: readonly Story[] = live.implementationStories;
  const finalStory = live.latestAcceptanceContract?.finalIntegrationStory.story;
  const allStories: Array<{
    readonly story: Story;
    readonly isFinal: boolean;
    readonly prerequisites: readonly string[];
  }> = implStories.map((s) => ({
    story: s,
    isFinal: false,
    prerequisites: s.dependencies ? [...s.dependencies] : []
  }));
  if (finalStory) {
    allStories.push({
      story: finalStory,
      isFinal: true,
      prerequisites:
        live.latestAcceptanceContract!.finalIntegrationStory.terminalPrerequisiteStoryIds
    });
  }

  const storyManifest: HandoffStoryManifestEntry[] = [];
  allStories.forEach((entry, idx) => {
    const order = idx + 1;
    const pkgPath = safeStoryPackagePath(order, entry.story.id);
    storyManifest.push({
      order,
      storyId: entry.story.id,
      title: entry.story.title,
      packagePath: pkgPath,
      normativeContentHash: entry.story.normativeContentHash ?? '0'.repeat(64),
      prerequisiteStoryIds: entry.prerequisites,
      isFinalIntegrationStory: entry.isFinal
    });
    textEntries.push(
      makeTextEntry({
        path: pkgPath,
        category: 'story',
        mimeType: 'text/markdown',
        disclosureClassification:
          params.requestedPackageKind === 'planning-only-specification'
            ? 'planning-only'
            : 'normative-public',
        content: renderSelfContainedStoryMarkdown({
          packageKind: params.requestedPackageKind,
          story: entry.story,
          order,
          isFinalIntegrationStory: entry.isFinal,
          prerequisiteStoryIds: entry.prerequisites,
          externalVerifications: externalDesignVerifications,
          packagePathByAssetKey
        })
      })
    );
  });

  const operatorSeedPrerequisites: string[] = [];
  if (live.architectureFoundation) {
    for (const step of live.architectureFoundation.bootstrapSpecification.checklistItems) {
      operatorSeedPrerequisites.push(`${step.stepId}: ${step.title} — ${step.instructions}`);
    }
  }

  const disclosureClass: HandoffDisclosureClassification =
    params.requestedPackageKind === 'planning-only-specification'
      ? 'planning-only'
      : 'normative-public';

  textEntries.push(
    makeTextEntry({
      path: 'README.md',
      category: 'readme',
      mimeType: 'text/markdown',
      disclosureClassification: disclosureClass,
      content: renderHandoffReadmeMarkdown({
        packageKind: params.requestedPackageKind,
        candidate,
        candidateDigest,
        storyManifest,
        hasDesignPackage: Boolean(live.visualIntentContract && designRevisions.length > 0),
        hasApprovedExcerpts: approvedExcerpts.length > 0,
        operatorSeedPrerequisites
      })
    })
  );

  textEntries.push(
    makeTextEntry({
      path: 'specification/epic-specification.md',
      category: 'specification',
      mimeType: 'text/markdown',
      disclosureClassification: disclosureClass,
      content: renderEpicSpecificationMarkdown({
        packageKind: params.requestedPackageKind,
        candidate,
        behavioralSpec: live.behavioralSpec,
        requirementRevisions: live.requirementRevisions,
        policyConstraints: handoffBundle?.authorityBundle.policyConstraints ?? [],
        engineeringDecisions: handoffBundle?.engineeringDecisions ?? []
      })
    })
  );

  if (live.latestAcceptanceContract) {
    textEntries.push(
      makeTextEntry({
        path: 'specification/epic-acceptance-contract.md',
        category: 'specification',
        mimeType: 'text/markdown',
        disclosureClassification: disclosureClass,
        content: renderEpicAcceptanceContractMarkdown({
          packageKind: params.requestedPackageKind,
          contract: live.latestAcceptanceContract
        })
      })
    );
  }

  const depGraph =
    handoffBundle?.dependencyGraph ??
    buildStoryDependencyGraph({
      baselineId: baselineId ?? ('baseline-unassigned' as never),
      stories: implStories
    });

  textEntries.push(
    makeTextEntry({
      path: 'specification/dependency-graph.json',
      category: 'specification',
      mimeType: 'application/json',
      disclosureClassification: disclosureClass,
      content: canonicalJsonStringify(depGraph)
    }),
    makeTextEntry({
      path: 'specification/dependency-graph.md',
      category: 'specification',
      mimeType: 'text/markdown',
      disclosureClassification: disclosureClass,
      content: renderDependencyGraphMarkdown(depGraph)
    })
  );

  const archFiles = renderArchitectureFoundationFiles({
    packageKind: params.requestedPackageKind,
    policyRevision: live.architecturePolicy,
    appliedExceptions: live.activePolicyExceptions,
    foundationRevision: live.architectureFoundation
  });
  for (const af of archFiles) {
    textEntries.push(
      makeTextEntry({
        path: af.path,
        category: 'architecture',
        mimeType: 'text/markdown',
        disclosureClassification: disclosureClass,
        content: af.content
      })
    );
  }

  if (live.sharedSolutionDesign) {
    textEntries.push(
      makeTextEntry({
        path: 'shared-design/shared-solution-design.md',
        category: 'shared-design',
        mimeType: 'text/markdown',
        disclosureClassification: disclosureClass,
        content: renderSharedSolutionDesignMarkdown({
          packageKind: params.requestedPackageKind,
          design: live.sharedSolutionDesign
        })
      })
    );
  }

  // Conditional validated artifacts (SQL, OpenAPI, diagrams, prototype)
  const conditionalArtifactPaths: Record<
    string,
    { readonly path: string; readonly mimeType: string }
  > = {
    'sql-schema': { path: 'shared-design/artifacts/schema.sql', mimeType: 'application/sql' },
    openapi: { path: 'shared-design/artifacts/openapi.yaml', mimeType: 'application/yaml' },
    'process-diagram': {
      path: 'shared-design/artifacts/process-diagram.mmd',
      mimeType: 'text/vnd.mermaid'
    },
    'state-diagram': {
      path: 'shared-design/artifacts/state-diagram.mmd',
      mimeType: 'text/vnd.mermaid'
    },
    prototype: { path: 'shared-design/artifacts/prototype.tsx', mimeType: 'text/typescript' }
  };
  const addedConditionalPaths = new Set<string>();

  if (handoffBundle?.sqlProjection) {
    addedConditionalPaths.add('shared-design/artifacts/schema.sql');
    textEntries.push(
      makeTextEntry({
        path: 'shared-design/artifacts/schema.sql',
        category: 'conditional-artifact',
        mimeType: 'application/sql',
        disclosureClassification: disclosureClass,
        content: handoffBundle.sqlProjection.content
      })
    );
  }
  if (handoffBundle?.openApiProjection) {
    addedConditionalPaths.add('shared-design/artifacts/openapi.yaml');
    textEntries.push(
      makeTextEntry({
        path: 'shared-design/artifacts/openapi.yaml',
        category: 'conditional-artifact',
        mimeType: 'application/yaml',
        disclosureClassification: disclosureClass,
        content: handoffBundle.openApiProjection.content
      })
    );
  }

  if (live.conditionalArtifactPlan) {
    const projections = baselineId
      ? await params.requirementsRepo.listProjectionRecords(baselineId, scope)
      : [];
    const projectionById = new Map(projections.map((p) => [p.id, p]));
    const validatedHashes = new Set(
      live.latestAcceptanceContract?.pinnedInputs.validatedArtifactHashes ??
        live.validatedArtifactHashes
    );

    for (const planEntry of live.conditionalArtifactPlan.entries) {
      if (planEntry.applicability !== 'applicable') continue;
      const spec = conditionalArtifactPaths[planEntry.artifactKind];
      if (!spec) continue;

      const gen = planEntry.generatedArtifact;
      if (!gen || gen.validationStatus !== 'valid' || !gen.projectionId || !gen.contentHash) {
        blockers.push({
          code: 'CONDITIONAL_ARTIFACT_MISSING_OR_INVALID',
          message: `Applicable conditional artifact '${planEntry.artifactKind}' is missing or not valid`,
          refId: planEntry.artifactKind
        });
        continue;
      }

      if (validatedHashes.size > 0 && !validatedHashes.has(gen.contentHash)) {
        blockers.push({
          code: 'CONDITIONAL_ARTIFACT_HASH_MISMATCH',
          message: `Conditional artifact '${planEntry.artifactKind}' hash '${gen.contentHash}' is not in validatedArtifactHashes`,
          refId: planEntry.artifactKind
        });
        continue;
      }

      if (addedConditionalPaths.has(spec.path)) {
        const existingEntry = textEntries.find((e) => e.path === spec.path);
        if (existingEntry && existingEntry.sha256 !== gen.contentHash) {
          blockers.push({
            code: 'CONDITIONAL_ARTIFACT_HASH_MISMATCH',
            message: `Conditional artifact '${planEntry.artifactKind}' projection hash '${existingEntry.sha256}' does not match pinned hash '${gen.contentHash}'`,
            refId: planEntry.artifactKind
          });
        }
        continue;
      }

      const projRecord = projectionById.get(gen.projectionId);
      if (!projRecord) {
        blockers.push({
          code: 'CONDITIONAL_ARTIFACT_MISSING_OR_INVALID',
          message: `Projection record '${gen.projectionId}' for '${planEntry.artifactKind}' not found`,
          refId: gen.projectionId
        });
        continue;
      }

      const actualProjHash = sha256Buffer(Buffer.from(projRecord.content, 'utf8'));
      if (actualProjHash !== gen.contentHash) {
        blockers.push({
          code: 'CONDITIONAL_ARTIFACT_HASH_MISMATCH',
          message: `Conditional artifact '${planEntry.artifactKind}' hash mismatch: expected '${gen.contentHash}', got '${actualProjHash}'`,
          refId: gen.projectionId
        });
        continue;
      }

      addedConditionalPaths.add(spec.path);
      textEntries.push(
        makeTextEntry({
          path: spec.path,
          category: 'conditional-artifact',
          mimeType: spec.mimeType,
          disclosureClassification: disclosureClass,
          content: projRecord.content
        })
      );
    }
  }

  if (live.visualIntentContract) {
    textEntries.push(
      makeTextEntry({
        path: 'design/visual-intent-contract.md',
        category: 'design-contract',
        mimeType: 'text/markdown',
        disclosureClassification: disclosureClass,
        content: renderVisualIntentContractMarkdown({
          contract: live.visualIntentContract,
          externalVerifications: externalDesignVerifications
        })
      }),
      makeTextEntry({
        path: 'design/screen-manifest.json',
        category: 'design-contract',
        mimeType: 'application/json',
        disclosureClassification: disclosureClass,
        content: renderScreenManifestJson({
          contract: live.visualIntentContract,
          designRevisions,
          externalVerifications: externalDesignVerifications,
          packagePathByAssetKey
        })
      })
    );
  }

  textEntries.push(
    makeTextEntry({
      path: 'provenance/provenance.json',
      category: 'provenance',
      mimeType: 'application/json',
      disclosureClassification: disclosureClass,
      content: renderProvenanceJson({
        candidate,
        candidateDigest,
        sourceProvenanceRefs,
        approvedExcerpts
      })
    })
  );

  if (approvedExcerpts.length > 0) {
    textEntries.push(
      makeTextEntry({
        path: 'provenance/approved-source-excerpts.md',
        category: 'provenance',
        mimeType: 'text/markdown',
        disclosureClassification: 'approved-source-excerpt',
        content: renderApprovedSourceExcerptsMarkdown(approvedExcerpts)
      })
    );
  }

  // Scan all text entries and text-bearing design/binary entries for accidental secrets
  const isTextBearingMimeType = (mimeType: string): boolean => {
    const normalized = mimeType.toLowerCase().split(';')[0]!.trim();
    return (
      normalized.startsWith('text/') ||
      normalized === 'application/json' ||
      normalized === 'application/yaml' ||
      normalized === 'application/x-yaml' ||
      normalized === 'application/xml' ||
      normalized === 'application/javascript' ||
      normalized === 'application/sql' ||
      normalized.endsWith('+json') ||
      normalized.endsWith('+xml')
    );
  };

  for (const entry of [
    ...textEntries,
    ...binaryEntries.filter((e) => isTextBearingMimeType(e.mimeType))
  ]) {
    const findings = scanTextForSecrets(entry.data.toString('utf8'), entry.path);
    for (const f of findings) {
      secretFindings.push(f);
      blockers.push({
        code: 'SENSITIVE_DATA_DETECTED',
        message: `${f.patternKey} at ${f.location}: ${f.message}`,
        refId: f.location
      });
    }
  }

  const allEntriesWithoutManifest = [...textEntries, ...binaryEntries].sort((a, b) =>
    a.path.localeCompare(b.path)
  );
  const manifestEntries: HandoffPackageEntry[] = allEntriesWithoutManifest.map((e) => ({
    path: e.path,
    category: e.category,
    mimeType: e.mimeType,
    byteCount: e.byteCount,
    sha256: e.sha256,
    disclosureClassification: e.disclosureClassification
  }));

  const target = candidate.inputManifest.target;
  const isExportReady =
    params.requestedPackageKind === 'executable-handoff-package' && blockers.length === 0;

  const pinnedExternalLocators: HandoffPinnedExternalLocatorManifestEntry[] =
    externalDesignVerifications
      .filter((v) => v.status === 'verified' && v.target && v.locatorRef)
      .map((v) => ({
        designArtifactId: v.designArtifactId,
        designRevisionId: v.designRevisionId,
        assetRelativePath: v.assetRelativePath,
        packagePath:
          packagePathByAssetKey.get(`${v.designRevisionId}:${v.assetRelativePath}`) ??
          `design/system/${v.assetRelativePath}`,
        expectedContentHash: v.expectedContentHash,
        locatorRef: v.locatorRef!,
        target: v.target!,
        verificationStatus: 'verified'
      }));

  const manifest: EpicHandoffPackageManifest = {
    schemaVersion: 'epic-handoff-package/v1',
    packageKind: params.requestedPackageKind,
    isExportReady,
    executableBatchManifestEligible:
      params.requestedPackageKind === 'executable-handoff-package' && isExportReady,
    ...(params.requestedPackageKind === 'planning-only-specification'
      ? { watermark: PLANNING_ONLY_WATERMARK }
      : {}),
    productId: candidate.productId,
    initiativeId: candidate.initiativeId,
    candidateId: candidate.id,
    candidateVersion: candidate.candidateVersion,
    candidateDigest,
    ...(approvalEval.activeApproval
      ? {
          approvalRef: {
            approvalId: approvalEval.activeApproval.id,
            approvedAt: approvalEval.activeApproval.decidedAt,
            approvedByActorId: approvalEval.activeApproval.actor.id,
            candidateDigest: approvalEval.activeApproval.candidateDigest
          }
        }
      : {}),
    targetRepo:
      target.mode === 'registered-execution'
        ? {
            mode: target.mode,
            repositoryId: target.repositoryId,
            repositorySlug: target.repositorySlug,
            defaultBranch: target.branch,
            commitSha: target.commitSha,
            snapshotId: target.repositorySnapshotId,
            seedEvidenceId: target.verifiedSeedEvidenceRef?.seedEvidenceId
          }
        : {
            mode: target.mode,
            repositoryId: target.repositoryId,
            repositorySlug: target.prospectiveRepositorySlug,
            seedEvidenceId: target.seedEvidenceRef?.seedEvidenceId
          },
    baselineRef: {
      approvedBaselineId: (baselineId ?? 'baseline-unassigned') as never,
      approvedBaselineDigest: candidate.inputManifest.approvedBaselineDigest ?? '0'.repeat(64)
    },
    contextManifestRef: candidate.inputManifest.contextManifestId,
    stageRevisionRefs: {
      behavioralSpecRevisionId: live.behavioralSpec?.id,
      architectureFoundationRevisionId: live.architectureFoundation?.id,
      architecturePolicyRevisionId: live.architecturePolicy?.id,
      effectivePolicyDigest: live.effectivePolicyDigest,
      appliedPolicyExceptionRefs: live.approvedExceptionRefs,
      sharedSolutionDesignRevisionId: live.sharedSolutionDesign?.id,
      visualIntentContractRevisionId: live.visualIntentContract?.id,
      conditionalArtifactPlanRevisionId: live.conditionalArtifactPlan?.id,
      storySetRevisionId: live.storySet?.id,
      independentReviewId: live.independentReview?.id,
      acceptanceContractRevisionId: live.latestAcceptanceContract?.id
    },
    sourceProvenanceRefs,
    approvedSourceExcerptIds: approvedExcerpts.map((e: ApprovedSourceDisclosureExcerpt) => e.id),
    externalDesignAssetLocators: pinnedExternalLocators,
    storyManifest,
    operatorSeedPrerequisites,
    excludedItemCount: excludedItems.length,
    entries: manifestEntries
  };

  const manifestEntry = makeTextEntry({
    path: 'manifest.json',
    category: 'manifest',
    mimeType: 'application/json',
    disclosureClassification: disclosureClass,
    content: canonicalJsonStringify(manifest)
  });

  const finalEntries = [...allEntriesWithoutManifest, manifestEntry].sort((a, b) =>
    a.path.localeCompare(b.path)
  );
  const packageDigest = computeEpicHandoffPackageDigest(manifest);
  const disclosurePreviewDigest = computeDisclosurePreviewDigest({
    candidateId: candidate.id,
    candidateDigest,
    packageKind: params.requestedPackageKind,
    isExportReady,
    includedEntries: manifestEntries,
    excludedItems,
    externalDesignVerifications,
    blockers
  });

  return {
    candidate,
    candidateDigest,
    liveReadiness: readiness,
    packageKind: params.requestedPackageKind,
    isExportReady,
    isPlanningDownloadable: readiness.isPlanningDownloadable,
    packageDigest,
    disclosurePreviewDigest,
    manifest,
    entries: finalEntries,
    excludedItems,
    secretFindings,
    externalDesignVerifications,
    blockers
  };
}
