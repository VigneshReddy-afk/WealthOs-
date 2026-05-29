'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ApiResponse, Investment } from '@/types/api';

export interface InvestmentSummary {
  total_invested: string;
  current_value: string;
  total_returns: string;
  returns_percent: number;
}

export function useInvestments() {
  return useQuery({
    queryKey: ['investments'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Investment[]>>('/investments');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useInvestmentSummary() {
  return useQuery({
    queryKey: ['investments', 'summary'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<InvestmentSummary>>('/investments/summary');
      return data.data!;
    },
    staleTime: 5 * 60 * 1000,
  });
}
