'use client';

import React, { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth, sanitizeReturnTo } from '@/features/auth';

function LoginContent() {
  const searchParams = useSearchParams();
  const auth = useAuth();

  const returnTo = useMemo(() => sanitizeReturnTo(searchParams.get('returnTo')), [searchParams]);
  const reason = searchParams.get('reason');

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-gray-900">Sign in to Solutions Studio</h1>
          <p className="text-sm text-gray-600">
            Authenticate with your organization identity provider to continue.
          </p>
        </div>

        {reason === 'session_expired' && (
          <div
            role="status"
            className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            Your session expired or was revoked. Please sign in again to resume your work.
          </div>
        )}

        {returnTo && (
          <p className="text-xs text-gray-500">
            After signing in, you will return to{' '}
            <span className="font-mono text-gray-700">{returnTo}</span>.
          </p>
        )}

        <button
          type="button"
          onClick={() => void auth.login(returnTo ?? undefined)}
          className="w-full py-2 px-4 rounded bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
        >
          Sign In
        </button>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
          <div className="w-full max-w-md bg-white rounded-lg border border-gray-200 shadow-sm p-6 text-sm text-gray-600">
            Loading sign-in...
          </div>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
