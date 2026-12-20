import React, { Suspense } from 'react';
import { ReviewWorkspace } from '@/features/review/components/ReviewWorkspace';

interface ReviewPageProps {
  searchParams?: Promise<{
    baselineId?: string;
  }>;
}

export default async function ReviewPage({ searchParams }: ReviewPageProps) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading workspace...</div>}>
      <ReviewWorkspace baselineId={resolvedSearchParams?.baselineId} />
    </Suspense>
  );
}
