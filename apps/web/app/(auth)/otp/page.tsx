'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { api, getApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { maskPhone } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { AuthResponse } from '@/types/api';

const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;

function OtpForm() {
  const router = useRouter();
  const params = useSearchParams();
  const identifier = params.get('identifier') ?? '';
  const identifierType = params.get('type') ?? 'phone';

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);

  const inputRefs = useRef<Array<HTMLInputElement | null>>(Array(OTP_LENGTH).fill(null));
  const { setTokens, setUser, setHasProfile } = useAuthStore();

  // Countdown timer
  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const submitOtp = useCallback(
    async (otp: string) => {
      if (otp.length !== OTP_LENGTH) return;
      setLoading(true);
      setError('');
      try {
        const { data } = await api.post<{ data: AuthResponse }>('/auth/verify-otp', {
          identifier,
          otp,
          device_id: 'web-browser',
          device_type: 'web',
        });

        const auth = data.data;
        setTokens(auth.access_token, auth.refresh_token);
        setUser(auth.user);

        // Set cookies for middleware
        document.cookie = `wealthos-access-token=${auth.access_token}; path=/; max-age=900; SameSite=Lax`;

        if (auth.is_new_user) {
          document.cookie = `wealthos-has-profile=false; path=/; max-age=86400; SameSite=Lax`;
          setHasProfile(false);
          router.push('/onboarding/step-1');
        } else {
          // Check if profile exists
          try {
            await api.get('/users/me/financial-profile');
            document.cookie = `wealthos-has-profile=true; path=/; max-age=86400; SameSite=Lax`;
            setHasProfile(true);
            router.push('/dashboard');
          } catch {
            document.cookie = `wealthos-has-profile=false; path=/; max-age=86400; SameSite=Lax`;
            setHasProfile(false);
            router.push('/onboarding/step-1');
          }
        }
      } catch (err) {
        setError(getApiError(err));
        setDigits(Array(OTP_LENGTH).fill(''));
        inputRefs.current[0]?.focus();
      } finally {
        setLoading(false);
      }
    },
    [identifier, setTokens, setUser, setHasProfile, router]
  );

  const handleDigitChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    setError('');

    if (digit && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    const otp = next.join('');
    if (otp.length === OTP_LENGTH && !otp.includes('')) {
      submitOtp(otp);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = [...Array(OTP_LENGTH).fill('')];
    pasted.split('').forEach((d, i) => (next[i] = d));
    setDigits(next);
    if (pasted.length === OTP_LENGTH) {
      submitOtp(pasted);
    } else {
      inputRefs.current[pasted.length]?.focus();
    }
  };

  const handleResend = async () => {
    setResending(true);
    setError('');
    try {
      await api.post('/auth/send-otp', {
        identifier,
        purpose: 'login',
      });
      setCountdown(RESEND_SECONDS);
      setDigits(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setResending(false);
    }
  };

  const displayId =
    identifierType === 'phone'
      ? maskPhone(identifier)
      : identifier.replace(/(.{2})(.*)(@.*)/, '$1***$3');

  return (
    <div className="flex flex-col gap-8">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-indigo-600 mb-4">
          <span className="text-white font-bold text-xl">W</span>
        </div>
        <h1 className="text-2xl font-bold text-white">Verify your number</h1>
        <p className="mt-2 text-slate-400 text-sm">
          OTP sent to{' '}
          <span className="text-slate-200 font-medium">{displayId}</span>
        </p>
      </div>

      {/* OTP boxes */}
      <div className="flex flex-col gap-4">
        <div className="flex gap-2 justify-center" onPaste={handlePaste}>
          {Array.from({ length: OTP_LENGTH }).map((_, i) => (
            <input
              key={i}
              ref={(el) => { inputRefs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digits[i]}
              onChange={(e) => handleDigitChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              autoFocus={i === 0}
              className="w-12 h-14 text-center text-xl font-bold bg-slate-900 border border-slate-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent caret-indigo-400 transition-colors"
              aria-label={`OTP digit ${i + 1}`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-sm text-red-400">{error}</p>
        )}

        <Button
          size="lg"
          loading={loading}
          onClick={() => submitOtp(digits.join(''))}
          disabled={digits.join('').length < OTP_LENGTH || loading}
        >
          Verify OTP
        </Button>
      </div>

      {/* Resend */}
      <div className="text-center text-sm">
        {countdown > 0 ? (
          <p className="text-slate-500">
            Resend OTP in{' '}
            <span className="text-slate-300 tabular-nums">{countdown}s</span>
          </p>
        ) : (
          <button
            onClick={handleResend}
            disabled={resending}
            className="text-indigo-400 hover:text-indigo-300 disabled:opacity-50 transition-colors"
          >
            {resending ? 'Sending...' : 'Resend OTP'}
          </button>
        )}
      </div>

      <button
        onClick={() => router.push('/login')}
        className="text-center text-sm text-slate-500 hover:text-slate-300 transition-colors"
      >
        ← Change number
      </button>
    </div>
  );
}

export default function OtpPage() {
  return (
    <Suspense fallback={<div className="text-slate-400 text-center">Loading...</div>}>
      <OtpForm />
    </Suspense>
  );
}
