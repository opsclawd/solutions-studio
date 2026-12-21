import React, { Suspense } from 'react';
import { DiscoveryWorkspace } from '@/features/discovery/components/DiscoveryWorkspace';

interface DiscoveryPageProps {
  searchParams?: Promise<{
    productId?: string;
    initiativeId?: string;
    sessionId?: string;
  }>;
}

export default async function DiscoveryPage({ searchParams }: DiscoveryPageProps) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading discovery...</div>}>
      <DiscoveryWorkspace
        productId={resolvedSearchParams?.productId}
        initiativeId={resolvedSearchParams?.initiativeId}
        initialSessionId={resolvedSearchParams?.sessionId}
      />
    </Suspense>
  );
}
