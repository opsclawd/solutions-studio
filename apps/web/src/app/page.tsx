import React, { Suspense } from 'react';
import { ProductsWorkspace } from '@/features/products/components/ProductsWorkspace';

interface HomePageProps {
  searchParams?: Promise<{
    productId?: string;
    initiativeId?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolved = await searchParams;
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading workspaces...</div>}>
      <ProductsWorkspace
        initialProductId={resolved?.productId}
        initialInitiativeId={resolved?.initiativeId}
      />
    </Suspense>
  );
}
