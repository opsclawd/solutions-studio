import React, { Suspense } from 'react';
import { ReviewWorkspace } from '@/features/review/components/ReviewWorkspace';

interface ReviewPageProps {
  searchParams?: Promise<{
    baselineId?: string;
    productId?: string;
    initiativeId?: string;
    sessionId?: string;
    tab?: string;
  }>;
}

export default async function ReviewPage({ searchParams }: ReviewPageProps) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading workspace...</div>}>
      <ReviewWorkspace
        baselineId={resolvedSearchParams?.baselineId}
        productId={resolvedSearchParams?.productId}
        initiativeId={resolvedSearchParams?.initiativeId}
        sessionId={resolvedSearchParams?.sessionId}
        initialTab={resolvedSearchParams?.tab}
      />
    </Suspense>
  );
}
