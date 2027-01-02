import React, { Suspense } from 'react';
import { GuidedWorkspaceShell } from '@/features/guided/components/GuidedWorkspaceShell';

interface GuidedPageProps {
  searchParams?: Promise<{
    productId?: string;
    initiativeId?: string;
    sessionId?: string;
    candidateId?: string;
    jobId?: string;
    baselineId?: string;
    step?: string;
  }>;
}

export default async function GuidedPage({ searchParams }: GuidedPageProps) {
  const resolved = await searchParams;
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-gray-500">Loading guided workspace...</div>}
    >
      <GuidedWorkspaceShell
        productId={resolved?.productId}
        initiativeId={resolved?.initiativeId}
        sessionId={resolved?.sessionId}
        candidateId={resolved?.candidateId}
        jobId={resolved?.jobId}
        baselineId={resolved?.baselineId}
        initialStep={resolved?.step}
      />
    </Suspense>
  );
}
