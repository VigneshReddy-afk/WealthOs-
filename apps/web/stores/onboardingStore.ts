'use client';

import { create } from 'zustand';

export interface OnboardingData {
  // Step 1 — financial basics
  monthly_income: string;
  income_type: string;
  employer_name: string;
  job_title: string;
  industry: string;
  years_of_experience: string;
  // Step 2 — expenses
  monthly_expenses: string;
  monthly_emi: string;
  dependents: string;
  // Step 3 — current assets (informational, not persisted separately)
  has_investments: boolean;
  has_property: boolean;
  has_loans: boolean;
  approx_savings: string;
  approx_investments: string;
  // Step 4 — goals
  selected_goals: string[];
  // Step 5 — risk profile
  risk_appetite: 'conservative' | 'moderate' | 'aggressive' | '';
  // Step 1b — personal info (if new user)
  full_name: string;
  date_of_birth: string;
  city: string;
}

interface OnboardingState {
  data: Partial<OnboardingData>;
  setData: (partial: Partial<OnboardingData>) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingState>()((set) => ({
  data: {},
  setData: (partial) =>
    set((state) => ({ data: { ...state.data, ...partial } })),
  reset: () => set({ data: {} }),
}));
