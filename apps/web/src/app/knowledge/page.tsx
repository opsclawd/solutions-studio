import React, { Suspense } from 'react';
import { KnowledgeWorkspace } from '@/features/knowledge/components/KnowledgeWorkspace';

interface KnowledgePageProps {
  searchParams?: Promise<{
    productId?: string;
    initiativeId?: string;
    candidateId?: string;
    section?: string;
  }>;
}

export default async function KnowledgePage({ searchParams }: KnowledgePageProps) {
  const resolvedSearchParams = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading knowledge...</div>}>
      <KnowledgeWorkspace
        productId={resolvedSearchParams?.productId}
        initiativeId={resolvedSearchParams?.initiativeId}
        candidateId={resolvedSearchParams?.candidateId}
        initialSection={resolvedSearchParams?.section}
      />
    </Suspense>
  );
}
