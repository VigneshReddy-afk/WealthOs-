import { create } from 'zustand';

interface OnboardingData {
  full_name: string;
  city: string;
  income_type: 'salaried' | 'self_employed' | 'business' | 'freelance';
  monthly_income: string;
  employer_name: string;
  job_title: string;
  industry: string;
  monthly_expenses: string;
  monthly_emi: string;
  dependents: number;
  goal_types: string[];
  risk_appetite: 'conservative' | 'moderate' | 'aggressive';
}

interface OnboardingStore {
  data: Partial<OnboardingData>;
  merge: (partial: Partial<OnboardingData>) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingStore>()((set) => ({
  data: {},
  merge: (partial) => set((s) => ({ data: { ...s.data, ...partial } })),
  reset: () => set({ data: {} }),
}));
