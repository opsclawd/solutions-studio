'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { InitiativeDto, ProductDto } from '@solutions-studio/contracts';
import { getProductDetail } from '../api/productsApi';

export interface ScopeHeaderBarProps {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly baselineId?: string;
  readonly currentView: 'review' | 'handoff' | 'knowledge' | 'discovery' | 'roadmap' | 'epic';
}

export function ScopeHeaderBar({
  productId,
  initiativeId,
  baselineId,
  currentView
}: ScopeHeaderBarProps) {
  const [product, setProduct] = useState<ProductDto | undefined>(undefined);
  const [initiative, setInitiative] = useState<InitiativeDto | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!productId) {
      setProduct(undefined);
      setInitiative(undefined);
      return;
    }
    getProductDetail(productId)
      .then((detail) => {
        if (!active) return;
        setProduct(detail.product);
        setInitiative(detail.initiatives.find((i) => i.id === initiativeId));
      })
      .catch(() => {
        if (!active) return;
        setProduct(undefined);
        setInitiative(undefined);
      });
    return () => {
      active = false;
    };
  }, [productId, initiativeId]);

  const scopeQuery = new URLSearchParams();
  if (productId) scopeQuery.set('productId', productId);
  if (initiativeId) scopeQuery.set('initiativeId', initiativeId);
  if (baselineId) scopeQuery.set('baselineId', baselineId);
  const qs = scopeQuery.toString();

  const isReadOnly =
    product?.lifecycleState === 'ARCHIVED' ||
    product?.isLegacy === true ||
    initiative?.lifecycleState === 'ARCHIVED' ||
    initiative?.isLegacy === true;

  return (
    <div
      data-testid="scope-header-bar"
      className="bg-slate-900 text-slate-100 px-6 py-2 text-xs flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 flex-wrap">
        <Link href="/" className="font-semibold text-indigo-300 hover:text-indigo-200 transition">
          ← Products
        </Link>
        <span className="text-slate-500">|</span>
        {productId ? (
          <>
            <span>
              <span className="text-slate-400">Product:</span>{' '}
              <strong className="text-white">{product?.name ?? productId}</strong>
            </span>
            {initiativeId && (
              <>
                <span className="text-slate-500">/</span>
                <span>
                  <span className="text-slate-400">Initiative:</span>{' '}
                  <strong className="text-white">{initiative?.name ?? initiativeId}</strong>
                </span>
              </>
            )}
            {isReadOnly ? (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30 font-semibold">
                {product?.isLegacy ? 'LEGACY READ-ONLY' : 'ARCHIVED READ-ONLY'}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-semibold">
                ACTIVE
              </span>
            )}
          </>
        ) : (
          <span className="text-amber-300">
            Legacy Read-Only Scope —{' '}
            <Link href="/" className="underline hover:text-amber-200">
              Select or create a Product Workspace
            </Link>
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Link
          href={`/knowledge${qs ? `?${qs}` : ''}`}
          className={`px-2.5 py-1 rounded transition ${
            currentView === 'knowledge'
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Knowledge
        </Link>
        <Link
          href={`/roadmap${qs ? `?${qs}` : ''}`}
          className={`px-2.5 py-1 rounded transition ${
            currentView === 'roadmap'
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Roadmap
        </Link>
        <Link
          href={`/epic${qs ? `?${qs}` : ''}`}
          className={`px-2.5 py-1 rounded transition ${
            currentView === 'epic'
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Epic
        </Link>
        <Link
          href={`/discovery${qs ? `?${qs}` : ''}`}
          className={`px-2.5 py-1 rounded transition ${
            currentView === 'discovery'
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Discovery
        </Link>
        <Link
          href={`/review${qs ? `?${qs}` : ''}`}
          className={`px-2.5 py-1 rounded transition ${
            currentView === 'review'
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Review
        </Link>
        <Link
          href={`/handoff${qs ? `?${qs}` : ''}`}
          className={`px-2.5 py-1 rounded transition ${
            currentView === 'handoff'
              ? 'bg-indigo-600 text-white font-semibold'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Handoff
        </Link>
      </div>
    </div>
  );
}
