'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, TrendingUp, TrendingDown, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useInvestments, useInvestmentSummary } from '@/hooks/useInvestments';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { formatCompact, formatCurrency, formatPercent } from '@/lib/formatters';
import type { Investment } from '@/types/api';

type Tab = 'all' | 'mutual_fund' | 'stock' | 'fd' | 'other';

const TAB_LABELS: Record<Tab, string> = {
  all: 'All',
  mutual_fund: 'Mutual Funds',
  stock: 'Stocks',
  fd: 'Fixed Income',
  other: 'Other',
};

const FIXED_INCOME_TYPES = new Set(['fd', 'ppf', 'bonds', 'nps', 'epf']);

function tabMatches(inv: Investment, tab: Tab): boolean {
  if (tab === 'all') return true;
  if (tab === 'fd') return FIXED_INCOME_TYPES.has(inv.investment_type);
  if (tab === 'other')
    return (
      !['mutual_fund', 'stock'].includes(inv.investment_type) &&
      !FIXED_INCOME_TYPES.has(inv.investment_type)
    );
  return inv.investment_type === tab;
}

function getReturns(inv: Investment): number {
  if (inv.returns_percent !== null) return parseFloat(inv.returns_percent);
  const invested = parseFloat(inv.invested_amount);
  if (invested === 0) return 0;
  return ((parseFloat(inv.current_value) - invested) / invested) * 100;
}

const addSchema = z.object({
  investment_type: z.enum([
    'mutual_fund',
    'stocks',
    'fd',
    'ppf',
    'real_estate',
    'gold',
    'crypto',
    'other',
  ]),
  name: z.string().min(2, 'Name required'),
  invested_amount: z.string().min(1, 'Required'),
  current_value: z.string().min(1, 'Required'),
});

type AddForm = z.infer<typeof addSchema>;

function AddModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<AddForm>({
    resolver: zodResolver(addSchema),
  });
  const mutation = useMutation({
    mutationFn: (body: AddForm) => api.post('/investments', body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void qc.invalidateQueries({ queryKey: ['networth'] });
      onClose();
    },
  });

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-semibold text-lg">Add Investment</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit((d) => mutation.mutate(d))} className="space-y-4">
          <div>
            <label className="text-slate-400 text-xs mb-1 block">Type</label>
            <select
              {...register('investment_type')}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
            >
              <option value="mutual_fund">Mutual Fund</option>
              <option value="stocks">Stocks</option>
              <option value="fd">Fixed Deposit</option>
              <option value="ppf">PPF</option>
              <option value="real_estate">Real Estate</option>
              <option value="gold">Gold</option>
              <option value="crypto">Crypto</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="text-slate-400 text-xs mb-1 block">Name</label>
            <input
              {...register('name')}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              placeholder="e.g. HDFC Flexicap Fund"
            />
            {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Invested (₹)</label>
              <input
                {...register('invested_amount')}
                type="number"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                placeholder="50000"
              />
              {errors.invested_amount && (
                <p className="text-red-400 text-xs mt-1">{errors.invested_amount.message}</p>
              )}
            </div>
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Current (₹)</label>
              <input
                {...register('current_value')}
                type="number"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                placeholder="55000"
              />
              {errors.current_value && (
                <p className="text-red-400 text-xs mt-1">{errors.current_value.message}</p>
              )}
            </div>
          </div>
          {mutation.isError && (
            <p className="text-red-400 text-sm">Failed to add. Try again.</p>
          )}
          <Button type="submit" size="lg" loading={mutation.isPending}>
            Add Investment
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function InvestmentsPage() {
  const [tab, setTab] = useState<Tab>('all');
  const [showAdd, setShowAdd] = useState(false);

  const { data: investments = [], isLoading } = useInvestments();
  const { data: summary } = useInvestmentSummary();

  const active = investments;
  const filtered = active.filter((i) => tabMatches(i, tab));

  const totalInvested = active.reduce((s, i) => s + parseFloat(i.invested_amount), 0);
  const totalCurrent = active.reduce((s, i) => s + parseFloat(i.current_value), 0);
  const totalReturns = totalCurrent - totalInvested;
  const returnsPercent = totalInvested > 0 ? (totalReturns / totalInvested) * 100 : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Investments</h1>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 text-indigo-400 text-sm hover:text-indigo-300 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {/* Summary card */}
      <div className="rounded-2xl bg-gradient-to-br from-indigo-900/30 to-slate-900 border border-indigo-800/30 p-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Invested', value: formatCompact(summary?.total_invested ?? totalInvested), color: 'text-white' },
            { label: 'Current', value: formatCompact(summary?.current_value ?? totalCurrent), color: 'text-white' },
            {
              label: 'Returns',
              value: formatCompact(summary?.total_returns ?? totalReturns),
              color: totalReturns >= 0 ? 'text-emerald-400' : 'text-red-400',
            },
            {
              label: 'Return %',
              value: formatPercent(summary?.returns_percent ?? returnsPercent),
              color: returnsPercent >= 0 ? 'text-emerald-400' : 'text-red-400',
            },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="text-slate-500 text-xs mb-1">{stat.label}</p>
              <p className={`font-semibold text-lg ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto pb-1">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              tab === t
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-8 text-center">
          <p className="text-slate-400 text-sm">No investments in this category.</p>
          <button
            onClick={() => setShowAdd(true)}
            className="text-indigo-400 text-sm mt-2 inline-block hover:text-indigo-300"
          >
            Add one →
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((inv) => {
            const returns = getReturns(inv);
            const absoluteReturn = parseFloat(inv.current_value) - parseFloat(inv.invested_amount);
            const positive = returns >= 0;
            return (
              <div
                key={inv.id}
                className="rounded-xl bg-slate-900 border border-slate-800 px-4 py-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-white text-sm font-medium truncate">{inv.instrument_name}</p>
                      <span className="text-xs text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded capitalize flex-shrink-0">
                        {inv.investment_type.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-slate-500 text-xs mt-0.5">
                      Invested: {formatCurrency(inv.invested_amount)}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-white text-sm font-semibold">
                      {formatCompact(inv.current_value)}
                    </p>
                    <p className={`text-xs flex items-center justify-end gap-0.5 ${positive ? 'text-emerald-400' : 'text-red-400'}`}>
                      {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {formatPercent(returns)} ({formatCompact(Math.abs(absoluteReturn))})
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && <AddModal onClose={() => setShowAdd(false)} />}
    </div>
  );
}
