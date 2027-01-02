import type { EpicCompilationCandidateDetailResponseDto } from '@solutions-studio/contracts';
import { getEpicCompilationCandidateDetail } from '../../epic/api/epicCompilationApi';
import { getProductBackgroundJob } from '../../roadmap/api/roadmapApi';
import { useElapsedSeconds, useNonOverlappingPolling } from '../../shared/useNonOverlappingPolling';

const MAX_POLL_ERRORS = 5;

export function useStep3Polling(params: {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly candidateId?: string;
  readonly roadmapJobId?: string;
  readonly isRoadmapJobActive: boolean;
  readonly isCompilationInFlight: boolean;
  readonly onRoadmapJobUpdate: (job: { readonly id: string; readonly status: string }) => void;
  readonly onDetailUpdate: (detail: EpicCompilationCandidateDetailResponseDto) => void;
  readonly onSettled: () => Promise<void>;
  readonly onPollingError: (message: string) => void;
}) {
  const {
    productId,
    initiativeId,
    candidateId,
    roadmapJobId,
    isRoadmapJobActive,
    isCompilationInFlight,
    onRoadmapJobUpdate,
    onDetailUpdate,
    onSettled,
    onPollingError
  } = params;

  const compilationElapsedSeconds = useElapsedSeconds(isCompilationInFlight);
  const roadmapElapsedSeconds = useElapsedSeconds(isRoadmapJobActive);

  useNonOverlappingPolling({
    enabled: Boolean(productId && roadmapJobId && isRoadmapJobActive),
    intervalMs: 2000,
    maxConsecutiveErrors: MAX_POLL_ERRORS,
    poll: async () => {
      if (!productId || !roadmapJobId) return false;
      const res = await getProductBackgroundJob(productId, roadmapJobId);
      onRoadmapJobUpdate({ id: res.job.id, status: res.job.status });
      if (res.job.status !== 'queued' && res.job.status !== 'running') {
        await onSettled();
        return false;
      }
      return true;
    },
    onError: (err, consecutiveErrors) => {
      if (consecutiveErrors >= MAX_POLL_ERRORS) {
        onPollingError(
          err instanceof Error
            ? `Unable to check feature plan progress: ${err.message}`
            : 'Unable to check feature plan progress after multiple attempts.'
        );
      }
    }
  });

  useNonOverlappingPolling({
    enabled: Boolean(productId && initiativeId && candidateId && isCompilationInFlight),
    intervalMs: 2000,
    maxConsecutiveErrors: MAX_POLL_ERRORS,
    poll: async () => {
      if (!productId || !initiativeId || !candidateId) return false;
      const next = await getEpicCompilationCandidateDetail(productId, initiativeId, candidateId);
      onDetailUpdate(next);
      const stillRunning =
        next.candidate.lifecycleStatus === 'queued' ||
        next.candidate.lifecycleStatus === 'running' ||
        next.job.status === 'queued' ||
        next.job.status === 'running';
      if (!stillRunning) {
        await onSettled();
        return false;
      }
      return true;
    },
    onError: (err, consecutiveErrors) => {
      if (consecutiveErrors >= MAX_POLL_ERRORS) {
        onPollingError(
          err instanceof Error
            ? `Unable to check compilation progress: ${err.message}`
            : 'Unable to check compilation progress after multiple attempts.'
        );
      }
    }
  });

  return { compilationElapsedSeconds, roadmapElapsedSeconds };
}
