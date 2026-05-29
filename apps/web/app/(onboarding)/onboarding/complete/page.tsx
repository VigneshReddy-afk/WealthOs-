'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/stores/onboardingStore';

const MESSAGES = [
  'Analysing your financial profile…',
  'Calculating your net worth potential…',
  'Building your personalised roadmap…',
  'Almost ready…',
];

export default function OnboardingCompletePage() {
  const router = useRouter();
  const reset = useOnboardingStore((s) => s.reset);
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const intervals: ReturnType<typeof setInterval>[] = [];

    MESSAGES.forEach((_, i) => {
      if (i === 0) return;
      const t = setTimeout(() => setMsgIndex(i), i * 1000);
      intervals.push(t as unknown as ReturnType<typeof setInterval>);
    });

    const redirect = setTimeout(() => {
      reset();
      router.push('/dashboard');
    }, MESSAGES.length * 1000 + 500);

    intervals.push(redirect as unknown as ReturnType<typeof setInterval>);
    return () => intervals.forEach(clearTimeout as unknown as (id: ReturnType<typeof setInterval>) => void);
  }, [router, reset]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-8 px-4">
      <div className="relative w-20 h-20">
        <div className="absolute inset-0 rounded-full border-4 border-indigo-900" />
        <div className="absolute inset-0 rounded-full border-4 border-t-indigo-500 animate-spin" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-2xl">W</span>
        </div>
      </div>

      <div className="text-center">
        <h2 className="text-xl font-bold text-white mb-2">
          Building your roadmap
        </h2>
        <p className="text-slate-400 text-sm min-h-[20px] transition-all">
          {MESSAGES[msgIndex]}
        </p>
      </div>

      <div className="flex gap-1.5">
        {MESSAGES.map((_, i) => (
          <div
            key={i}
            className={`h-1 rounded-full transition-all duration-500 ${
              i <= msgIndex ? 'w-8 bg-indigo-500' : 'w-3 bg-slate-700'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
