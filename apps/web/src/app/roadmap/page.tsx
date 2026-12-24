import React, { Suspense } from 'react';
import { RoadmapWorkspace } from '@/features/roadmap/components/RoadmapWorkspace';

interface RoadmapPageProps {
  searchParams?: Promise<{
    productId?: string;
    initiativeId?: string;
    tab?: string;
  }>;
}

export default async function RoadmapPage({ searchParams }: RoadmapPageProps) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading roadmap...</div>}>
      <RoadmapWorkspace
        productId={resolvedSearchParams?.productId}
        initiativeId={resolvedSearchParams?.initiativeId}
        initialTab={resolvedSearchParams?.tab}
      />
    </Suspense>
  );
}
