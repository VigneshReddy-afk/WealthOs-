'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useAuthStore } from '@/stores/authStore';
import { api, getApiError } from '@/lib/api';
import { StepWrapper } from '@/components/onboarding/ProgressBar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Question {
  id: string;
  question: string;
  options: { label: string; score: number }[];
}

const QUESTIONS: Question[] = [
  {
    id: 'q1',
    question: 'If your investment drops 20%, you would…',
    options: [
      { label: 'Sell everything immediately', score: 1 },
      { label: 'Wait and watch nervously', score: 2 },
      { label: 'Hold and wait for recovery', score: 3 },
      { label: 'Buy more at lower prices', score: 4 },
    ],
  },
  {
    id: 'q2',
    question: 'When do you need this money?',
    options: [
      { label: 'Within 1 year', score: 1 },
      { label: '1–3 years', score: 2 },
      { label: '3–7 years', score: 3 },
      { label: 'More than 7 years', score: 4 },
    ],
  },
  {
    id: 'q3',
    question: 'Your investment knowledge is…',
    options: [
      { label: 'Beginner — I know very little', score: 1 },
      { label: 'Basic — I know FDs and savings', score: 2 },
      { label: 'Intermediate — I know mutual funds', score: 3 },
      { label: 'Advanced — I invest actively', score: 4 },
    ],
  },
  {
    id: 'q4',
    question: 'Your primary financial goal is…',
    options: [
      { label: 'Capital preservation', score: 1 },
      { label: 'Regular income', score: 2 },
      { label: 'Balanced growth', score: 3 },
      { label: 'Maximum growth', score: 4 },
    ],
  },
  {
    id: 'q5',
    question: 'Your job / income security is…',
    options: [
      { label: 'Very uncertain', score: 1 },
      { label: 'Somewhat stable', score: 2 },
      { label: 'Stable', score: 3 },
      { label: 'Very stable / multiple income sources', score: 4 },
    ],
  },
];

function scoreToRisk(score: number): 'conservative' | 'moderate' | 'aggressive' {
  if (score <= 10) return 'conservative';
  if (score <= 16) return 'moderate';
  return 'aggressive';
}

type Answers = Record<string, number>;

export default function Step5Page() {
  const router = useRouter();
  const { data } = useOnboardingStore();
  const { setHasProfile } = useAuthStore();

  const [answers, setAnswers] = useState<Answers>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const totalScore = Object.values(answers).reduce((a, b) => a + b, 0);
  const allAnswered = Object.keys(answers).length === QUESTIONS.length;
  const risk = allAnswered ? scoreToRisk(totalScore) : null;

  const handleComplete = async () => {
    if (!allAnswered) {
      setError('Please answer all questions');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const profilePayload = {
        monthly_income: parseFloat(data.monthly_income ?? '0'),
        income_type: data.income_type ?? 'salaried',
        employer_name: data.employer_name ?? null,
        job_title: data.job_title ?? null,
        industry: data.industry ?? null,
        years_of_experience: data.years_of_experience
          ? parseInt(data.years_of_experience)
          : null,
        monthly_expenses: data.monthly_expenses
          ? parseFloat(data.monthly_expenses)
          : null,
        monthly_emi: data.monthly_emi ? parseFloat(data.monthly_emi) : null,
        dependents: data.dependents ? parseInt(data.dependents) : 0,
        city: data.city ?? null,
        risk_appetite: risk,
      };

      await api.post('/users/me/financial-profile', profilePayload);

      document.cookie = `wealthos-has-profile=true; path=/; max-age=86400; SameSite=Lax`;
      setHasProfile(true);

      router.push('/onboarding/complete');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepWrapper
      step={5}
      totalSteps={5}
      title="Risk Profile"
      subtitle="Answer honestly — there's no right or wrong"
    >
      <div className="flex flex-col gap-6">
        {QUESTIONS.map((q, qi) => (
          <div key={q.id} className="flex flex-col gap-2.5">
            <p className="text-sm font-medium text-slate-200">
              {qi + 1}. {q.question}
            </p>
            <div className="flex flex-col gap-1.5">
              {q.options.map((opt) => (
                <button
                  key={opt.score}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, [q.id]: opt.score }))
                  }
                  className={cn(
                    'text-left text-sm px-4 py-3 rounded-xl border transition-colors',
                    answers[q.id] === opt.score
                      ? 'border-indigo-500 bg-indigo-950 text-indigo-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ))}

        {risk && (
          <div className="p-4 rounded-xl bg-slate-900 border border-slate-700 text-center">
            <p className="text-xs text-slate-400 mb-1">Your risk profile</p>
            <p
              className={cn('text-lg font-bold capitalize', {
                'text-blue-400': risk === 'conservative',
                'text-yellow-400': risk === 'moderate',
                'text-green-400': risk === 'aggressive',
              })}
            >
              {risk}
            </p>
          </div>
        )}

        {error && <p className="text-sm text-red-400 text-center">{error}</p>}

        <div className="flex gap-3">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => router.push('/onboarding/step-4')}
          >
            ← Back
          </Button>
          <Button
            type="button"
            size="lg"
            className="flex-1"
            loading={loading}
            disabled={!allAnswered}
            onClick={handleComplete}
          >
            Complete →
          </Button>
        </div>
      </div>
    </StepWrapper>
  );
}
