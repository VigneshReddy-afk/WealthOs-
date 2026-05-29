'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { api, getApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import type { AuthResponse } from '@/types/api';

function CallbackHandler() {
  const router = useRouter();
  const params = useSearchParams();
  const { setTokens, setUser, setHasProfile } = useAuthStore();
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    // Strict-mode double-invoke guard
    if (ran.current) return;
    ran.current = true;

    const code = params.get('code');
    const errorParam = params.get('error');

    if (errorParam) {
      setError(errorParam === 'access_denied' ? 'Google sign-in was cancelled.' : `Google error: ${errorParam}`);
      return;
    }

    if (!code) {
      setError('No authorisation code received from Google.');
      return;
    }

    async function exchange() {
      try {
        const { data } = await api.post<{ data: AuthResponse }>('/auth/google', {
          code,
          redirect_uri: `${window.location.origin}/auth/callback`,
        });

        const auth = data.data;
        setTokens(auth.access_token, auth.refresh_token);
        setUser(auth.user);

        document.cookie = `wealthos-access-token=${auth.access_token}; path=/; max-age=900; SameSite=Lax`;

        if (auth.is_new_user) {
          document.cookie = `wealthos-has-profile=false; path=/; max-age=86400; SameSite=Lax`;
          setHasProfile(false);
          router.replace('/onboarding/step-1');
        } else {
          document.cookie = `wealthos-has-profile=true; path=/; max-age=86400; SameSite=Lax`;
          setHasProfile(true);
          router.replace('/dashboard');
        }
      } catch (err) {
        setError(getApiError(err));
      }
    }

    exchange();
  }, [params, router, setTokens, setUser, setHasProfile]);

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
          <span className="text-red-400 text-xl">✕</span>
        </div>
        <p className="text-red-400 text-sm text-center">{error}</p>
        <button
          onClick={() => router.replace('/login')}
          className="text-indigo-400 text-sm hover:underline"
        >
          Back to login
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      <p className="text-slate-400 text-sm">Signing you in with Google…</p>
    </div>
  );
}

export default function GoogleCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Loading…</p>
        </div>
      }
    >
      <CallbackHandler />
    </Suspense>
  );
}
