import crypto from 'node:crypto';
import {
  applyFounderEdit,
  applyPendingFeatureRevision,
  archiveFeatureInventoryItem,
  assertHumanActorForFeatureApproval,
  buildFeatureRevisionDigestInput,
  createActorId,
  createEvidenceLocator,
  createEvidenceReference,
  createFeatureEvidenceItem,
  createFeatureId,
  createFeatureInventoryItem,
  createFeatureRevision,
  createFeatureRevisionId,
  createFeatureSourcePriority,
  createProductId,
  createProductScope,
  createSourceId,
  createSourceRevisionId,
  deriveFeatureStableKey,
  dismissPendingFeatureRevision,
  isReservedLegacyProductId,
  LegacyScopeAssignmentError,
  now,
  resolveFeatureOverlapCandidate,
  transitionFeatureLifecycle,
  unarchiveFeatureInventoryItem,
  type AuthenticatedActor,
  type FeatureAuthority,
  type FeatureEvidenceItem,
  type FeatureId,
  type FeatureInventoryItem,
  type FeatureOverlapCandidate,
  type FeatureOverlapId,
  type FeatureRevision,
  type FeatureSourcePriority,
  type ProductId
} from '@solutions-studio/domain';
import type {
  ArchiveFeatureRequestDto,
  CreateFeatureRequestDto,
  EditFeatureRequestDto,
  ListFeatureOverlapsQueryDto,
  ListFeaturesQueryDto,
  ResolvedFeatureEvidenceLinkDto,
  ResolveFeatureOverlapRequestDto,
  TransitionFeatureLifecycleRequestDto
} from '@solutions-studio/contracts';
import type { IAuthorizationPolicy } from '../../ports/identity/IAuthorizationPolicy.js';
import type { IFeatureInventoryRepository } from '../../ports/persistence/IFeatureInventoryRepository.js';
import type { IRequirementsRepository } from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownProductError } from '../product/ProductErrors.js';
import {
  FeatureNotFoundError,
  FeatureOverlapNotFoundError,
  FeatureRevisionNotFoundError
} from './FeatureInventoryErrors.js';

export interface FeatureWithRevisions {
  readonly item: FeatureInventoryItem;
  readonly activeRevision: FeatureRevision;
  readonly pendingRevision?: FeatureRevision;
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function assertNonLegacyProductId(rawProductId: string): ProductId {
  if (isReservedLegacyProductId(rawProductId)) {
    throw new LegacyScopeAssignmentError(
      'Feature inventory operations are not allowed on legacy unscoped product scope'
    );
  }
  return createProductId(rawProductId);
}

function mapDtoEvidence(
  items: readonly {
    readonly sourceId: string;
    readonly evidenceRef: { readonly sourceRevisionId: string; readonly locator: string };
    readonly sourceWording: string;
  }[]
): readonly FeatureEvidenceItem[] {
  return items.map((e) =>
    createFeatureEvidenceItem({
      sourceId: createSourceId(e.sourceId),
      evidenceRef: createEvidenceReference(
        createSourceRevisionId(e.evidenceRef.sourceRevisionId),
        createEvidenceLocator(e.evidenceRef.locator)
      ),
      sourceWording: e.sourceWording
    })
  );
}

function mapDtoPriority(
  p:
    | {
        readonly statedLabel: string;
        readonly evidenceRef: { readonly sourceRevisionId: string; readonly locator: string };
        readonly sourceExcerpt: string;
      }
    | undefined
): FeatureSourcePriority | undefined {
  if (!p) {
    return undefined;
  }
  return createFeatureSourcePriority({
    statedLabel: p.statedLabel,
    evidenceRef: createEvidenceReference(
      createSourceRevisionId(p.evidenceRef.sourceRevisionId),
      createEvidenceLocator(p.evidenceRef.locator)
    ),
    sourceExcerpt: p.sourceExcerpt
  });
}

export class ListFeaturesUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly query: ListFeaturesQueryDto;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly FeatureWithRevisions[]> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = assertNonLegacyProductId(input.productId);
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const items = await this.featureRepo.listFeatures(productId, {
      lifecycleState: input.query.lifecycleState,
      includeArchived: input.query.includeArchived,
      limit: input.query.limit,
      offset: input.query.offset
    });

    const results: FeatureWithRevisions[] = [];
    for (const item of items) {
      const activeRevision = await this.featureRepo.getFeatureRevision(
        productId,
        item.activeRevisionId
      );
      if (!activeRevision) {
        continue;
      }
      if (input.query.proposedGroup && activeRevision.proposedGroup !== input.query.proposedGroup) {
        continue;
      }
      const pendingRevision = item.pendingRevisionId
        ? await this.featureRepo.getFeatureRevision(productId, item.pendingRevisionId)
        : undefined;
      results.push({
        item,
        activeRevision,
        ...(pendingRevision ? { pendingRevision } : {})
      });
    }
    return results;
  }
}

export class GetFeatureUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureWithRevisions> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = assertNonLegacyProductId(input.productId);
    const featureId = createFeatureId(input.featureId);

    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const item = await this.featureRepo.getFeature(productId, featureId);
    if (!item) {
      throw new FeatureNotFoundError(productId, featureId);
    }
    const activeRevision = await this.featureRepo.getFeatureRevision(
      productId,
      item.activeRevisionId
    );
    if (!activeRevision) {
      throw new FeatureRevisionNotFoundError(productId, item.activeRevisionId);
    }
    const pendingRevision = item.pendingRevisionId
      ? await this.featureRepo.getFeatureRevision(productId, item.pendingRevisionId)
      : undefined;

    return {
      item,
      activeRevision,
      ...(pendingRevision ? { pendingRevision } : {})
    };
  }
}

export class ListFeatureRevisionsUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly FeatureRevision[]> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = assertNonLegacyProductId(input.productId);
    const featureId = createFeatureId(input.featureId);
    const item = await this.featureRepo.getFeature(productId, featureId);
    if (!item) {
      throw new FeatureNotFoundError(productId, featureId);
    }
    return this.featureRepo.listFeatureRevisions(productId, featureId);
  }
}

export class CreateManualFeatureUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly request: CreateFeatureRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureWithRevisions> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    if (input.request.lifecycleState === 'accepted') {
      assertHumanActorForFeatureApproval(input.actor.actorType, 'create accepted feature');
      this.authorizationPolicy.authorize(input.actor, 'candidate:approve');
    }

    const productId = assertNonLegacyProductId(input.productId);
    const product = await this.requirementsRepo.getProduct(productId);
    if (!product) {
      throw new UnknownProductError(productId);
    }

    const scope = createProductScope(productId);
    const featureId = createFeatureId(`FEAT-${crypto.randomUUID()}`);
    const revisionId = createFeatureRevisionId(`FREV-${crypto.randomUUID()}`);
    const timestamp = now();
    const actorId = createActorId(input.actor.id);

    const targetUsers = input.request.targetUsers ?? [];
    const unknowns = input.request.unknowns ?? [];
    const confidence = input.request.confidence ?? 'high';
    const lifecycleState = input.request.lifecycleState ?? 'proposed';
    const evidence = mapDtoEvidence(input.request.evidence ?? []);
    const sourcePriority = mapDtoPriority(input.request.sourcePriority);

    const contentDigest = sha256Hex(
      buildFeatureRevisionDigestInput({
        title: input.request.title,
        conciseOutcome: input.request.conciseOutcome,
        targetUsers,
        proposedGroup: input.request.proposedGroup,
        sourcePriority,
        confidence,
        unknowns,
        evidence
      })
    );

    const authority: FeatureAuthority =
      lifecycleState === 'accepted' ? 'founder-approved' : 'ai-advisory';

    const initialRevision = createFeatureRevision({
      id: revisionId,
      featureId,
      productId,
      revisionNumber: 1,
      revisionOrigin: 'founder-authored',
      authority,
      title: input.request.title,
      conciseOutcome: input.request.conciseOutcome,
      targetUsers,
      proposedGroup: input.request.proposedGroup,
      sourcePriority,
      confidence,
      unknowns,
      evidence,
      contentDigest,
      createdBy: actorId,
      createdByActorType: input.actor.actorType,
      createdAt: timestamp,
      changeSummary: 'Manually authored feature'
    });

    const baseKey =
      input.request.stableKey ??
      deriveFeatureStableKey(input.request.title, featureId.slice(0, 12));

    const item = createFeatureInventoryItem({
      id: featureId,
      scope,
      stableKey: baseKey,
      initialRevision,
      lifecycleState,
      approvedByName: input.actor.name
    });

    const saved = await this.featureRepo.createFeatureWithRevision(item, initialRevision);
    return { item: saved.item, activeRevision: saved.revision };
  }
}

export class EditFeatureUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly request: EditFeatureRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureWithRevisions> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');

    const productId = assertNonLegacyProductId(input.productId);
    const featureId = createFeatureId(input.featureId);
    const existing = await this.featureRepo.getFeature(productId, featureId);
    if (!existing) {
      throw new FeatureNotFoundError(productId, featureId);
    }

    if (existing.lifecycleState === 'accepted') {
      assertHumanActorForFeatureApproval(input.actor.actorType, 'edit accepted feature');
      this.authorizationPolicy.authorize(input.actor, 'candidate:approve');
    }

    const activeRev = await this.featureRepo.getFeatureRevision(
      productId,
      existing.activeRevisionId
    );
    if (!activeRev) {
      throw new FeatureRevisionNotFoundError(productId, existing.activeRevisionId);
    }

    const title = input.request.title ?? activeRev.title;
    const conciseOutcome = input.request.conciseOutcome ?? activeRev.conciseOutcome;
    const targetUsers = input.request.targetUsers ?? activeRev.targetUsers;
    const proposedGroup =
      input.request.proposedGroup === null
        ? undefined
        : (input.request.proposedGroup ?? activeRev.proposedGroup);
    const sourcePriority =
      input.request.sourcePriority === null
        ? undefined
        : input.request.sourcePriority !== undefined
          ? mapDtoPriority(input.request.sourcePriority)
          : activeRev.sourcePriority;
    const confidence = input.request.confidence ?? activeRev.confidence;
    const unknowns = input.request.unknowns ?? activeRev.unknowns;
    const evidence =
      input.request.evidence !== undefined
        ? mapDtoEvidence(input.request.evidence)
        : activeRev.evidence;

    const contentDigest = sha256Hex(
      buildFeatureRevisionDigestInput({
        title,
        conciseOutcome,
        targetUsers,
        proposedGroup,
        sourcePriority,
        confidence,
        unknowns,
        evidence
      })
    );

    const newRevision = createFeatureRevision({
      id: createFeatureRevisionId(`FREV-${crypto.randomUUID()}`),
      featureId,
      productId,
      revisionNumber: existing.latestRevisionNumber + 1,
      supersedesRevisionId: activeRev.id,
      revisionOrigin: 'founder-edited',
      authority: existing.lifecycleState !== 'proposed' ? 'founder-approved' : activeRev.authority,
      title,
      conciseOutcome,
      targetUsers,
      proposedGroup,
      sourcePriority,
      confidence,
      unknowns,
      evidence,
      contentDigest,
      createdBy: createActorId(input.actor.id),
      createdByActorType: input.actor.actorType,
      createdAt: now(),
      changeSummary: input.request.changeSummary ?? 'Manual feature edit'
    });

    const updatedItem = applyFounderEdit(existing, newRevision, input.actor.actorType);
    const saved = await this.featureRepo.appendFeatureRevisionAndUpdateItem(
      updatedItem,
      newRevision,
      input.request.expectedVersion
    );

    return { item: saved.item, activeRevision: saved.revision };
  }
}

export class TransitionFeatureLifecycleUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly request: TransitionFeatureLifecycleRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureWithRevisions> {
    assertHumanActorForFeatureApproval(input.actor.actorType, input.request.action);
    this.authorizationPolicy.authorize(input.actor, 'candidate:approve');

    const productId = assertNonLegacyProductId(input.productId);
    const featureId = createFeatureId(input.featureId);
    const existing = await this.featureRepo.getFeature(productId, featureId);
    if (!existing) {
      throw new FeatureNotFoundError(productId, featureId);
    }

    const timestamp = now();
    const actorId = createActorId(input.actor.id);
    let updated: FeatureInventoryItem;

    switch (input.request.action) {
      case 'accept':
      case 'defer':
      case 'reject':
      case 'reopen': {
        const targetState =
          input.request.action === 'accept'
            ? 'accepted'
            : input.request.action === 'defer'
              ? 'deferred'
              : input.request.action === 'reject'
                ? 'rejected'
                : 'proposed';
        updated = transitionFeatureLifecycle(existing, {
          targetState,
          actorId,
          actorName: input.actor.name,
          actorType: input.actor.actorType,
          now: timestamp
        });
        break;
      }
      case 'apply-pending-revision': {
        if (!existing.pendingRevisionId) {
          throw new FeatureRevisionNotFoundError(productId, 'pending');
        }
        const pendingRev = await this.featureRepo.getFeatureRevision(
          productId,
          existing.pendingRevisionId
        );
        if (!pendingRev) {
          throw new FeatureRevisionNotFoundError(productId, existing.pendingRevisionId);
        }
        updated = applyPendingFeatureRevision(existing, pendingRev, {
          actorId,
          actorName: input.actor.name,
          actorType: input.actor.actorType,
          now: timestamp
        });
        break;
      }
      case 'dismiss-pending-revision': {
        updated = dismissPendingFeatureRevision(existing, {
          actorId,
          actorType: input.actor.actorType,
          now: timestamp
        });
        break;
      }
    }

    const saved = await this.featureRepo.updateFeatureItem(updated, input.request.expectedVersion);
    const activeRevision = await this.featureRepo.getFeatureRevision(
      productId,
      saved.activeRevisionId
    );
    if (!activeRevision) {
      throw new FeatureRevisionNotFoundError(productId, saved.activeRevisionId);
    }
    const pendingRevision = saved.pendingRevisionId
      ? await this.featureRepo.getFeatureRevision(productId, saved.pendingRevisionId)
      : undefined;

    return {
      item: saved,
      activeRevision,
      ...(pendingRevision ? { pendingRevision } : {})
    };
  }
}

export class ArchiveFeatureUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly request: ArchiveFeatureRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureInventoryItem> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = assertNonLegacyProductId(input.productId);
    const featureId = createFeatureId(input.featureId);
    const existing = await this.featureRepo.getFeature(productId, featureId);
    if (!existing) {
      throw new FeatureNotFoundError(productId, featureId);
    }

    const actorId = createActorId(input.actor.id);
    const timestamp = now();
    const updated = input.request.archived
      ? archiveFeatureInventoryItem(existing, {
          actorId,
          now: timestamp,
          rationale: input.request.rationale
        })
      : unarchiveFeatureInventoryItem(existing, {
          actorId,
          now: timestamp
        });

    return this.featureRepo.updateFeatureItem(updated, input.request.expectedVersion);
  }
}

export class ResolveFeatureEvidenceUseCase {
  constructor(
    private readonly requirementsRepo: IRequirementsRepository,
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly featureId: string;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly ResolvedFeatureEvidenceLinkDto[]> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = assertNonLegacyProductId(input.productId);
    const featureId = createFeatureId(input.featureId);
    const item = await this.featureRepo.getFeature(productId, featureId);
    if (!item) {
      throw new FeatureNotFoundError(productId, featureId);
    }
    const activeRev = await this.featureRepo.getFeatureRevision(productId, item.activeRevisionId);
    if (!activeRev) {
      throw new FeatureRevisionNotFoundError(productId, item.activeRevisionId);
    }

    const productScope = createProductScope(productId);
    const resolvedLinks: ResolvedFeatureEvidenceLinkDto[] = [];
    for (const ev of activeRev.evidence) {
      const sourceRev = await this.requirementsRepo.getSourceRevision(
        ev.evidenceRef.sourceRevisionId,
        productScope
      );
      const source = await this.requirementsRepo.getSource(ev.sourceId, productId);

      if (!sourceRev || !source || source.scope?.productId !== productId) {
        resolvedLinks.push({
          sourceId: ev.sourceId,
          sourceRevisionId: ev.evidenceRef.sourceRevisionId,
          locator: ev.evidenceRef.locator,
          sourceWording: ev.sourceWording,
          resolved: false,
          sourceStatus: 'MISSING',
          matchesPreservedWording: false
        });
        continue;
      }

      const locatorEntry = sourceRev.locatorIndex?.find(
        (entry) => entry.locator === ev.evidenceRef.locator
      );
      const lines = sourceRev.rawText.replace(/\r\n/g, '\n').split('\n');
      const currentText = locatorEntry
        ? lines
            .slice(
              Math.max(0, locatorEntry.startLine - 1),
              Math.min(lines.length, locatorEntry.endLine)
            )
            .join('\n')
            .trim()
        : sourceRev.rawText.trim();

      const normCurrent = currentText.replace(/\s+/g, ' ').toLowerCase();
      const normWording = ev.sourceWording.replace(/\s+/g, ' ').toLowerCase();
      const matchesPreservedWording = normCurrent.includes(normWording);

      const sourceStatus =
        source.lifecycleState === 'ARCHIVED'
          ? 'ARCHIVED'
          : source.activeRevisionId === sourceRev.revision.id
            ? 'ACTIVE'
            : 'SUPERSEDED';

      resolvedLinks.push({
        sourceId: ev.sourceId,
        sourceRevisionId: ev.evidenceRef.sourceRevisionId,
        locator: ev.evidenceRef.locator,
        sourceWording: ev.sourceWording,
        resolved: Boolean(locatorEntry) || sourceRev.rawText.trim().length > 0,
        sourceStatus,
        ...(locatorEntry ? { headingPath: locatorEntry.headingPath } : {}),
        ...(locatorEntry
          ? { startLine: locatorEntry.startLine, endLine: locatorEntry.endLine }
          : {}),
        currentText,
        matchesPreservedWording
      });
    }

    return resolvedLinks;
  }
}

export class ListFeatureOverlapsUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly query: ListFeatureOverlapsQueryDto;
    readonly actor: AuthenticatedActor;
  }): Promise<readonly FeatureOverlapCandidate[]> {
    this.authorizationPolicy.authorize(input.actor, 'product:manage');
    const productId = assertNonLegacyProductId(input.productId);
    return this.featureRepo.listOverlapCandidates(productId, {
      status: input.query.status,
      relationshipKind: input.query.relationshipKind,
      featureId: input.query.featureId ? createFeatureId(input.query.featureId) : undefined
    });
  }
}

export class ResolveFeatureOverlapUseCase {
  constructor(
    private readonly featureRepo: IFeatureInventoryRepository,
    private readonly authorizationPolicy: IAuthorizationPolicy
  ) {}

  async execute(input: {
    readonly productId: string;
    readonly overlapId: FeatureOverlapId;
    readonly request: ResolveFeatureOverlapRequestDto;
    readonly actor: AuthenticatedActor;
  }): Promise<FeatureOverlapCandidate> {
    if (
      input.request.status === 'confirmed-duplicate' ||
      input.request.status === 'merged' ||
      input.request.status === 'conflict-acknowledged'
    ) {
      assertHumanActorForFeatureApproval(
        input.actor.actorType,
        `resolve overlap as ${input.request.status}`
      );
      this.authorizationPolicy.authorize(input.actor, 'candidate:approve');
    } else {
      this.authorizationPolicy.authorize(input.actor, 'product:manage');
    }

    const productId = assertNonLegacyProductId(input.productId);
    const overlap = await this.featureRepo.getOverlapCandidate(productId, input.overlapId);
    if (!overlap) {
      throw new FeatureOverlapNotFoundError(productId, input.overlapId);
    }

    const timestamp = now();
    const actorId = createActorId(input.actor.id);
    const resolved = resolveFeatureOverlapCandidate(overlap, {
      status: input.request.status,
      actorId,
      actorType: input.actor.actorType,
      now: timestamp,
      rationale: input.request.rationale
    });

    if (input.request.status === 'merged') {
      const primaryId: FeatureId = input.request.primaryFeatureId
        ? createFeatureId(input.request.primaryFeatureId)
        : overlap.sourceFeatureId;
      const secondaryId: FeatureId =
        primaryId === overlap.sourceFeatureId ? overlap.targetFeatureId : overlap.sourceFeatureId;

      if (primaryId !== overlap.sourceFeatureId && primaryId !== overlap.targetFeatureId) {
        throw new FeatureNotFoundError(productId, primaryId);
      }

      const primary = await this.featureRepo.getFeature(productId, primaryId);
      const secondary = await this.featureRepo.getFeature(productId, secondaryId);
      if (!primary || !secondary) {
        throw new FeatureNotFoundError(productId, !primary ? primaryId : secondaryId);
      }
      const primaryRev = await this.featureRepo.getFeatureRevision(
        productId,
        primary.activeRevisionId
      );
      const secondaryRev = await this.featureRepo.getFeatureRevision(
        productId,
        secondary.activeRevisionId
      );

      if (primaryRev && secondaryRev && !primary.archived) {
        // Merge evidence and unknowns from secondary into a new immutable revision on primary
        const mergedEvidenceMap = new Map<string, FeatureEvidenceItem>();
        for (const ev of [...primaryRev.evidence, ...secondaryRev.evidence]) {
          mergedEvidenceMap.set(
            `${ev.sourceId}|${ev.evidenceRef.sourceRevisionId}|${ev.evidenceRef.locator}`,
            ev
          );
        }
        const mergedEvidence = [...mergedEvidenceMap.values()];
        const mergedUsers = [...new Set([...primaryRev.targetUsers, ...secondaryRev.targetUsers])];
        const mergedUnknowns = [...new Set([...primaryRev.unknowns, ...secondaryRev.unknowns])];
        const contentDigest = sha256Hex(
          buildFeatureRevisionDigestInput({
            title: primaryRev.title,
            conciseOutcome: primaryRev.conciseOutcome,
            targetUsers: mergedUsers,
            proposedGroup: primaryRev.proposedGroup,
            sourcePriority: primaryRev.sourcePriority,
            confidence: primaryRev.confidence,
            unknowns: mergedUnknowns,
            evidence: mergedEvidence
          })
        );

        const mergedRev = createFeatureRevision({
          id: createFeatureRevisionId(`FREV-${crypto.randomUUID()}`),
          featureId: primary.id,
          productId,
          revisionNumber: primary.latestRevisionNumber + 1,
          supersedesRevisionId: primaryRev.id,
          revisionOrigin: 'founder-merged',
          authority:
            primary.lifecycleState !== 'proposed' ? 'founder-approved' : primaryRev.authority,
          title: primaryRev.title,
          conciseOutcome: primaryRev.conciseOutcome,
          targetUsers: mergedUsers,
          proposedGroup: primaryRev.proposedGroup,
          sourcePriority: primaryRev.sourcePriority,
          confidence: primaryRev.confidence,
          unknowns: mergedUnknowns,
          evidence: mergedEvidence,
          contentDigest,
          createdBy: actorId,
          createdByActorType: input.actor.actorType,
          createdAt: timestamp,
          changeSummary: `Merged duplicate feature ${secondary.id} into ${primary.id}`
        });
        const updatedPrimary = applyFounderEdit(primary, mergedRev, input.actor.actorType);
        await this.featureRepo.appendFeatureRevisionAndUpdateItem(
          updatedPrimary,
          mergedRev,
          primary.version
        );
      }

      if (!secondary.archived) {
        const archivedSecondary = archiveFeatureInventoryItem(secondary, {
          actorId,
          now: timestamp,
          rationale: `Merged into canonical feature ${primary.id}`
        });
        await this.featureRepo.updateFeatureItem(archivedSecondary, secondary.version);
      }
    }

    return this.featureRepo.updateOverlapCandidate(resolved);
  }
}
