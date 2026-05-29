'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { StepWrapper } from '@/components/onboarding/ProgressBar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const schema = z.object({
  monthly_expenses: z
    .string()
    .min(1, 'Enter monthly expenses')
    .refine((v) => parseFloat(v) >= 0, 'Cannot be negative'),
  dependents: z.string().refine((v) => parseInt(v) >= 0, 'Cannot be negative'),
});

function ToggleCard({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex items-center justify-between w-full p-4 rounded-xl border transition-colors text-sm font-medium',
        checked
          ? 'border-indigo-500 bg-indigo-950 text-indigo-200'
          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
      )}
    >
      <span>{label}</span>
      <div
        className={cn(
          'w-10 h-6 rounded-full transition-colors relative',
          checked ? 'bg-indigo-500' : 'bg-slate-700'
        )}
      >
        <div
          className={cn(
            'absolute top-1 w-4 h-4 rounded-full bg-white transition-transform',
            checked ? 'translate-x-5' : 'translate-x-1'
          )}
        />
      </div>
    </button>
  );
}

export default function Step3Page() {
  const router = useRouter();
  const { data, setData } = useOnboardingStore();

  const [expenses, setExpenses] = useState(data.monthly_expenses ?? '');
  const [emi, setEmi] = useState(data.monthly_emi ?? '');
  const [dependents, setDependents] = useState(data.dependents ?? '0');
  const [hasInvestments, setHasInvestments] = useState(data.has_investments ?? false);
  const [hasProperty, setHasProperty] = useState(data.has_property ?? false);
  const [hasLoans, setHasLoans] = useState(data.has_loans ?? false);
  const [approxSavings, setApproxSavings] = useState(data.approx_savings ?? '');
  const [approxInvestments, setApproxInvestments] = useState(data.approx_investments ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    const result = schema.safeParse({ monthly_expenses: expenses, dependents });

    if (!result.success) {
      const errs: Record<string, string> = {};
      result.error.errors.forEach((e) => {
        errs[e.path[0] as string] = e.message;
      });
      setErrors(errs);
      return;
    }

    setData({
      monthly_expenses: expenses,
      monthly_emi: emi,
      dependents,
      has_investments: hasInvestments,
      has_property: hasProperty,
      has_loans: hasLoans,
      approx_savings: approxSavings,
      approx_investments: approxInvestments,
    });
    router.push('/onboarding/step-4');
  };

  return (
    <StepWrapper
      step={3}
      totalSteps={5}
      title="Expenses & Assets"
      subtitle="Approximate values are fine — you can update later"
    >
      <form onSubmit={handleNext} className="flex flex-col gap-5">
        <Input
          label="Monthly Expenses (₹)"
          type="number"
          inputMode="numeric"
          placeholder="25000"
          prefix="₹"
          value={expenses}
          onChange={(e) => { setExpenses(e.target.value); setErrors({}); }}
          error={errors.monthly_expenses}
        />

        <Input
          label="Existing EMIs per month (₹)"
          type="number"
          inputMode="numeric"
          placeholder="0"
          prefix="₹"
          value={emi}
          onChange={(e) => setEmi(e.target.value)}
        />

        <Input
          label="Number of Dependents"
          type="number"
          inputMode="numeric"
          placeholder="0"
          value={dependents}
          onChange={(e) => { setDependents(e.target.value); setErrors({}); }}
          error={errors.dependents}
        />

        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-slate-300">Current Assets</label>
          <ToggleCard
            label="I have investments (MFs, stocks, etc.)"
            checked={hasInvestments}
            onToggle={() => setHasInvestments((v) => !v)}
          />
          {hasInvestments && (
            <Input
              placeholder="Approximate total value (₹)"
              type="number"
              inputMode="numeric"
              prefix="₹"
              value={approxInvestments}
              onChange={(e) => setApproxInvestments(e.target.value)}
            />
          )}
          <ToggleCard
            label="I own property"
            checked={hasProperty}
            onToggle={() => setHasProperty((v) => !v)}
          />
          <ToggleCard
            label="I have active loans"
            checked={hasLoans}
            onToggle={() => setHasLoans((v) => !v)}
          />
        </div>

        <Input
          label="Approximate savings in bank (₹)"
          type="number"
          inputMode="numeric"
          placeholder="100000"
          prefix="₹"
          value={approxSavings}
          onChange={(e) => setApproxSavings(e.target.value)}
        />

        <div className="flex gap-3 mt-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => router.push('/onboarding/step-2')}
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
