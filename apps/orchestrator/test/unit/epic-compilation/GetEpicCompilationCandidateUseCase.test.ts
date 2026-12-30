import { describe, expect, it, vi } from 'vitest';
import { createAuthenticatedActor } from '@solutions-studio/domain';
import { GetEpicCompilationCandidateUseCase } from '../../../src/application/use-cases/epic-compilation/GetEpicCompilationCandidateUseCase.js';
import type { IAuthorizationPolicy } from '../../../src/application/ports/identity/IAuthorizationPolicy.js';
import type { IBackgroundJobRepository } from '../../../src/application/ports/persistence/IBackgroundJobRepository.js';
import type { IEpicCompilationRepository } from '../../../src/application/ports/persistence/IEpicCompilationRepository.js';
import type { IRequirementsRepository } from '../../../src/application/ports/persistence/IRequirementsRepository.js';
import type { GetEngineeringHandoffBundleUseCase } from '../../../src/application/use-cases/GetEngineeringHandoffBundleUseCase.js';

describe('GetEpicCompilationCandidateUseCase single-flight coalescing', () => {
  it('coalesces concurrent getCandidateDetail calls for the same candidate while still enforcing authorization', async () => {
    let releaseGetCandidate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseGetCandidate = resolve;
    });

    const getCandidate = vi.fn(async () => {
      await gate;
      return null;
    });

    const authz: IAuthorizationPolicy = {
      isAuthorized: (actor, capability) => actor.capabilities.has(capability),
      authorize: vi.fn((actor, capability) => {
        if (!actor.capabilities.has(capability)) {
          throw new Error(`Forbidden: missing ${capability}`);
        }
      })
    };

    const useCase = new GetEpicCompilationCandidateUseCase(
      { getCandidate } as unknown as IEpicCompilationRepository,
      {} as unknown as IBackgroundJobRepository,
      {} as unknown as IRequirementsRepository,
      {} as unknown as GetEngineeringHandoffBundleUseCase,
      authz
    );

    const founder = createAuthenticatedActor({
      id: 'founder-1',
      name: 'Founder',
      actorType: 'human',
      capabilities: ['product:manage']
    });
    const viewer = createAuthenticatedActor({
      id: 'viewer-1',
      name: 'Viewer',
      actorType: 'human',
      capabilities: []
    });

    const req1 = useCase.getCandidateDetail({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'epcand-1',
      actor: founder
    });
    const req2 = useCase.getCandidateDetail({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'epcand-1',
      actor: founder
    });
    const req3 = useCase.getCandidateDetail({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'epcand-1',
      actor: founder
    });

    // Unauthorized caller must still be rejected even while a valid request is in flight
    await expect(
      useCase.getCandidateDetail({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'epcand-1',
        actor: viewer
      })
    ).rejects.toThrow('Forbidden');

    expect(getCandidate).toHaveBeenCalledTimes(1);

    releaseGetCandidate();
    await expect(Promise.allSettled([req1, req2, req3])).resolves.toHaveLength(3);

    // After settling, a subsequent call starts a fresh evaluation
    await expect(
      useCase.getCandidateDetail({
        productId: 'prod-1',
        initiativeId: 'init-1',
        candidateId: 'epcand-1',
        actor: founder
      })
    ).rejects.toThrow();
    expect(getCandidate).toHaveBeenCalledTimes(2);
  });
});
