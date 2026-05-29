'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { ArrowLeft, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { formatCompact, formatCurrency } from '@/lib/formatters';
import type { ApiResponse, Goal, GoalProgress } from '@/types/api';

function useGoalDetail(id: string) {
  return useQuery({
    queryKey: ['goals', id],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Goal>>(`/goals/${id}`);
      return data.data!;
    },
  });
}

function useGoalProgress(id: string) {
  return useQuery({
    queryKey: ['goals', id, 'progress'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<GoalProgress>>(`/goals/${id}/progress`);
      return data.data!;
    },
  });
}

function ContributeModal({
  goalId,
  onClose,
}: {
  goalId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => api.post(`/goals/${goalId}/contribute`, { amount }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['goals', goalId] });
      void qc.invalidateQueries({ queryKey: ['goals'] });
      void qc.invalidateQueries({ queryKey: ['networth'] });
      onClose();
    },
    onError: () => setError('Failed to add contribution. Try again.'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) {
      setError('Enter a valid amount');
      return;
    }
    setError('');
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-sm">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-semibold">Add Contribution</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-slate-400 text-xs mb-1 block">Amount (₹)</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              placeholder="5000"
              autoFocus
            />
            {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
          </div>
          <Button type="submit" size="lg" loading={mutation.isPending}>
            Add Contribution
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function GoalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [showContribute, setShowContribute] = useState(false);

  const { data: goal, isLoading: goalLoading } = useGoalDetail(id);
  const { data: progress, isLoading: progressLoading } = useGoalProgress(id);

  if (!goalLoading && !goal) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6 text-center">
        <p className="text-slate-400">Goal not found.</p>
      </div>
    );
  }

  const pct = goal
    ? Math.min(100, Math.round((parseFloat(goal.current_amount) / parseFloat(goal.target_amount)) * 100))
    : 0;

  const chartData = (progress?.contribution_history ?? []).map((c) => ({
    month: c.month,
    amount: parseFloat(c.amount),
  }));

  const statusLabel = progress
    ? progress.status === 'on_track'
      ? 'On Track'
      : progress.status === 'ahead'
      ? 'Ahead'
      : 'Behind'
    : null;

  const statusColor = progress
    ? progress.status === 'on_track'
      ? 'text-emerald-400'
      : progress.status === 'ahead'
      ? 'text-blue-400'
      : 'text-red-400'
    : '';

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        {goalLoading ? (
          <Skeleton className="h-7 w-48" />
        ) : (
          <h1 className="text-xl font-bold text-white">{goal?.goal_name}</h1>
        )}
      </div>

      {/* Progress card */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
        {goalLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-4 w-full" />
          </div>
        ) : (
          <>
            <div className="flex items-end justify-between mb-4">
              <div>
                <p className="text-slate-400 text-xs mb-1">Progress</p>
                <span className="text-4xl font-bold text-white">{pct}%</span>
              </div>
              {statusLabel && (
                <span className={`text-sm font-medium ${statusColor}`}>{statusLabel}</span>
              )}
            </div>
            <div className="h-3 bg-slate-800 rounded-full mb-4">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: pct >= 100 ? '#10b981' : pct >= 30 ? '#6366f1' : '#f59e0b',
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-slate-500 text-xs">Saved</p>
                <p className="text-white font-medium">{formatCurrency(goal?.current_amount ?? '0')}</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs">Target</p>
                <p className="text-white font-medium">{formatCurrency(goal?.target_amount ?? '0')}</p>
              </div>
              <div>
                <p className="text-slate-500 text-xs">Target Date</p>
                <p className="text-white font-medium">
                  {goal?.target_date
                    ? new Date(goal.target_date).toLocaleDateString('en-IN', {
                        month: 'long',
                        year: 'numeric',
                      })
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 text-xs">Remaining</p>
                <p className="text-white font-medium">
                  {formatCurrency(goal ? (parseFloat(goal.target_amount) - parseFloat(goal.current_amount)).toString() : '0')}
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Plan card */}
      {!progressLoading && progress && (
        <div className="rounded-xl bg-indigo-900/20 border border-indigo-800/40 p-5">
          <p className="text-indigo-300 text-xs font-medium uppercase tracking-wide mb-3">
            AI Plan
          </p>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-500 text-xs">Monthly Required</p>
              <p className="text-white font-semibold text-lg">
                {progress.monthly_required ? formatCompact(progress.monthly_required) : '—'}
              </p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Months Remaining</p>
              <p className="text-white font-semibold text-lg">{progress.months_remaining}</p>
            </div>
          </div>
        </div>
      )}
      {progressLoading && <Skeleton className="h-28 rounded-xl" />}

      {/* Contribution history chart */}
      {chartData.length > 0 && (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-5">
          <h2 className="text-white font-semibold mb-4">Monthly Contributions</h2>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="contribGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="month"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: string) =>
                  new Date(v).toLocaleDateString('en-IN', { month: 'short' })
                }
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatCompact(v)}
                width={52}
              />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  border: '1px solid #1e293b',
                  borderRadius: 8,
                  color: '#f1f5f9',
                }}
                formatter={(value) => [formatCompact(Number(value)), 'Contributed']}
                labelFormatter={(label) =>
                  typeof label === 'string'
                    ? new Date(label).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
                    : String(label)
                }
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke="#6366f1"
                strokeWidth={2}
                fill="url(#contribGrad)"
                dot={false}
                activeDot={{ r: 4, fill: '#6366f1', strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <Button size="lg" onClick={() => setShowContribute(true)}>
        Add Contribution
      </Button>

      {showContribute && (
        <ContributeModal goalId={id} onClose={() => setShowContribute(false)} />
      )}
    </div>
  );
}
