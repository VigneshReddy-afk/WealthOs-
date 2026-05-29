'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, X, Target, Home, Car, GraduationCap, Umbrella, Plane, Landmark } from 'lucide-react';
import { api } from '@/lib/api';
import { useGoals } from '@/hooks/useGoals';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { formatCompact, formatCurrency } from '@/lib/formatters';
import type { Goal } from '@/types/api';

const GOAL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  vehicle: Car,
  car: Car,
  education: GraduationCap,
  emergency_fund: Umbrella,
  emergency: Umbrella,
  travel: Plane,
  retirement: Landmark,
  other: Target,
};

function goalIcon(type: string): React.ComponentType<{ className?: string }> {
  return GOAL_ICONS[type.toLowerCase()] ?? Target;
}

function statusColor(pct: number, monthlyRequired: string | null): string {
  if (pct >= 100) return 'text-emerald-400';
  if (monthlyRequired === null) return 'text-slate-400';
  return pct < 30 ? 'text-red-400' : 'text-amber-400';
}

function statusLabel(pct: number): string {
  if (pct >= 100) return 'Complete';
  if (pct >= 70) return 'On track';
  if (pct >= 30) return 'In progress';
  return 'Behind';
}

function GoalCard({ goal }: { goal: Goal }) {
  const pct = Math.min(100, Math.round(parseFloat(goal.progress_percent)));
  const Icon = goalIcon(goal.goal_type ?? 'other');
  const color = statusColor(pct, goal.monthly_required);

  return (
    <Link
      href={`/goals/${goal.id}`}
      className="rounded-xl bg-slate-900 border border-slate-800 p-5 hover:border-indigo-700 transition-colors block"
    >
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-900/40 flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-indigo-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-white font-medium text-sm truncate">{goal.goal_name}</p>
          <p className="text-slate-500 text-xs capitalize mt-0.5">{goal.goal_type ?? 'other'}</p>
        </div>
        <span className={`text-xs font-medium ${color}`}>{statusLabel(pct)}</span>
      </div>

      <div className="mb-2">
        <div className="flex justify-between text-xs text-slate-400 mb-1.5">
          <span>{formatCompact(goal.current_amount)}</span>
          <span>{pct}% of {formatCurrency(goal.target_amount)}</span>
        </div>
        <div className="h-2 bg-slate-800 rounded-full">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${pct}%`,
              background: pct >= 100 ? '#10b981' : pct >= 30 ? '#6366f1' : '#f59e0b',
            }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs mt-3">
        {goal.target_date ? (
          <span className="text-slate-500">
            Target: {new Date(goal.target_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
          </span>
        ) : (
          <span className="text-slate-600">No target date</span>
        )}
        {goal.monthly_required && (
          <span className="text-indigo-400">
            Save {formatCompact(goal.monthly_required)}/mo
          </span>
        )}
      </div>
    </Link>
  );
}

const GOAL_TYPES = [
  { value: 'home', label: 'Home', icon: Home },
  { value: 'vehicle', label: 'Vehicle', icon: Car },
  { value: 'education', label: 'Education', icon: GraduationCap },
  { value: 'emergency_fund', label: 'Emergency', icon: Umbrella },
  { value: 'travel', label: 'Travel', icon: Plane },
  { value: 'retirement', label: 'Retirement', icon: Landmark },
  { value: 'other', label: 'Other', icon: Target },
];

const createSchema = z.object({
  goal_type: z.string().min(1),
  goal_name: z.string().min(2, 'Name required'),
  target_amount: z.string().min(1, 'Target amount required'),
  target_date: z.string().optional(),
});

type CreateForm = z.infer<typeof createSchema>;

function CreateGoalDrawer({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [selectedType, setSelectedType] = useState('');
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
  });

  const mutation = useMutation({
    mutationFn: (body: CreateForm) =>
      api.post('/goals', {
        ...body,
        target_date: body.target_date || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['goals'] });
      onClose();
    },
  });

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-semibold text-lg">Create Goal</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-5">
          <div>
            <label className="text-slate-400 text-xs mb-2 block">Goal Type</label>
            <div className="grid grid-cols-4 gap-2">
              {GOAL_TYPES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setSelectedType(value);
                    setValue('goal_type', value);
                  }}
                  className={`flex flex-col items-center gap-1 py-3 rounded-xl border transition-colors text-xs ${
                    selectedType === value
                      ? 'border-indigo-500 bg-indigo-900/30 text-indigo-300'
                      : 'border-slate-700 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {label}
                </button>
              ))}
            </div>
            {errors.goal_type && (
              <p className="text-red-400 text-xs mt-1">Select a goal type</p>
            )}
          </div>

          <div>
            <label className="text-slate-400 text-xs mb-1 block">Goal Name</label>
            <input
              {...register('goal_name')}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              placeholder="e.g. Buy a house in Bengaluru"
            />
            {errors.goal_name && <p className="text-red-400 text-xs mt-1">{errors.goal_name.message}</p>}
          </div>

          <div>
            <label className="text-slate-400 text-xs mb-1 block">Target Amount (₹)</label>
            <input
              {...register('target_amount')}
              type="number"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              placeholder="5000000"
            />
            {errors.target_amount && (
              <p className="text-red-400 text-xs mt-1">{errors.target_amount.message}</p>
            )}
          </div>

          <div>
            <label className="text-slate-400 text-xs mb-1 block">Target Date (optional)</label>
            <input
              {...register('target_date')}
              type="date"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

          {mutation.isError && (
            <p className="text-red-400 text-sm">Failed to create goal. Try again.</p>
          )}

          <Button type="submit" size="lg" loading={mutation.isPending}>
            Create Goal
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function GoalsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const { data: goals = [], isLoading } = useGoals();
  const active = goals.filter((g) => g.status === 'active');

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Goals</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 text-indigo-400 text-sm hover:text-indigo-300 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Goal
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}
        </div>
      ) : active.length === 0 ? (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-10 text-center">
          <Target className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-300 font-medium mb-1">No goals yet</p>
          <p className="text-slate-500 text-sm mb-4">
            Set your first financial goal and let AI calculate the path to reach it.
          </p>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            Create your first goal
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {active.map((goal) => (
            <GoalCard key={goal.id} goal={goal} />
          ))}
        </div>
      )}

      {showCreate && <CreateGoalDrawer onClose={() => setShowCreate(false)} />}
    </div>
  );
}
