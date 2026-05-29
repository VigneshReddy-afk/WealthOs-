'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { useAuthStore } from '@/stores/authStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { api, getApiError } from '@/lib/api';
import { StepWrapper, OptionCard } from '@/components/onboarding/ProgressBar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const schema = z.object({
  full_name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  date_of_birth: z.string().refine((d) => {
    const age = (Date.now() - new Date(d).getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    return age >= 18;
  }, 'You must be at least 18 years old'),
  city: z.string().min(2, 'Enter your city'),
});

const CITIES = [
  'Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai',
  'Kolkata', 'Pune', 'Ahmedabad', 'Jaipur', 'Surat',
];

export default function Step1Page() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { data, setData } = useOnboardingStore();

  const [fullName, setFullName] = useState(data.full_name ?? user?.full_name ?? '');
  const [dob, setDob] = useState(data.date_of_birth ?? '');
  const [city, setCity] = useState(data.city ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = schema.safeParse({ full_name: fullName, date_of_birth: dob, city });

    if (!result.success) {
      const errs: Record<string, string> = {};
      result.error.errors.forEach((e) => {
        errs[e.path[0] as string] = e.message;
      });
      setErrors(errs);
      return;
    }

    setLoading(true);
    try {
      // Update user name
      await api.patch('/users/me', { full_name: fullName });
      setData({ full_name: fullName, date_of_birth: dob, city });
      router.push('/onboarding/step-2');
    } catch (err) {
      setErrors({ full_name: getApiError(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepWrapper step={1} totalSteps={5} title="Tell us about yourself">
      <form onSubmit={handleNext} className="flex flex-col gap-5">
        <Input
          label="Full Name"
          placeholder="Vignesh Reddy"
          value={fullName}
          onChange={(e) => { setFullName(e.target.value); setErrors({}); }}
          error={errors.full_name}
          autoFocus
        />

        <Input
          label="Date of Birth"
          type="date"
          value={dob}
          onChange={(e) => { setDob(e.target.value); setErrors({}); }}
          error={errors.date_of_birth}
          max={new Date(Date.now() - 18 * 365.25 * 864e5).toISOString().split('T')[0]}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-300">City</label>
          <select
            value={city}
            onChange={(e) => { setCity(e.target.value); setErrors({}); }}
            className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-xl py-3 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Select your city</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
            <option value="Other">Other</option>
          </select>
          {errors.city && <p className="text-xs text-red-400">{errors.city}</p>}
        </div>

        <Button type="submit" size="lg" loading={loading} className="mt-2">
          Continue →
        </Button>
      </form>
    </StepWrapper>
  );
}
