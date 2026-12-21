import React, { Suspense } from 'react';
import { EngineeringHandoffWorkspace } from '@/features/handoff/components/EngineeringHandoffWorkspace';

interface HandoffPageProps {
  searchParams?: Promise<{
    baselineId?: string;
    candidateSha?: string;
    productId?: string;
    initiativeId?: string;
  }>;
}

export default async function HandoffPage({ searchParams }: HandoffPageProps) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-gray-500">Loading handoff workspace...</div>}
    >
      <EngineeringHandoffWorkspace
        baselineId={resolvedSearchParams?.baselineId}
        candidateSha={resolvedSearchParams?.candidateSha}
        productId={resolvedSearchParams?.productId}
        initiativeId={resolvedSearchParams?.initiativeId}
      />
    </Suspense>
  );
}
