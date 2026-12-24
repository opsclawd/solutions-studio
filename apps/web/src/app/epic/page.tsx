import React, { Suspense } from 'react';
import { EpicCompilationWorkspace } from '@/features/epic/components/EpicCompilationWorkspace';

interface EpicPageProps {
  searchParams?: Promise<{
    productId?: string;
    initiativeId?: string;
    candidateId?: string;
    jobId?: string;
    stage?: string;
    mode?: string;
  }>;
}

export default async function EpicPage({ searchParams }: EpicPageProps) {
  const resolved = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading epic...</div>}>
      <EpicCompilationWorkspace
        productId={resolved?.productId}
        initiativeId={resolved?.initiativeId}
        initialCandidateId={resolved?.candidateId}
        initialJobId={resolved?.jobId}
        initialStage={resolved?.stage}
        initialMode={resolved?.mode}
      />
    </Suspense>
  );
}
