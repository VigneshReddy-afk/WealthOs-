'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useNetWorth, useNetWorthHistory } from '@/hooks/useNetWorth';
import { NetWorthChart } from '@/components/charts/NetWorthChart';
import { PortfolioDonut } from '@/components/charts/PortfolioDonut';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { formatCompact, formatCurrency, formatPercent } from '@/lib/formatters';
import type { ApiResponse, Investment, Loan } from '@/types/api';

function useInvestments() {
  return useQuery({
    queryKey: ['investments'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Investment[]>>('/investments');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

function useLoans() {
  return useQuery({
    queryKey: ['loans'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Loan[]>>('/loans');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

const investmentSchema = z.object({
  investment_type: z.enum(['mutual_fund', 'stocks', 'fd', 'ppf', 'real_estate', 'gold', 'crypto', 'other']),
  name: z.string().min(2, 'Name required'),
  invested_amount: z.string().min(1, 'Amount required'),
  current_value: z.string().min(1, 'Current value required'),
});

type InvestmentForm = z.infer<typeof investmentSchema>;

function AddInvestmentModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<InvestmentForm>({
    resolver: zodResolver(investmentSchema),
  });

  const mutation = useMutation({
    mutationFn: (body: InvestmentForm) => api.post('/investments', body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['investments'] });
      void qc.invalidateQueries({ queryKey: ['networth'] });
      onClose();
    },
  });

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-semibold text-lg">Add Investment</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit((data) => mutation.mutate(data))}
          className="space-y-4"
        >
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
            {errors.name && (
              <p className="text-red-400 text-xs mt-1">{errors.name.message}</p>
            )}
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
            <p className="text-red-400 text-sm">Failed to add investment. Try again.</p>
          )}

          <Button type="submit" size="lg" loading={mutation.isPending}>
            Add Investment
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function NetWorthPage() {
  const [showAddInvestment, setShowAddInvestment] = useState(false);

  const { data: netWorth, isLoading: nwLoading } = useNetWorth();
  const { data: history = [] } = useNetWorthHistory();
  const { data: investments = [], isLoading: invLoading } = useInvestments();
  const { data: loans = [], isLoading: loansLoading } = useLoans();

  const activeInvestments = investments;
  const activeLoans = loans.filter((l) => l.is_active);

  const donutData = (() => {
    const COLORS = ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a78bfa'];
    const grouped: Record<string, number> = {};
    activeInvestments.forEach((inv) => {
      grouped[inv.investment_type] = (grouped[inv.investment_type] ?? 0) + parseFloat(inv.current_value);
    });
    return Object.entries(grouped).map(([name, value], i) => ({
      name: name.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value,
      color: COLORS[i % COLORS.length],
    }));
  })();

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <h1 className="text-2xl font-bold text-white">Net Worth</h1>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        {[
          {
            label: 'Net Worth',
            value: netWorth?.net_worth ?? '0',
            color: 'text-white',
          },
          {
            label: 'Assets',
            value: netWorth?.total_assets ?? '0',
            color: 'text-emerald-400',
          },
          {
            label: 'Liabilities',
            value: netWorth?.total_liabilities ?? '0',
            color: 'text-red-400',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl bg-slate-900 border border-slate-800 p-4"
          >
            <p className="text-slate-500 text-xs mb-1">{card.label}</p>
            {nwLoading ? (
              <Skeleton className="h-6 w-20" />
            ) : (
              <p className={`font-semibold text-lg ${card.color}`}>
                {formatCompact(card.value)}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
        <h2 className="text-white font-semibold mb-4">History</h2>
        <NetWorthChart snapshots={history} />
      </div>

      {/* Asset allocation donut */}
      {activeInvestments.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <h2 className="text-white font-semibold mb-4">Asset Allocation</h2>
          <PortfolioDonut data={donutData} />
        </div>
      )}

      {/* Investments */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-white font-semibold">Investments</h2>
          <button
            onClick={() => setShowAddInvestment(true)}
            className="flex items-center gap-1.5 text-indigo-400 text-sm hover:text-indigo-300 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>

        {invLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : activeInvestments.length === 0 ? (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 text-center">
            <p className="text-slate-400 text-sm">No investments recorded.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {activeInvestments.map((inv) => {
              const returns =
                inv.returns_percent !== null
                  ? parseFloat(inv.returns_percent)
                  : ((parseFloat(inv.current_value) - parseFloat(inv.invested_amount)) /
                      parseFloat(inv.invested_amount)) *
                    100;
              return (
                <div
                  key={inv.id}
                  className="rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 flex items-center justify-between"
                >
                  <div>
                    <p className="text-white text-sm font-medium">{inv.instrument_name}</p>
                    <p className="text-slate-500 text-xs mt-0.5">
                      {inv.investment_type.replace('_', ' ')} ·{' '}
                      {formatCurrency(inv.invested_amount)} invested
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-white text-sm font-semibold">
                      {formatCompact(inv.current_value)}
                    </p>
                    <p
                      className={`text-xs ${returns >= 0 ? 'text-emerald-400' : 'text-red-400'}`}
                    >
                      {formatPercent(returns)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Loans / Liabilities */}
      <div>
        <h2 className="text-white font-semibold mb-3">Liabilities</h2>

        {loansLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : activeLoans.length === 0 ? (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-5 text-center">
            <p className="text-slate-400 text-sm">No active loans.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {activeLoans.map((loan) => (
              <div
                key={loan.id}
                className="rounded-xl bg-slate-900 border border-slate-800 px-4 py-3 flex items-center justify-between"
              >
                <div>
                  <p className="text-white text-sm font-medium">{loan.lender_name}</p>
                  <p className="text-slate-500 text-xs mt-0.5">
                    {loan.loan_type.replace('_', ' ')} · {loan.interest_rate}% p.a.
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-red-400 text-sm font-semibold">
                    {formatCompact(loan.outstanding_amount ?? '0')}
                  </p>
                  <p className="text-slate-500 text-xs">
                    EMI {formatCompact(loan.emi_amount ?? '0')}/mo
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* History table */}
      {history.length > 0 && (
        <div>
          <h2 className="text-white font-semibold mb-3">Snapshots</h2>
          <div className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="text-left text-slate-500 px-4 py-3 font-medium">Date</th>
                  <th className="text-right text-slate-500 px-4 py-3 font-medium">Net Worth</th>
                  <th className="text-right text-slate-500 px-4 py-3 font-medium hidden sm:table-cell">Assets</th>
                  <th className="text-right text-slate-500 px-4 py-3 font-medium hidden sm:table-cell">Liabilities</th>
                </tr>
              </thead>
              <tbody>
                {[...history].reverse().slice(0, 12).map((snap, i) => (
                  <tr
                    key={i}
                    className="border-b border-slate-800/50 last:border-0 hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-4 py-3 text-slate-300">
                      {new Date(snap.snapshot_date).toLocaleDateString('en-IN', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-white font-medium text-right">
                      {formatCompact(snap.net_worth)}
                    </td>
                    <td className="px-4 py-3 text-emerald-400 text-right hidden sm:table-cell">
                      {formatCompact(snap.total_assets)}
                    </td>
                    <td className="px-4 py-3 text-red-400 text-right hidden sm:table-cell">
                      {formatCompact(snap.total_liabilities)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAddInvestment && (
        <AddInvestmentModal onClose={() => setShowAddInvestment(false)} />
      )}
    </div>
  );
}
