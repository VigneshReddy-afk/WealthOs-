'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { StepWrapper } from '@/components/onboarding/ProgressBar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const GOALS = [
  { id: 'emergency_fund', label: 'Emergency Fund', icon: '🛡️' },
  { id: 'home_purchase', label: 'Buy a Home', icon: '🏡' },
  { id: 'education', label: "Children's Education", icon: '🎓' },
  { id: 'retirement', label: 'Retirement', icon: '🌴' },
  { id: 'travel', label: 'Travel', icon: '✈️' },
  { id: 'vehicle', label: 'Vehicle', icon: '🚗' },
  { id: 'marriage', label: 'Marriage', icon: '💍' },
  { id: 'business', label: 'Business', icon: '💼' },
  { id: 'wealth_creation', label: 'Wealth Creation', icon: '📈' },
];

const MAX_GOALS = 3;

export default function Step4Page() {
  const router = useRouter();
  const { data, setData } = useOnboardingStore();
  const [selected, setSelected] = useState<string[]>(data.selected_goals ?? []);
  const [error, setError] = useState('');

  const toggle = (id: string) => {
    setError('');
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((g) => g !== id);
      if (prev.length >= MAX_GOALS) {
        setError(`Pick up to ${MAX_GOALS} goals`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleNext = () => {
    if (selected.length === 0) {
      setError('Please select at least one goal');
      return;
    }
    setData({ selected_goals: selected });
    router.push('/onboarding/step-5');
  };

  return (
    <StepWrapper
      step={4}
      totalSteps={5}
      title="What are your goals?"
      subtitle={`Pick up to ${MAX_GOALS} financial goals`}
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map((goal) => {
            const isSelected = selected.includes(goal.id);
            return (
              <button
                key={goal.id}
                type="button"
                onClick={() => toggle(goal.id)}
                className={cn(
                  'flex flex-col items-center gap-2 p-3 rounded-xl border transition-colors',
                  isSelected
                    ? 'border-indigo-500 bg-indigo-950'
                    : 'border-slate-700 bg-slate-900 hover:border-slate-600'
                )}
              >
                <span className="text-2xl">{goal.icon}</span>
                <span
                  className={cn(
                    'text-xs font-medium text-center leading-tight',
                    isSelected ? 'text-indigo-200' : 'text-slate-300'
                  )}
                >
                  {goal.label}
                </span>
              </button>
            );
          })}
        </div>

        {error && <p className="text-sm text-red-400 text-center">{error}</p>}

        <div className="flex gap-3">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => router.push('/onboarding/step-3')}
          >
            ← Back
          </Button>
          <Button
            type="button"
            size="lg"
            className="flex-1"
            onClick={handleNext}
            disabled={selected.length === 0}
          >
            Continue →
          </Button>
        </div>
      </div>
    </StepWrapper>
  );
}
