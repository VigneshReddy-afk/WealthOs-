'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { StepWrapper, OptionCard } from '@/components/onboarding/ProgressBar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const INCOME_TYPES = [
  { value: 'salaried', label: 'Salaried' },
  { value: 'self_employed', label: 'Self-Employed' },
  { value: 'business', label: 'Business Owner' },
  { value: 'freelance', label: 'Freelancer' },
];

const INDUSTRIES = [
  'Technology', 'Finance & Banking', 'Healthcare', 'Education',
  'Manufacturing', 'Retail', 'Consulting', 'Government', 'Other',
];

const schema = z.object({
  monthly_income: z
    .string()
    .min(1, 'Enter your monthly income')
    .refine((v) => parseFloat(v) > 0, 'Income must be greater than 0'),
  income_type: z.string().min(1, 'Select income type'),
  job_title: z.string().optional(),
  industry: z.string().optional(),
  years_of_experience: z.string().optional(),
});

export default function Step2Page() {
  const router = useRouter();
  const { data, setData } = useOnboardingStore();

  const [income, setIncome] = useState(data.monthly_income ?? '');
  const [incomeType, setIncomeType] = useState(data.income_type ?? '');
  const [jobTitle, setJobTitle] = useState(data.job_title ?? '');
  const [industry, setIndustry] = useState(data.industry ?? '');
  const [experience, setExperience] = useState(data.years_of_experience ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    const result = schema.safeParse({ monthly_income: income, income_type: incomeType });

    if (!result.success) {
      const errs: Record<string, string> = {};
      result.error.errors.forEach((e) => {
        errs[e.path[0] as string] = e.message;
      });
      setErrors(errs);
      return;
    }

    setData({
      monthly_income: income,
      income_type: incomeType,
      job_title: jobTitle,
      industry,
      years_of_experience: experience,
    });
    router.push('/onboarding/step-3');
  };

  return (
    <StepWrapper
      step={2}
      totalSteps={5}
      title="Financial Basics"
      subtitle="This helps us personalise your wealth plan"
    >
      <form onSubmit={handleNext} className="flex flex-col gap-5">
        <Input
          label="Monthly Income (₹)"
          type="number"
          inputMode="numeric"
          placeholder="50000"
          prefix="₹"
          value={income}
          onChange={(e) => { setIncome(e.target.value); setErrors({}); }}
          error={errors.monthly_income}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-300">Income Type</label>
          <div className="grid grid-cols-2 gap-2">
            {INCOME_TYPES.map((t) => (
              <OptionCard
                key={t.value}
                label={t.label}
                value={t.value}
                selected={incomeType === t.value}
                onClick={() => { setIncomeType(t.value); setErrors({}); }}
              />
            ))}
          </div>
          {errors.income_type && (
            <p className="text-xs text-red-400">{errors.income_type}</p>
          )}
        </div>

        <Input
          label="Job Title (optional)"
          placeholder="Software Engineer"
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-slate-300">Industry (optional)</label>
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 text-slate-100 rounded-xl py-3 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Select industry</option>
            {INDUSTRIES.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
        </div>

        <Input
          label="Years of Experience (optional)"
          type="number"
          inputMode="numeric"
          placeholder="5"
          value={experience}
          onChange={(e) => setExperience(e.target.value)}
        />

        <div className="flex gap-3 mt-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => router.push('/onboarding/step-1')}
          >
            ← Back
          </Button>
          <Button type="submit" size="lg" className="flex-1">
            Continue →
          </Button>
        </div>
      </form>
    </StepWrapper>
  );
}
