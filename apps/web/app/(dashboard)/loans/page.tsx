'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X, CreditCard, Home, Car, GraduationCap } from 'lucide-react';
import { api } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { formatCompact, formatCurrency } from '@/lib/formatters';
import type { ApiResponse, Loan } from '@/types/api';

function useLoanList() {
  return useQuery({
    queryKey: ['loans'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Loan[]>>('/loans');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

const LOAN_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  car: Car,
  education: GraduationCap,
  personal: CreditCard,
  credit_card: CreditCard,
};

function loanIcon(type: string) {
  return LOAN_ICONS[type] ?? CreditCard;
}

function LoanCard({ loan }: { loan: Loan }) {
  const Icon = loanIcon(loan.loan_type);
  const outstanding = parseFloat(loan.outstanding_amount ?? '0');
  const principal = parseFloat(loan.principal_amount ?? '0');
  const paidPct = principal > 0 ? Math.min(100, Math.round(((principal - outstanding) / principal) * 100)) : 0;

  return (
    <div className="rounded-xl bg-slate-900 border border-slate-800 p-5">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-red-900/30 flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-red-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-white font-medium text-sm capitalize">{loan.loan_type.replace('_', ' ')}</p>
          {loan.lender_name && (
            <p className="text-slate-500 text-xs mt-0.5">{loan.lender_name}</p>
          )}
        </div>
        {loan.is_active && (
          <span className="text-xs text-emerald-400 bg-emerald-900/20 px-2 py-0.5 rounded-full">Active</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm mb-4">
        <div>
          <p className="text-slate-500 text-xs mb-0.5">Outstanding</p>
          <p className="text-red-400 font-semibold">{formatCurrency(loan.outstanding_amount ?? '0')}</p>
        </div>
        <div>
          <p className="text-slate-500 text-xs mb-0.5">EMI / month</p>
          <p className="text-white font-semibold">{formatCompact(loan.emi_amount ?? '0')}</p>
        </div>
        <div>
          <p className="text-slate-500 text-xs mb-0.5">Interest Rate</p>
          <p className="text-slate-300">{loan.interest_rate}% p.a.</p>
        </div>
        {loan.end_date && (
          <div>
            <p className="text-slate-500 text-xs mb-0.5">End Date</p>
            <p className="text-slate-300">
              {new Date(loan.end_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
            </p>
          </div>
        )}
      </div>

      {principal > 0 && (
        <div>
          <div className="flex justify-between text-xs text-slate-500 mb-1">
            <span>Paid: {paidPct}%</span>
            <span>of {formatCompact(loan.principal_amount ?? '0')}</span>
          </div>
          <div className="h-1.5 bg-slate-800 rounded-full">
            <div
              className="h-full bg-indigo-500 rounded-full"
              style={{ width: `${paidPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function AddLoanDrawer({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    loan_type: 'personal',
    lender_name: '',
    outstanding_amount: '',
    emi_amount: '',
    interest_rate: '',
    end_date: '',
  });
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/loans', {
        loan_type: form.loan_type,
        lender_name: form.lender_name || undefined,
        outstanding_amount: form.outstanding_amount,
        emi_amount: form.emi_amount,
        interest_rate: form.interest_rate,
        end_date: form.end_date || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['loans'] });
      void qc.invalidateQueries({ queryKey: ['networth'] });
      onClose();
    },
    onError: () => setError('Failed to add loan. Check all fields and try again.'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.outstanding_amount || !form.emi_amount || !form.interest_rate) {
      setError('Outstanding amount, EMI, and interest rate are required.');
      return;
    }
    setError('');
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-white font-semibold text-lg">Add Loan</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-slate-400 text-xs mb-1 block">Loan Type</label>
            <select
              value={form.loan_type}
              onChange={(e) => setForm({ ...form, loan_type: e.target.value })}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
            >
              <option value="home">Home Loan</option>
              <option value="car">Car Loan</option>
              <option value="education">Education Loan</option>
              <option value="personal">Personal Loan</option>
              <option value="credit_card">Credit Card</option>
            </select>
          </div>

          <div>
            <label className="text-slate-400 text-xs mb-1 block">Lender Name (optional)</label>
            <input
              type="text"
              value={form.lender_name}
              onChange={(e) => setForm({ ...form, lender_name: e.target.value })}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              placeholder="HDFC Bank"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Outstanding (₹)</label>
              <input
                type="number"
                value={form.outstanding_amount}
                onChange={(e) => setForm({ ...form, outstanding_amount: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                placeholder="500000"
              />
            </div>
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Monthly EMI (₹)</label>
              <input
                type="number"
                value={form.emi_amount}
                onChange={(e) => setForm({ ...form, emi_amount: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                placeholder="15000"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 text-xs mb-1 block">Interest Rate (%)</label>
              <input
                type="number"
                step="0.01"
                value={form.interest_rate}
                onChange={(e) => setForm({ ...form, interest_rate: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
                placeholder="8.5"
              />
            </div>
            <div>
              <label className="text-slate-400 text-xs mb-1 block">End Date (optional)</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <Button type="submit" size="lg" loading={mutation.isPending}>
            Add Loan
          </Button>
        </form>
      </div>
    </div>
  );
}

export default function LoansPage() {
  const [showAdd, setShowAdd] = useState(false);
  const { data: loans = [], isLoading } = useLoanList();

  const active = loans.filter((l) => l.is_active);
  const totalOutstanding = active.reduce((sum, l) => sum + parseFloat(l.outstanding_amount ?? '0'), 0);
  const totalEmi = active.reduce((sum, l) => sum + parseFloat(l.emi_amount ?? '0'), 0);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Loans</h1>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 text-indigo-400 text-sm hover:text-indigo-300 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Loan
        </button>
      </div>

      {/* Summary */}
      {!isLoading && active.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-red-900/10 border border-red-900/30 p-4">
            <p className="text-slate-500 text-xs mb-1">Total Outstanding</p>
            <p className="text-red-400 font-bold text-xl">{formatCurrency(totalOutstanding.toString())}</p>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <p className="text-slate-500 text-xs mb-1">Total Monthly EMI</p>
            <p className="text-white font-bold text-xl">{formatCompact(totalEmi.toString())}</p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
        </div>
      ) : active.length === 0 ? (
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-10 text-center">
          <CreditCard className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-300 font-medium mb-1">No loans added</p>
          <p className="text-slate-500 text-sm mb-4">
            Add your loans to track outstanding amounts and EMIs in one place.
          </p>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            Add your first loan
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {active.map((loan) => (
            <LoanCard key={loan.id} loan={loan} />
          ))}
        </div>
      )}

      {showAdd && <AddLoanDrawer onClose={() => setShowAdd(false)} />}
    </div>
  );
}
