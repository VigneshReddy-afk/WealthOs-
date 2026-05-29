'use client';

import Link from 'next/link';
import {
  ArrowRight,
  TrendingUp,
  TrendingDown,
  LogOut,
  Sparkles,
  Target,
  Zap,
  Shield,
  PiggyBank,
  ArrowUpRight,
  BarChart2,
  Map,
  Bot,
  ChevronRight,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useNetWorth, useNetWorthHistory } from '@/hooks/useNetWorth';
import { useGoals } from '@/hooks/useGoals';
import { useRecommendations } from '@/hooks/useRecommendations';
import { NetWorthChart } from '@/components/charts/NetWorthChart';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCompact, formatCurrency, formatPercent } from '@/lib/formatters';
import { cn } from '@/lib/utils';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function RingProgress({ pct, size = 52 }: { pct: number; size?: number }) {
  const stroke = 4;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(pct, 100) / 100) * circ;

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke}
      />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke="#F59E0B" strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 0.6s ease' }}
      />
    </svg>
  );
}

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  investment: Zap,
  insurance: Shield,
  tax: PiggyBank,
  debt: TrendingDown,
  emergency: Target,
};

const QUICK_LINKS = [
  {
    href: '/investments',
    label: 'Investments',
    icon: BarChart2,
    color: 'text-emerald-400',
    bg: 'rgba(16,185,129,0.08)',
    border: 'rgba(16,185,129,0.18)',
  },
  {
    href: '/loans',
    label: 'Loans',
    icon: Shield,
    color: 'text-rose-400',
    bg: 'rgba(244,63,94,0.08)',
    border: 'rgba(244,63,94,0.18)',
  },
  {
    href: '/roadmap',
    label: 'Roadmap',
    icon: Map,
    color: 'text-indigo-400',
    bg: 'rgba(99,102,241,0.08)',
    border: 'rgba(99,102,241,0.18)',
  },
  {
    href: '/ai-advisor',
    label: 'AI Advisor',
    icon: Bot,
    color: 'text-violet-400',
    bg: 'rgba(139,92,246,0.08)',
    border: 'rgba(139,92,246,0.18)',
  },
];

export default function DashboardPage() {
  const { user, logout } = useAuthStore();
  const { data: netWorth, isLoading: nwLoading } = useNetWorth();
  const { data: history = [] } = useNetWorthHistory();
  const { data: goals = [], isLoading: goalsLoading } = useGoals();
  const { data: recs = [], isLoading: recsLoading } = useRecommendations();

  const handleLogout = () => {
    logout();
    document.cookie = 'wealthos-access-token=; path=/; max-age=0';
    document.cookie = 'wealthos-has-profile=; path=/; max-age=0';
    window.location.href = '/login';
  };

  const topRec = recs.find((r) => !r.is_dismissed && !r.is_completed);
  const activeGoals = goals.filter((g) => g.status === 'active').slice(0, 4);

  const nwChange = (() => {
    if (history.length < 2) return null;
    const latest = parseFloat(history[history.length - 1].net_worth);
    const prev = parseFloat(history[history.length - 2].net_worth);
    if (prev === 0) return null;
    return ((latest - prev) / prev) * 100;
  })();

  const firstName = user?.full_name?.split(' ')[0] ?? 'Welcome';
  const RecIcon = topRec ? (CATEGORY_ICONS[topRec.category] ?? Zap) : Zap;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6 animate-fade-in">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div className="animate-slide-up">
          <p className="text-slate-500 text-sm">{greeting()}</p>
          <h1 className="text-2xl font-bold text-white mt-0.5 font-display">
            {firstName} 👋
          </h1>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-slate-500 hover:text-slate-300 text-sm transition-colors px-3 py-2 rounded-xl hover:bg-white/[0.05]"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>

      {/* ── Net Worth Hero ── */}
      <div
        className="relative overflow-hidden rounded-2xl p-6 animate-slide-up animation-delay-100"
        style={{
          background: 'linear-gradient(135deg, #0D1A2D 0%, #0A1220 50%, #050B14 100%)',
          border: '1px solid rgba(255,255,255,0.07)',
          boxShadow: '0 4px 40px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05)',
        }}
      >
        {/* Background orbs */}
        <div
          className="absolute -top-12 -right-12 w-48 h-48 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.07) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-8 -left-8 w-36 h-36 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.06) 0%, transparent 70%)' }}
        />

        <div className="relative z-10">
          <p className="text-slate-400 text-sm font-medium mb-2">Total Net Worth</p>

          {nwLoading ? (
            <div className="shimmer h-12 w-52 rounded-lg mb-4" />
          ) : (
            <div className="flex items-end gap-3 mb-5">
              <span className="num-display text-5xl font-bold text-gradient-white">
                {formatCompact(netWorth?.net_worth ?? '0')}
              </span>
              {nwChange !== null && (
                <span
                  className={cn(
                    'flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg mb-1.5',
                    nwChange >= 0
                      ? 'text-emerald-400 bg-emerald-400/10 border border-emerald-400/20'
                      : 'text-rose-400 bg-rose-400/10 border border-rose-400/20'
                  )}
                >
                  {nwChange >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {formatPercent(Math.abs(nwChange))} this month
                </span>
              )}
            </div>
          )}

          {/* Stat pills */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            {[
              {
                label: 'Total Assets',
                value: formatCompact(netWorth?.total_assets ?? '0'),
                color: 'text-emerald-400',
                loading: nwLoading,
              },
              {
                label: 'Liabilities',
                value: formatCompact(netWorth?.total_liabilities ?? '0'),
                color: 'text-rose-400',
                loading: nwLoading,
              },
              {
                label: 'Health Score',
                value: '72 / 100',
                color: 'text-amber-400',
                loading: false,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl px-3 py-2.5"
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.05)',
                }}
              >
                <p className="text-slate-500 text-xs mb-1">{stat.label}</p>
                {stat.loading ? (
                  <div className="shimmer h-4 w-16 rounded" />
                ) : (
                  <p className={cn('num-display font-semibold text-sm', stat.color)}>
                    {stat.value}
                  </p>
                )}
              </div>
            ))}
          </div>

          <NetWorthChart snapshots={history} />
        </div>
      </div>

      {/* ── AI Recommendation ── */}
      {recsLoading ? (
        <div className="shimmer h-24 w-full rounded-2xl" />
      ) : topRec ? (
        <div
          className="relative overflow-hidden rounded-2xl p-5 animate-slide-up animation-delay-200"
          style={{
            background: 'linear-gradient(135deg, rgba(245,158,11,0.06) 0%, rgba(245,158,11,0.02) 60%, transparent 100%)',
            border: '1px solid rgba(245,158,11,0.2)',
          }}
        >
          <div
            className="absolute -top-10 -right-10 w-32 h-32 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 70%)' }}
          />
          <div className="relative z-10 flex items-start gap-4">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)' }}
            >
              <RecIcon className="w-5 h-5 text-amber-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                <span className="text-amber-400 text-xs font-semibold uppercase tracking-wider">
                  AI Recommendation
                </span>
                <span
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full capitalize ml-auto"
                  style={{ background: 'rgba(255,255,255,0.06)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.08)' }}
                >
                  {topRec.category}
                </span>
              </div>
              <p className="text-white font-semibold text-sm">{topRec.title}</p>
              <p className="text-slate-400 text-sm mt-0.5 line-clamp-1">{topRec.description}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-600 flex-shrink-0 mt-1" />
          </div>
        </div>
      ) : null}

      {/* ── Goals ── */}
      <div className="animate-slide-up animation-delay-300">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-white font-semibold font-display">Financial Goals</h2>
          <Link
            href="/goals"
            className="flex items-center gap-1 text-amber-500 hover:text-amber-400 text-sm transition-colors"
          >
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {goalsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[1, 2].map((i) => (
              <div key={i} className="shimmer h-24 rounded-2xl" />
            ))}
          </div>
        ) : activeGoals.length === 0 ? (
          <div className="glass p-6 text-center">
            <p className="text-slate-500 text-sm">No active goals yet.</p>
            <Link
              href="/goals"
              className="text-amber-400 text-sm mt-1.5 inline-block hover:text-amber-300 transition-colors"
            >
              Add your first goal →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeGoals.map((goal) => {
              const pct = Math.min(
                100,
                Math.round(
                  (parseFloat(goal.current_amount) / parseFloat(goal.target_amount)) * 100
                )
              );
              return (
                <Link
                  key={goal.id}
                  href={`/goals/${goal.id}`}
                  className="group glass-hover p-4 flex items-center gap-4"
                >
                  {/* Ring */}
                  <div className="relative flex-shrink-0">
                    <RingProgress pct={pct} />
                    <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white num-display">
                      {pct}%
                    </span>
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] text-slate-600 uppercase tracking-wider mb-0.5">
                      {goal.goal_type?.replace(/_/g, ' ')}
                    </p>
                    <p className="text-white font-medium text-sm truncate">{goal.goal_name}</p>
                    <p className="text-slate-500 text-xs mt-0.5">
                      {formatCompact(goal.current_amount)} of{' '}
                      {formatCompact(goal.target_amount)}
                    </p>
                    {goal.monthly_required && (
                      <p className="text-amber-400 text-xs mt-1 font-medium">
                        {formatCompact(goal.monthly_required)}/mo required
                      </p>
                    )}
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-700 group-hover:text-slate-400 flex-shrink-0 transition-colors" />
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Quick Access ── */}
      <div className="animate-slide-up animation-delay-500">
        <h2 className="text-white font-semibold font-display mb-4">Quick Access</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {QUICK_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col items-center gap-3 px-4 py-5 rounded-2xl text-center transition-all duration-250"
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.07)',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.background = item.bg;
                (e.currentTarget as HTMLElement).style.borderColor = item.border;
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.07)';
              }}
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-110"
                style={{ background: item.bg, border: `1px solid ${item.border}` }}
              >
                <item.icon className={cn('w-5 h-5', item.color)} />
              </div>
              <span className="text-slate-400 text-sm font-medium group-hover:text-white transition-colors">
                {item.label}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
