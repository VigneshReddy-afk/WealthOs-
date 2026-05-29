import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { NetWorthChart } from '@/components/charts/NetWorthChart';
import { Skeleton } from '@/components/ui/Skeleton';
import { C } from '@/constants/colors';
import { formatCompact } from '@/lib/formatters';
import type { ApiResponse, NetWorth, NetWorthSnapshot, Loan } from '@/types/api';

function useNetWorth() {
  return useQuery({
    queryKey: ['networth'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<NetWorth>>('/networth');
      return data.data!;
    },
    staleTime: 5 * 60 * 1000,
  });
}

function useHistory() {
  return useQuery({
    queryKey: ['networth', 'history'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<NetWorthSnapshot[]>>('/networth/history');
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

export default function NetWorthScreen() {
  const { data: nw, isLoading: nwLoading, refetch: refetchNw } = useNetWorth();
  const { data: history = [], refetch: refetchHistory } = useHistory();
  const { data: loans = [] } = useLoans();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchNw(), refetchHistory()]);
    setRefreshing(false);
  };

  const activeLoans = loans.filter((l) => l.is_active);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={C.indigo}
        />
      }
    >
      <Text style={styles.pageTitle}>Net Worth</Text>

      {/* Summary cards */}
      <View style={styles.cardRow}>
        {[
          { label: 'Net Worth', value: nw?.net_worth ?? '0', color: C.white },
          { label: 'Assets', value: nw?.total_assets ?? '0', color: C.emerald },
          { label: 'Liabilities', value: nw?.total_liabilities ?? '0', color: C.red },
        ].map((c) => (
          <View key={c.label} style={styles.statCard}>
            <Text style={styles.statLabel}>{c.label}</Text>
            {nwLoading ? (
              <Skeleton height={20} width={64} borderRadius={4} />
            ) : (
              <Text style={[styles.statValue, { color: c.color }]}>{formatCompact(c.value)}</Text>
            )}
          </View>
        ))}
      </View>

      {/* Chart */}
      <View style={styles.chartCard}>
        <Text style={styles.cardTitle}>History</Text>
        <NetWorthChart snapshots={history} />
      </View>

      {/* Liabilities */}
      {activeLoans.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Liabilities</Text>
          {activeLoans.map((loan) => (
            <View key={loan.id} style={styles.loanRow}>
              <View>
                <Text style={styles.loanName}>{loan.lender_name}</Text>
                <Text style={styles.loanType}>{loan.loan_type.replace('_', ' ')} · {loan.interest_rate}%</Text>
              </View>
              <View style={styles.loanRight}>
                <Text style={styles.loanOutstanding}>{formatCompact(loan.outstanding_amount)}</Text>
                <Text style={styles.loanEmi}>EMI {formatCompact(loan.emi_amount)}/mo</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* History table */}
      {history.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Snapshots</Text>
          <View style={styles.table}>
            {[...history].reverse().slice(0, 8).map((snap, i) => (
              <View key={i} style={[styles.tableRow, i === 0 && styles.tableRowFirst]}>
                <Text style={styles.tableDate}>
                  {new Date(snap.snapshot_date).toLocaleDateString('en-IN', {
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
                <Text style={styles.tableNW}>{formatCompact(snap.net_worth)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  container: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 32 },
  pageTitle: { color: C.white, fontSize: 26, fontWeight: '700', marginBottom: 20 },
  cardRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statCard: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    gap: 6,
  },
  statLabel: { color: C.slate500, fontSize: 11 },
  statValue: { fontSize: 15, fontWeight: '700' },
  chartCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 20,
  },
  cardTitle: { color: C.white, fontSize: 16, fontWeight: '600', marginBottom: 12 },
  section: { marginBottom: 20 },
  sectionTitle: { color: C.white, fontSize: 17, fontWeight: '700', marginBottom: 12 },
  loanRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 8,
  },
  loanName: { color: C.white, fontSize: 14, fontWeight: '500' },
  loanType: { color: C.slate500, fontSize: 12, marginTop: 2 },
  loanRight: { alignItems: 'flex-end' },
  loanOutstanding: { color: C.red, fontSize: 14, fontWeight: '600' },
  loanEmi: { color: C.slate500, fontSize: 11, marginTop: 2 },
  table: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  tableRowFirst: { borderTopWidth: 0 },
  tableDate: { color: C.slate400, fontSize: 13 },
  tableNW: { color: C.white, fontSize: 13, fontWeight: '600' },
});
