import { useEffect, useState } from 'react';
import type { DesignPackageAssetEntryDto } from '@solutions-studio/contracts';
import { fetchDesignAssetPreviewBlob } from '../../knowledge/api/designArtifactsApi';

export interface DesignAssetThumbnailEntry {
  readonly status: 'loading' | 'loaded' | 'error';
  readonly url?: string;
}

export type DesignAssetThumbnailMap = Readonly<Record<string, DesignAssetThumbnailEntry>>;

export function useDesignAssetThumbnails(params: {
  readonly productId: string;
  readonly initiativeId: string;
  readonly artifactId?: string;
  readonly revisionId?: string;
  readonly assets: readonly DesignPackageAssetEntryDto[];
}): DesignAssetThumbnailMap {
  const { productId, initiativeId, artifactId, revisionId, assets } = params;
  const [thumbnails, setThumbnails] = useState<Record<string, DesignAssetThumbnailEntry>>({});

  const assetKey = assets.map((a) => `${a.assetId}:${a.contentHash}`).join('|');

  useEffect(() => {
    if (!artifactId || !revisionId || assets.length === 0) {
      setThumbnails({});
      return;
    }

    let cancelled = false;
    const allocatedUrls: string[] = [];

    const initial: Record<string, DesignAssetThumbnailEntry> = {};
    for (const asset of assets) {
      initial[asset.assetId] = { status: 'loading' };
    }
    setThumbnails(initial);

    Promise.allSettled(
      assets.map(async (asset) => {
        const blob = await fetchDesignAssetPreviewBlob(
          productId,
          artifactId,
          revisionId,
          asset.assetId,
          'inline',
          initiativeId
        );
        const url = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return { assetId: asset.assetId, status: 'cancelled' as const };
        }
        allocatedUrls.push(url);
        return { assetId: asset.assetId, status: 'loaded' as const, url };
      })
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, DesignAssetThumbnailEntry> = {};
      results.forEach((result, index) => {
        const asset = assets[index];
        if (!asset) return;
        if (result.status === 'fulfilled' && result.value.status === 'loaded') {
          next[asset.assetId] = { status: 'loaded', url: result.value.url };
        } else {
          next[asset.assetId] = { status: 'error' };
        }
      });
      setThumbnails(next);
    });

    return () => {
      cancelled = true;
      for (const url of allocatedUrls) {
        URL.revokeObjectURL(url);
      }
    };
  }, [productId, initiativeId, artifactId, revisionId, assetKey]);

  return thumbnails;
}
