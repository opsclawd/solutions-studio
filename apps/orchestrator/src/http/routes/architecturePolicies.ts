import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  createRegisteredRepositoryId,
  createRepositorySnapshotId,
  InvalidScopeError,
  type ArchitecturePolicySpecification
} from '@solutions-studio/domain';
import {
  ApproveArchitecturePolicyExceptionRequestDtoSchema,
  ApproveArchitecturePolicyRevisionRequestDtoSchema,
  ArchiveArchitecturePolicyRequestDtoSchema,
  CreateArchitecturePolicyExceptionRequestDtoSchema,
  CreateArchitecturePolicyRequestDtoSchema,
  CreateArchitecturePolicyRevisionRequestDtoSchema,
  ProposePreserveExistingArchitecturePolicyRequestDtoSchema,
  ResolveArchitecturePolicyDecisionRequestDtoSchema,
  ResolveEffectiveArchitecturePolicyRequestDtoSchema,
  RevokeArchitecturePolicyExceptionRequestDtoSchema
} from '@solutions-studio/contracts';
import type {
  ApproveArchitecturePolicyExceptionUseCase,
  ApproveArchitecturePolicyRevisionUseCase,
  ArchiveArchitecturePolicyUseCase,
  CreateArchitecturePolicyExceptionUseCase,
  CreateArchitecturePolicyRevisionUseCase,
  CreateArchitecturePolicyUseCase,
  GetArchitecturePolicyUseCase,
  ListArchitecturePoliciesUseCase,
  ListArchitecturePolicyProfilesUseCase,
  ProposePreserveExistingArchitecturePolicyUseCase,
  RaiseArchitecturePolicyDecisionProposalUseCase,
  ResolveArchitecturePolicyDecisionUseCase,
  ResolveEffectiveArchitecturePolicyUseCase,
  RevokeArchitecturePolicyExceptionUseCase
} from '../../application/use-cases/architecture-policy/index.js';

export interface ArchitecturePolicyRoutesOptions {
  readonly listProfilesUseCase: ListArchitecturePolicyProfilesUseCase;
  readonly listPoliciesUseCase: ListArchitecturePoliciesUseCase;
  readonly getPolicyUseCase: GetArchitecturePolicyUseCase;
  readonly createPolicyUseCase: CreateArchitecturePolicyUseCase;
  readonly proposePreserveExistingUseCase: ProposePreserveExistingArchitecturePolicyUseCase;
  readonly createRevisionUseCase: CreateArchitecturePolicyRevisionUseCase;
  readonly approveRevisionUseCase: ApproveArchitecturePolicyRevisionUseCase;
  readonly archivePolicyUseCase: ArchiveArchitecturePolicyUseCase;
  readonly createExceptionUseCase: CreateArchitecturePolicyExceptionUseCase;
  readonly approveExceptionUseCase: ApproveArchitecturePolicyExceptionUseCase;
  readonly revokeExceptionUseCase: RevokeArchitecturePolicyExceptionUseCase;
  readonly resolveEffectiveUseCase: ResolveEffectiveArchitecturePolicyUseCase;
  readonly raiseDecisionProposalUseCase?: RaiseArchitecturePolicyDecisionProposalUseCase;
  readonly resolveDecisionProposalUseCase: ResolveArchitecturePolicyDecisionUseCase;
}

const ProductParamsSchema = z.object({
  productId: z.string().min(1)
});

const PolicyParamsSchema = z.object({
  productId: z.string().min(1),
  policyId: z.string().min(1)
});

const RevisionParamsSchema = z.object({
  productId: z.string().min(1),
  policyId: z.string().min(1),
  revisionId: z.string().min(1)
});

const ExceptionParamsSchema = z.object({
  productId: z.string().min(1),
  policyId: z.string().min(1),
  exceptionId: z.string().min(1)
});

const ProposalParamsSchema = z.object({
  productId: z.string().min(1),
  proposalId: z.string().min(1)
});

function assertHeaderProductMatchesPath(request: FastifyRequest, productId: string): void {
  const raw = request.headers['x-product-id'];
  if (raw === undefined) return;
  const headerProductId = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerProductId === 'string' && headerProductId.trim() !== productId) {
    throw new InvalidScopeError(
      `Header X-Product-Id '${headerProductId.trim()}' does not match path productId '${productId}'`
    );
  }
}

function extractIdempotencyKey(
  request: FastifyRequest,
  bodyKey: string | undefined
): string | undefined {
  if (bodyKey && bodyKey.trim().length > 0) {
    return bodyKey.trim();
  }
  const headerVal = request.headers['idempotency-key'];
  if (typeof headerVal === 'string' && headerVal.trim().length > 0) {
    return headerVal.trim();
  }
  return undefined;
}

export async function architecturePoliciesRoutes(
  app: FastifyInstance,
  options: ArchitecturePolicyRoutesOptions
): Promise<void> {
  app.get('/api/architecture-policy-profiles', async (request, reply) => {
    const profiles = options.listProfilesUseCase.execute(request.actor!);
    return reply.status(200).send({ profiles });
  });

  app.get('/api/products/:productId/architecture-policies', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const query = z
      .object({
        includeArchived: z
          .enum(['true', 'false'])
          .optional()
          .transform((v) => v !== 'false')
      })
      .parse(request.query ?? {});
    const result = await options.listPoliciesUseCase.execute({
      productId,
      includeArchived: query.includeArchived,
      actor: request.actor!
    });
    return reply.status(200).send(result);
  });

  app.post('/api/products/:productId/architecture-policies', async (request, reply) => {
    const { productId } = ProductParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const body = CreateArchitecturePolicyRequestDtoSchema.parse(request.body ?? {});
    const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
    const result = await options.createPolicyUseCase.execute({
      productId,
      slug: body.slug,
      name: body.name,
      profileKind: body.profileKind,
      ...(body.specification
        ? { specification: body.specification as ArchitecturePolicySpecification }
        : {}),
      ...(body.rationale ? { rationale: body.rationale } : {}),
      actor: request.actor!,
      ...(idempotencyKey ? { idempotencyKey } : {})
    });
    return reply.status(result.replayed ? 200 : 201).send(result);
  });

  app.post(
    '/api/products/:productId/architecture-policies/propose-preserve-existing',
    async (request, reply) => {
      const { productId } = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ProposePreserveExistingArchitecturePolicyRequestDtoSchema.parse(
        request.body ?? {}
      );
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.proposePreserveExistingUseCase.execute({
        productId,
        repositoryId: body.repositoryId,
        ...(body.snapshotId ? { snapshotId: body.snapshotId } : {}),
        ...(body.policyId ? { policyId: body.policyId } : {}),
        ...(body.slug ? { slug: body.slug } : {}),
        ...(body.name ? { name: body.name } : {}),
        ...(body.rationale ? { rationale: body.rationale } : {}),
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(result.replayed ? 200 : 201).send(result);
    }
  );

  app.get('/api/products/:productId/architecture-policies/:policyId', async (request, reply) => {
    const { productId, policyId } = PolicyParamsSchema.parse(request.params);
    assertHeaderProductMatchesPath(request, productId);
    const result = await options.getPolicyUseCase.execute({
      productId,
      policyId,
      actor: request.actor!
    });
    return reply.status(200).send(result);
  });

  app.post(
    '/api/products/:productId/architecture-policies/:policyId/revisions',
    async (request, reply) => {
      const { productId, policyId } = PolicyParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = CreateArchitecturePolicyRevisionRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.createRevisionUseCase.execute({
        productId,
        policyId,
        ...(body.profileKind ? { profileKind: body.profileKind } : {}),
        specification: body.specification as ArchitecturePolicySpecification,
        rationale: body.rationale,
        ...(body.supersedesRevisionId ? { supersedesRevisionId: body.supersedesRevisionId } : {}),
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(result.replayed ? 200 : 201).send(result);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/:policyId/revisions/:revisionId/approve',
    async (request, reply) => {
      const { productId, policyId, revisionId } = RevisionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ApproveArchitecturePolicyRevisionRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.approveRevisionUseCase.execute({
        productId,
        policyId,
        revisionId,
        rationale: body.rationale,
        ...(body.expectedPolicyDigest ? { expectedPolicyDigest: body.expectedPolicyDigest } : {}),
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(200).send(result);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/:policyId/archive',
    async (request, reply) => {
      const { productId, policyId } = PolicyParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ArchiveArchitecturePolicyRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.archivePolicyUseCase.execute({
        productId,
        policyId,
        rationale: body.rationale,
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(200).send(result);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/:policyId/exceptions',
    async (request, reply) => {
      const { productId, policyId } = PolicyParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = CreateArchitecturePolicyExceptionRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.createExceptionUseCase.execute({
        productId,
        policyId,
        ...(body.basePolicyRevisionId ? { basePolicyRevisionId: body.basePolicyRevisionId } : {}),
        scopeKind: body.scopeKind,
        ...(body.repositoryId ? { repositoryId: body.repositoryId } : {}),
        ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}),
        overrides: body.overrides,
        ...(body.compatibleWithRepositoryExceptionIds
          ? { compatibleWithRepositoryExceptionIds: body.compatibleWithRepositoryExceptionIds }
          : {}),
        ...(body.supersedesRepositoryRuleKeys
          ? { supersedesRepositoryRuleKeys: body.supersedesRepositoryRuleKeys }
          : {}),
        applicabilityNotes: body.applicabilityNotes,
        rationale: body.rationale,
        ...(body.expiresAt ? { expiresAt: body.expiresAt } : {}),
        ...(body.reviewCondition ? { reviewCondition: body.reviewCondition } : {}),
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(result.replayed ? 200 : 201).send(result);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/:policyId/exceptions/:exceptionId/approve',
    async (request, reply) => {
      const { productId, policyId, exceptionId } = ExceptionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ApproveArchitecturePolicyExceptionRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.approveExceptionUseCase.execute({
        productId,
        policyId,
        exceptionId,
        rationale: body.rationale,
        ...(body.expectedExceptionDigest
          ? { expectedExceptionDigest: body.expectedExceptionDigest }
          : {}),
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(200).send(result);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/:policyId/exceptions/:exceptionId/revoke',
    async (request, reply) => {
      const { productId, policyId, exceptionId } = ExceptionParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = RevokeArchitecturePolicyExceptionRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.revokeExceptionUseCase.execute({
        productId,
        policyId,
        exceptionId,
        rationale: body.rationale,
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(200).send(result);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/resolve-effective',
    async (request, reply) => {
      const { productId } = ProductParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ResolveEffectiveArchitecturePolicyRequestDtoSchema.parse(request.body ?? {});
      const resolved = await options.resolveEffectiveUseCase.execute({
        productId,
        ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}),
        ...(body.repositoryId ? { repositoryId: body.repositoryId } : {}),
        ...(body.targetMode ? { targetMode: body.targetMode } : {}),
        actor: request.actor!
      });

      if (
        body.raiseDecisionProposalOnConflict &&
        resolved.status === 'blocked' &&
        resolved.basePolicy &&
        options.raiseDecisionProposalUseCase
      ) {
        const conflictBlocker = resolved.blockers[0];
        if (conflictBlocker) {
          const proposal = await options.raiseDecisionProposalUseCase.execute({
            productId,
            ...(body.initiativeId ? { initiativeId: body.initiativeId } : {}),
            policyId: resolved.basePolicy.policyId,
            policyRevisionId: resolved.basePolicy.policyRevisionId,
            policyDigest: resolved.basePolicy.policyDigest,
            ...(conflictBlocker.exceptionIds ? { exceptionIds: conflictBlocker.exceptionIds } : {}),
            ...(body.repositoryId
              ? { repositoryId: createRegisteredRepositoryId(body.repositoryId) }
              : {}),
            ...(resolved.observedEvidence?.repositorySnapshotId
              ? {
                  repositorySnapshotId: createRepositorySnapshotId(
                    resolved.observedEvidence.repositorySnapshotId
                  )
                }
              : {}),
            affectedScopeSummary: `Architecture policy resolution conflict (${conflictBlocker.code})`,
            question: `How should the architecture policy blocker '${conflictBlocker.code}' be resolved?`,
            whyMaterial: conflictBlocker.message,
            alternatives: [
              {
                id: 'preserve-base-policy',
                label: 'Enforce Base Policy & Revoke Conflicting Exception',
                description:
                  'Keep the active founder-approved base policy revision authoritative and revoke or supersede conflicting exceptions.',
                tradeoffs: ['Maintains product-wide consistency'],
                isEngineeringDefault: true
              },
              {
                id: 'authorize-scoped-override',
                label: 'Declare Explicit Cross-Scope Compatibility / New Revision',
                description:
                  'Author an updated exception with explicit cross-scope compatibility or a new policy revision.',
                tradeoffs: ['Requires explicit founder approval of new revision/exception']
              }
            ],
            recommendedAlternativeId: 'preserve-base-policy',
            recommendationRationale:
              'Preserving the approved base policy prevents silent architectural drift until an explicit compatible override is approved.',
            recommendationTradeoffs: ['Blocks compilation until resolved'],
            evidence: [
              {
                kind: 'architecture-policy-revision',
                refId: resolved.basePolicy.policyRevisionId,
                digest: resolved.basePolicy.policyDigest,
                summary: conflictBlocker.message
              }
            ],
            establishedFacts: [
              {
                statement: conflictBlocker.message,
                architecturePolicyEvidence: [
                  {
                    kind: 'architecture-policy-revision',
                    refId: resolved.basePolicy.policyRevisionId,
                    digest: resolved.basePolicy.policyDigest,
                    summary: conflictBlocker.message
                  }
                ]
              }
            ],
            actor: request.actor!
          });
          return reply.status(200).send({ ...resolved, decisionProposal: proposal });
        }
      }

      return reply.status(200).send(resolved);
    }
  );

  app.post(
    '/api/products/:productId/architecture-policies/decision-proposals/:proposalId/resolve',
    async (request, reply) => {
      const { productId, proposalId } = ProposalParamsSchema.parse(request.params);
      assertHeaderProductMatchesPath(request, productId);
      const body = ResolveArchitecturePolicyDecisionRequestDtoSchema.parse(request.body ?? {});
      const idempotencyKey = extractIdempotencyKey(request, body.idempotencyKey);
      const result = await options.resolveDecisionProposalUseCase.execute({
        productId,
        proposalId,
        action: body.action,
        ...(body.selectedAlternativeId
          ? { selectedAlternativeId: body.selectedAlternativeId }
          : {}),
        ...(body.modifiedDecisionContent
          ? { modifiedDecisionContent: body.modifiedDecisionContent }
          : {}),
        rationale: body.rationale,
        expectedVersion: body.expectedVersion,
        expectedInputDigest: body.expectedInputDigest,
        actor: request.actor!,
        ...(idempotencyKey ? { idempotencyKey } : {})
      });
      return reply.status(200).send(result);
    }
  );
}
