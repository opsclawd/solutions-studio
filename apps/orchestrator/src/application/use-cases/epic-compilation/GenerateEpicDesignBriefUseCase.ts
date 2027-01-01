import { randomUUID } from 'node:crypto';
import type {
  AuthenticatedActor,
  DesignBriefActorEntry,
  DesignBriefKnownStateEntry,
  DesignBriefScreenRouteEntry,
  EpicCompilationCandidate,
  EpicCompilationCandidateId,
  EpicDesignBriefRevision,
  ProductId
} from '@solutions-studio/domain';
import {
  createEpicDesignBriefRevision,
  createInitiativeScope,
  createProductScope,
  EpicCompilationCandidateNotFoundError,
  EpicDesignBriefValidationError,
  evaluateDesignBranchPolicy,
  now
} from '@solutions-studio/domain';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';

export interface GenerateEpicDesignBriefInput {
  readonly productId: ProductId;
  readonly candidateId: EpicCompilationCandidateId;
  readonly actor: AuthenticatedActor;
  readonly forceRegenerate?: boolean;
  readonly enterWaitingForDesign?: boolean;
}

export interface GenerateEpicDesignBriefOutput {
  readonly designBrief: EpicDesignBriefRevision;
  readonly reusedExisting: boolean;
  readonly candidate?: EpicCompilationCandidate;
}

export class GenerateEpicDesignBriefUseCase {
  constructor(
    private readonly epicCompilationRepo: IEpicCompilationRepository,
    private readonly requirementsRepo: IRequirementsRepository
  ) {}

  async execute(input: GenerateEpicDesignBriefInput): Promise<GenerateEpicDesignBriefOutput> {
    const candidate = await this.epicCompilationRepo.getCandidate(
      input.candidateId,
      input.productId
    );
    if (!candidate) {
      throw new EpicCompilationCandidateNotFoundError(input.candidateId, input.productId);
    }

    const manifest = candidate.inputManifest;
    if (!manifest.approvedBaselineId || !manifest.approvedBaselineDigest) {
      throw new EpicDesignBriefValidationError(
        `Candidate '${candidate.id}' must pin an approved requirements baseline before generating a design brief`
      );
    }

    const scope = createInitiativeScope(candidate.productId, candidate.initiativeId);
    const [initiative, latestSpec, latestFoundation, latestSharedDesign, baseline, findings] =
      await Promise.all([
        this.requirementsRepo.getInitiative(candidate.initiativeId, candidate.productId),
        this.epicCompilationRepo.getLatestBehavioralSpecRevision(candidate.id, candidate.productId),
        this.epicCompilationRepo.getLatestArchitectureFoundationRevision(
          candidate.id,
          candidate.productId
        ),
        this.epicCompilationRepo.getLatestSharedSolutionDesignRevision(
          candidate.id,
          candidate.productId
        ),
        this.requirementsRepo.getRequirementsBaseline(manifest.approvedBaselineId, scope),
        this.requirementsRepo.listCandidateFindings(scope)
      ]);

    const requirements = (
      await Promise.all(
        (baseline?.requirementRevisions ?? []).map((revId) =>
          this.requirementsRepo.getRequirementRevision(revId, scope)
        )
      )
    ).filter((r): r is NonNullable<typeof r> => r !== undefined);

    let productDesignSystem:
      | {
          readonly artifactId: string;
          readonly revisionId: string;
          readonly revisionNumber: number;
          readonly manifestDigest: string;
        }
      | undefined;
    const designSystemConstraints: Array<{
      readonly constraintKey: string;
      readonly source: 'product-design-system' | 'architecture-policy';
      readonly rule: string;
      readonly tokensOrComponents: readonly string[];
    }> = [];

    if (manifest.designBranch.productDesignSystemRevisionId) {
      const rev = await this.requirementsRepo.getDesignArtifactRevision(
        manifest.designBranch.productDesignSystemRevisionId,
        createProductScope(candidate.productId)
      );
      if (rev) {
        productDesignSystem = {
          artifactId: rev.designArtifactId,
          revisionId: rev.id,
          revisionNumber: rev.revision,
          manifestDigest: rev.manifestDigest
        };
        designSystemConstraints.push({
          constraintKey: `pds-${rev.id}`,
          source: 'product-design-system',
          rule: `Follow pinned Product Design System '${rev.id}' (rev ${rev.revision}, status ${rev.visualIntentStatus})`,
          tokensOrComponents: rev.assets.map((a) => a.relativePath)
        });
      }
    }

    if (manifest.architecturePolicyRef) {
      designSystemConstraints.push({
        constraintKey: `policy-${manifest.architecturePolicyRef.policyRevisionId}`,
        source: 'architecture-policy',
        rule: `Respect Architecture Policy '${manifest.architecturePolicyRef.policyRevisionId}'`,
        tokensOrComponents: []
      });
    }

    let repositorySnapshot:
      | {
          readonly repositoryId: string;
          readonly snapshotId: string;
          readonly commitSha: string;
        }
      | undefined;
    const repositoryUiConventions: Array<{
      readonly conventionKey: string;
      readonly authority: 'observed-repository-convention';
      readonly observation: string;
      readonly evidencePaths: readonly string[];
    }> = [];

    if (
      manifest.target.mode === 'registered-execution' &&
      manifest.target.repositorySnapshotId &&
      manifest.target.commitSha
    ) {
      repositorySnapshot = {
        repositoryId: manifest.target.repositoryId,
        snapshotId: manifest.target.repositorySnapshotId,
        commitSha: manifest.target.commitSha
      };
      const snapshot = await this.requirementsRepo.getRepositoryContextSnapshot(
        manifest.target.repositorySnapshotId,
        candidate.productId
      );
      if (snapshot?.designEvidence) {
        repositoryUiConventions.push({
          conventionKey: 'repo-ui-evidence',
          authority: 'observed-repository-convention',
          observation: `Observed UI framework/styling patterns (${snapshot.designEvidence.status})`,
          evidencePaths: [
            ...snapshot.designEvidence.designDocs.map((d) => d.path),
            ...snapshot.designEvidence.tokensAndThemes.map((t) => t.path),
            ...snapshot.designEvidence.uiRoutes.map((r) => r.path)
          ]
        });
      }
    }

    const actors: DesignBriefActorEntry[] = [
      {
        actorKey: 'founder-operator',
        label: 'Founder / Authenticated Operator',
        permissionsSummary: 'Authenticated initiative operator with decision/approval rights',
        sourceRequirementIds: requirements.slice(0, 3).map((r) => r.id)
      }
    ];

    const screensAndRoutes: DesignBriefScreenRouteEntry[] = [];
    const knownStates: DesignBriefKnownStateEntry[] = [];

    if (latestSpec) {
      for (const ui of latestSpec.uiContext.knownInteractions ?? []) {
        const screenKey = ui.screenId || 'main-surface';
        if (!screensAndRoutes.some((s) => s.screenKey === screenKey)) {
          screensAndRoutes.push({
            screenKey,
            label: screenKey,
            route: `/${screenKey.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`,
            purpose: ui.expectedBehavior,
            primaryActors: ['founder-operator'],
            linkedRequirementIds: [...ui.requirementRevisionIds]
          });
          for (const stateKind of ['loading', 'empty', 'error', 'success'] as const) {
            knownStates.push({
              screenKey,
              stateKind,
              stateLabel: `${screenKey} ${stateKind} state`,
              behaviorSummary: `Explicit ${stateKind} state required for ${screenKey}`
            });
          }
        }
      }
    }

    if (screensAndRoutes.length === 0) {
      screensAndRoutes.push({
        screenKey: 'primary-workspace',
        label: initiative?.name ? `${initiative.name} Workspace` : 'Primary Workspace',
        route: '/workspace',
        purpose: initiative?.description || 'Primary initiative user workflow surface',
        primaryActors: ['founder-operator'],
        linkedRequirementIds: requirements.slice(0, 5).map((r) => r.id)
      });
      for (const stateKind of ['loading', 'empty', 'error', 'success'] as const) {
        knownStates.push({
          screenKey: 'primary-workspace',
          stateKind,
          stateLabel: `Primary workspace ${stateKind} state`,
          behaviorSummary: `Explicit ${stateKind} state required for primary-workspace`
        });
      }
    }

    const interactions = (latestSpec?.uiContext.knownInteractions ?? []).map((ui, idx) => ({
      interactionKey: `ui-${idx + 1}`,
      screenKey: ui.screenId || 'primary-workspace',
      trigger: ui.trigger,
      expectedOutcome: ui.expectedBehavior,
      isDestructive: /delete|remove|archive|revoke|purge|destroy/i.test(
        `${ui.trigger} ${ui.expectedBehavior}`
      )
    }));

    const openFindings = findings.filter((f) => f.disposition === 'OPEN');
    const unresolvedDecisions = openFindings.map((f) => ({
      decisionKey: f.id,
      title: `${f.type} (${f.severity})`,
      question: f.impact ?? `Resolve ${f.type} finding '${f.id}'`,
      blocking: f.severity === 'blocker'
    }));

    const existingRevisions = await this.epicCompilationRepo.listDesignBriefRevisions(
      candidate.id,
      candidate.productId
    );
    const latestExisting = existingRevisions[0];
    const nextRevisionNumber = (latestExisting?.revisionNumber ?? 0) + 1;
    const briefId = latestExisting?.briefId ?? `edb-${randomUUID()}`;

    const brief = createEpicDesignBriefRevision({
      id: `edbrev-${randomUUID()}`,
      briefId,
      productId: candidate.productId,
      initiativeId: candidate.initiativeId,
      candidateId: candidate.id,
      scope: createInitiativeScope(candidate.productId, candidate.initiativeId),
      revisionNumber: nextRevisionNumber,
      ...(latestExisting ? { supersedesRevisionId: latestExisting.id } : {}),
      status: 'ACTIVE',
      title: initiative?.name
        ? `${initiative.name} — External Design Brief`
        : `Initiative ${candidate.initiativeId} — External Design Brief`,
      summary:
        initiative?.description ||
        `Portable design brief compiled from approved baseline '${manifest.approvedBaselineId}'`,
      pinnedInputs: {
        approvedBaselineId: manifest.approvedBaselineId,
        approvedBaselineDigest: manifest.approvedBaselineDigest,
        ...(latestSpec
          ? {
              behavioralSpecRevisionId: latestSpec.id,
              behavioralSpecDigest: latestSpec.specContentDigest
            }
          : {}),
        ...(manifest.architecturePolicyRef
          ? { architecturePolicyRef: manifest.architecturePolicyRef }
          : {}),
        ...(latestFoundation ? { architectureFoundationRevisionId: latestFoundation.id } : {}),
        ...(latestSharedDesign ? { sharedSolutionDesignRevisionId: latestSharedDesign.id } : {}),
        ...(repositorySnapshot ? { repositorySnapshot: repositorySnapshot as never } : {}),
        ...(productDesignSystem ? { productDesignSystem: productDesignSystem as never } : {}),
        pinnedSourceRevisions: manifest.pinnedSourceRevisions,
        ...(manifest.contextManifestId ? { contextManifestId: manifest.contextManifestId } : {}),
        ...(manifest.contextManifestHash
          ? { contextManifestHash: manifest.contextManifestHash }
          : {})
      },
      actors,
      journeys: requirements.slice(0, 5).map((r, idx) => ({
        journeyKey: `journey-${idx + 1}`,
        title: r.statement.slice(0, 80),
        actors: ['founder-operator'],
        steps: [r.statement],
        sourceRequirementIds: [r.id]
      })),
      screensAndRoutes,
      knownStates,
      interactions,
      responsiveExpectations: [
        {
          breakpoint: 'mobile',
          viewportRange: '320px–767px',
          layoutExpectation: 'Single-column responsive layout without horizontal overflow'
        },
        {
          breakpoint: 'desktop',
          viewportRange: '1024px+',
          layoutExpectation: 'Multi-region workspace layout preserving keyboard tab order'
        }
      ],
      accessibilityExpectations: [
        {
          standard: 'WCAG 2.1 AA',
          requirement:
            'Keyboard operable controls, visible focus, semantic landmarks, 4.5:1 contrast',
          verificationHint: 'Verify keyboard navigation and axe/ARIA landmark checks'
        }
      ],
      productDesignSystemConstraints: designSystemConstraints,
      repositoryUiConventions,
      businessAndPolicyBoundaries: [],
      assumptions: (latestSpec?.assumptions ?? []).map((a, idx) => ({
        assumptionKey: `spec-assumption-${idx + 1}`,
        statement: a.statement,
        impactIfWrong: 'Requires scope/design reconciliation before approval'
      })),
      unresolvedDecisions,
      disclosurePreview: {
        includedSections: [
          'actors',
          'journeys',
          'screensAndRoutes',
          'knownStates',
          'interactions',
          'responsiveExpectations',
          'accessibilityExpectations',
          'productDesignSystemConstraints',
          'repositoryUiConventions',
          'businessAndPolicyBoundaries'
        ],
        includedRevisions: [
          `baseline:${manifest.approvedBaselineId}`,
          ...(latestSpec ? [`behavioral-spec:${latestSpec.id}`] : []),
          ...(productDesignSystem ? [`design-system:${productDesignSystem.revisionId}`] : [])
        ],
        omittedItems: [
          'credentials-and-secrets (never exported)',
          'raw-binary-assets (manual reference only)'
        ],
        transferNotice:
          'Safe for manual transfer to an external design tool. No credentials or internal tokens are included.'
      },
      createdAt: now(),
      createdBy: input.actor.id
    });

    let resultBrief = latestExisting;
    let reusedExisting = true;
    if (
      input.forceRegenerate ||
      !latestExisting ||
      latestExisting.status !== 'ACTIVE' ||
      latestExisting.inputDigest !== brief.inputDigest ||
      latestExisting.briefContentDigest !== brief.briefContentDigest
    ) {
      resultBrief = await this.epicCompilationRepo.createDesignBriefRevision(brief);
      reusedExisting = false;
    }

    let resultCandidate = candidate;
    if (
      input.enterWaitingForDesign &&
      candidate.lifecycleStatus !== 'waiting-for-design' &&
      evaluateDesignBranchPolicy(manifest.designBranch).isDesignActive
    ) {
      resultCandidate = await this.epicCompilationRepo.syncCandidateLifecycleStatus({
        candidateId: candidate.id,
        productId: candidate.productId,
        lifecycleStatus: 'waiting-for-design',
        now: now()
      });
    }

    return {
      designBrief: resultBrief!,
      reusedExisting,
      candidate: resultCandidate
    };
  }
}
