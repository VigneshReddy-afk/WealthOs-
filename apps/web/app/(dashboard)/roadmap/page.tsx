'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { RefreshCw, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { formatCompact } from '@/lib/formatters';
import type { ApiResponse, Roadmap, RoadmapPriorityAction } from '@/types/api';

function useRoadmap() {
  return useQuery({
    queryKey: ['roadmap'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Roadmap>>('/roadmap');
      return data.data ?? null;
    },
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

function HealthScoreRing({ score }: { score: number }) {
  const r = 52;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score));
  const offset = circ - (pct / 100) * circ;
  const color = pct >= 70 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#f43f5e';

  return (
    <div className="relative w-36 h-36 mx-auto">
      <svg viewBox="0 0 120 120" className="rotate-[-90deg] w-full h-full">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#1e293b" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-white">{pct}</span>
        <span className="text-slate-400 text-xs">/ 100</span>
      </div>
    </div>
  );
}

function ActionCard({ action, index }: { action: RoadmapPriorityAction; index: number }) {
  const categoryColor: Record<string, string> = {
    investment: 'text-indigo-400 bg-indigo-900/30',
    debt: 'text-red-400 bg-red-900/20',
    insurance: 'text-amber-400 bg-amber-900/20',
    tax: 'text-emerald-400 bg-emerald-900/20',
    emergency: 'text-blue-400 bg-blue-900/20',
  };
  const cls = categoryColor[action.category.toLowerCase()] ?? 'text-slate-400 bg-slate-800';

  return (
    <div className="rounded-xl bg-slate-900 border border-slate-800 p-5">
      <div className="flex items-start gap-3">
        <span className="text-slate-500 font-bold text-lg w-6 flex-shrink-0 mt-0.5">{index}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${cls}`}>
              {action.category}
            </span>
            <span className="text-slate-500 text-xs">Impact: {action.impact_score}/10</span>
            {action.timeline && (
              <span className="text-slate-500 text-xs">{action.timeline}</span>
            )}
          </div>
          <p className="text-white text-sm font-medium">{action.title}</p>
          <p className="text-slate-400 text-sm mt-1">{action.description}</p>
        </div>
      </div>
    </div>
  );
}

export default function RoadmapPage() {
  const qc = useQueryClient();
  const { data: roadmap, isLoading, error } = useRoadmap();

  const generateMutation = useMutation({
    mutationFn: () => api.post('/roadmap/generate', {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['roadmap'] }),
  });

  const rd = roadmap?.roadmap;

  const projectionData = rd
    ? [
        { scenario: 'Conservative', wealth: rd.projections.conservative.year_10 / 1_00_000 },
        { scenario: 'Base', wealth: rd.projections.base.year_10 / 1_00_000 },
        { scenario: 'Optimistic', wealth: rd.projections.optimistic.year_10 / 1_00_000 },
      ]
    : [];

  const daysOld = roadmap
    ? Math.floor((Date.now() - new Date(roadmap.generated_at).getTime()) / 86_400_000)
    : 0;

  const healthBreakdown = rd
    ? [
        { label: 'Emergency Fund', value: rd.health_breakdown.emergency_fund, max: 25 },
        { label: 'Debt Management', value: rd.health_breakdown.debt_management, max: 25 },
        { label: 'Investment Growth', value: rd.health_breakdown.investment_growth, max: 25 },
        { label: 'Goal Progress', value: rd.health_breakdown.goal_progress, max: 25 },
      ]
    : [];

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">AI Roadmap</h1>
        <button
          onClick={() => generateMutation.mutate()}
          disabled={generateMutation.isPending}
          className="flex items-center gap-1.5 text-indigo-400 text-sm hover:text-indigo-300 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${generateMutation.isPending ? 'animate-spin' : ''}`} />
          {roadmap ? 'Refresh' : 'Generate'}
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      ) : !rd ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center">
          <div className="w-16 h-16 rounded-full bg-indigo-900/30 flex items-center justify-center mx-auto mb-4">
            <ChevronRight className="w-8 h-8 text-indigo-400" />
          </div>
          <p className="text-white font-semibold mb-2">No roadmap yet</p>
          <p className="text-slate-400 text-sm mb-5">
            Generate your personalized AI financial roadmap based on your profile and goals.
          </p>
          <Button onClick={() => generateMutation.mutate()} loading={generateMutation.isPending}>
            Generate My Roadmap
          </Button>
          {generateMutation.isError && (
            <p className="text-red-400 text-sm mt-3">Generation failed. Try again later.</p>
          )}
          {error && (
            <p className="text-slate-500 text-sm mt-3">
              No roadmap found yet. Click Generate to create one.
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Health score */}
          <div className="rounded-2xl bg-gradient-to-br from-indigo-900/30 to-slate-900 border border-indigo-800/30 p-6">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <HealthScoreRing score={rd.health_score} />
              <div className="flex-1 w-full">
                <p className="text-slate-400 text-xs mb-3 text-center sm:text-left">Health Breakdown</p>
                <div className="grid grid-cols-2 gap-3">
                  {healthBreakdown.map((item) => (
                    <div key={item.label}>
                      <p className="text-slate-500 text-xs">{item.label}</p>
                      <div className="h-1.5 bg-slate-800 rounded-full mt-1">
                        <div
                          className="h-full bg-indigo-500 rounded-full"
                          style={{ width: `${(item.value / item.max) * 100}%` }}
                        />
                      </div>
                      <p className="text-slate-300 text-xs mt-0.5">{item.value}/{item.max}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-slate-500 text-xs mt-4 text-center sm:text-left">
              Last updated {daysOld === 0 ? 'today' : `${daysOld}d ago`}
            </p>
          </div>

          {/* Key metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div
              className={`rounded-xl border p-4 ${
                rd.emergency_status.is_adequate
                  ? 'bg-emerald-900/10 border-emerald-800/30'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <p className="text-slate-500 text-xs mb-1">Emergency Fund</p>
              <p className={`font-semibold text-lg ${rd.emergency_status.is_adequate ? 'text-emerald-400' : 'text-white'}`}>
                {rd.emergency_status.months_covered.toFixed(1)} mo
              </p>
              <p className="text-slate-600 text-xs">target: {rd.emergency_status.recommended_months} mo</p>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                rd.debt_strategy.dti_ratio < 40
                  ? 'bg-emerald-900/10 border-emerald-800/30'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              <p className="text-slate-500 text-xs mb-1">Debt-to-Income</p>
              <p className={`font-semibold text-lg ${rd.debt_strategy.dti_ratio < 40 ? 'text-emerald-400' : 'text-red-400'}`}>
                {rd.debt_strategy.dti_ratio.toFixed(1)}%
              </p>
              <p className="text-slate-600 text-xs">target: &lt;40%</p>
            </div>

            {rd.tax_opportunities.length > 0 && (
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
                <p className="text-slate-500 text-xs mb-1">Tax Opportunities</p>
                <p className="text-white font-semibold text-lg">{rd.tax_opportunities.length}</p>
                <p className="text-slate-600 text-xs">
                  Save up to {formatCompact(rd.tax_opportunities.reduce((a, t) => a + t.potential_saving, 0).toString())}
                </p>
              </div>
            )}
          </div>

          {/* Summary */}
          {rd.summary && (
            <div className="rounded-xl bg-indigo-900/10 border border-indigo-800/30 p-5">
              <p className="text-indigo-400 text-xs font-medium uppercase tracking-wide mb-2">AI Summary</p>
              <p className="text-slate-300 text-sm leading-relaxed">{rd.summary}</p>
            </div>
          )}

          {/* Priority actions */}
          {rd.priority_actions.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-white font-semibold">Priority Actions</h2>
              {rd.priority_actions.map((action, i) => (
                <ActionCard key={i} action={action} index={i + 1} />
              ))}
            </div>
          )}

          {/* 10-year projection */}
          {projectionData.length > 0 && (
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-5">
              <h2 className="text-white font-semibold mb-4">10-Year Projection (₹ Lakhs)</h2>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={projectionData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <XAxis
                    dataKey="scenario"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(v: number) => `₹${v.toFixed(0)}L`}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#0f172a',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      color: '#f1f5f9',
                    }}
                    formatter={(value) => [`₹${Number(value).toFixed(1)}L`, 'Wealth']}
                  />
                  <Bar dataKey="wealth" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Insurance gap */}
          {!rd.insurance_gap.has_term_insurance && rd.insurance_gap.gap > 0 && (
            <div className="rounded-xl bg-amber-900/20 border border-amber-800/40 p-5">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-400 text-xs font-medium uppercase tracking-wide mb-1">
                    Insurance Gap
                  </p>
                  <p className="text-white text-sm">
                    You may need additional cover of {formatCompact(rd.insurance_gap.gap.toString())}.
                    Recommended cover: {formatCompact(rd.insurance_gap.recommended_cover.toString())}.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Debt strategy */}
          {rd.debt_strategy.recommendation && (
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-slate-400 text-xs font-medium uppercase tracking-wide mb-1">
                    Debt Strategy
                  </p>
                  <p className="text-slate-300 text-sm">{rd.debt_strategy.recommendation}</p>
                  {rd.debt_strategy.priority_payoff && (
                    <p className="text-slate-500 text-xs mt-1">
                      Priority payoff: {rd.debt_strategy.priority_payoff}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
