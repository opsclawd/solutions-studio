import React, { Suspense } from 'react';
import { ProductsWorkspace } from '@/features/products/components/ProductsWorkspace';

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading workspaces...</div>}>
      <ProductsWorkspace />
    </Suspense>
  );
}
