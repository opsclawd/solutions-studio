import {
  buildStoryDependencyGraph,
  canonicalJsonStringify,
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
  type ApprovedSourceDisclosureExcerpt,
  type DesignArtifactRevision,
  type EpicCompilationCandidate,
  type ExternalDesignAssetVerificationOutcome,
  type HandoffDisclosureClassification,
  type HandoffPackageBlocker,
  type HandoffPackageKind,
  type HandoffSourceProvenanceRef,
  type HandoffStoryManifestEntry,
  type InitiativeScope,
  type RequirementsBaseline,
  type Story
} from '@solutions-studio/domain';
import type { IRequirementsRepository } from '../../../ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../../GetEngineeringHandoffBundleUseCase.js';
import type { loadLiveEpicAcceptanceInputs } from '../resolveAcceptanceContractLiveState.js';
import { makeTextEntry, sha256Buffer, type AssembledPackageBinaryEntry } from './types.js';

const CONDITIONAL_ARTIFACT_PATHS: Record<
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

export async function renderHandoffPackageEntries(params: {
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly requestedPackageKind: HandoffPackageKind;
  readonly scope: InitiativeScope;
  readonly baselineId?: RequirementsBaseline['id'];
  readonly live: Awaited<ReturnType<typeof loadLiveEpicAcceptanceInputs>>;
  readonly handoffBundle?: Awaited<ReturnType<GetEngineeringHandoffBundleUseCase['execute']>>;
  readonly designRevisions: readonly DesignArtifactRevision[];
  readonly externalDesignVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly packagePathByAssetKey: ReadonlyMap<string, string>;
  readonly sourceProvenanceRefs: readonly HandoffSourceProvenanceRef[];
  readonly approvedExcerpts: readonly ApprovedSourceDisclosureExcerpt[];
  readonly requirementsRepo: IRequirementsRepository;
  readonly blockers: HandoffPackageBlocker[];
}): Promise<{
  readonly textEntries: AssembledPackageBinaryEntry[];
  readonly storyManifest: HandoffStoryManifestEntry[];
  readonly operatorSeedPrerequisites: string[];
}> {
  const {
    candidate,
    candidateDigest,
    requestedPackageKind,
    scope,
    baselineId,
    live,
    handoffBundle,
    designRevisions,
    externalDesignVerifications,
    packagePathByAssetKey,
    sourceProvenanceRefs,
    approvedExcerpts,
    requirementsRepo,
    blockers
  } = params;

  const textEntries: AssembledPackageBinaryEntry[] = [];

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
          requestedPackageKind === 'planning-only-specification'
            ? 'planning-only'
            : 'normative-public',
        content: renderSelfContainedStoryMarkdown({
          packageKind: requestedPackageKind,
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
    requestedPackageKind === 'planning-only-specification' ? 'planning-only' : 'normative-public';

  textEntries.push(
    makeTextEntry({
      path: 'README.md',
      category: 'readme',
      mimeType: 'text/markdown',
      disclosureClassification: disclosureClass,
      content: renderHandoffReadmeMarkdown({
        packageKind: requestedPackageKind,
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
        packageKind: requestedPackageKind,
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
          packageKind: requestedPackageKind,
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
    packageKind: requestedPackageKind,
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
          packageKind: requestedPackageKind,
          design: live.sharedSolutionDesign
        })
      })
    );
  }

  // Conditional validated artifacts (SQL, OpenAPI, diagrams, prototype)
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
      ? await requirementsRepo.listProjectionRecords(baselineId, scope)
      : [];
    const projectionById = new Map(projections.map((p) => [p.id, p]));
    const validatedHashes = new Set(
      live.latestAcceptanceContract?.pinnedInputs.validatedArtifactHashes ??
        live.validatedArtifactHashes
    );

    for (const planEntry of live.conditionalArtifactPlan.entries) {
      if (planEntry.applicability !== 'applicable') continue;
      const spec = CONDITIONAL_ARTIFACT_PATHS[planEntry.artifactKind];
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

  return { textEntries, storyManifest, operatorSeedPrerequisites };
}
