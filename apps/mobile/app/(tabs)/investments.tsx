import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { C } from '@/constants/colors';
import { formatCompact, formatPercent } from '@/lib/formatters';
import type { ApiResponse, Investment } from '@/types/api';

type Tab = 'all' | 'mutual_fund' | 'stocks' | 'fd' | 'other';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'mutual_fund', label: 'Mutual Funds' },
  { value: 'stocks', label: 'Stocks' },
  { value: 'fd', label: 'Fixed Income' },
  { value: 'other', label: 'Other' },
];

const FIXED = new Set(['fd', 'ppf', 'bonds', 'nps']);

function tabMatch(inv: Investment, tab: Tab): boolean {
  if (tab === 'all') return true;
  if (tab === 'fd') return FIXED.has(inv.investment_type);
  if (tab === 'other') return !['mutual_fund', 'stocks'].includes(inv.investment_type) && !FIXED.has(inv.investment_type);
  return inv.investment_type === tab;
}

function returns(inv: Investment): number {
  if (inv.returns_percent !== null) return parseFloat(inv.returns_percent);
  const invested = parseFloat(inv.invested_amount);
  if (invested === 0) return 0;
  return ((parseFloat(inv.current_value) - invested) / invested) * 100;
}

export default function InvestmentsScreen() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');
  const [refreshing, setRefreshing] = useState(false);

  const { data: investments = [], isLoading, refetch } = useQuery({
    queryKey: ['investments'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Investment[]>>('/investments');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const active = investments.filter((i) => i.is_active);
  const filtered = active.filter((i) => tabMatch(i, tab));

  const totalInvested = active.reduce((s, i) => s + parseFloat(i.invested_amount), 0);
  const totalCurrent = active.reduce((s, i) => s + parseFloat(i.current_value), 0);
  const totalReturns = totalCurrent - totalInvested;
  const returnsPct = totalInvested > 0 ? (totalReturns / totalInvested) * 100 : 0;

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={C.indigo} />
        }
      >
        <Text style={styles.pageTitle}>Investments</Text>

        {/* Summary */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            {[
              { label: 'Invested', value: formatCompact(totalInvested) },
              { label: 'Current', value: formatCompact(totalCurrent) },
              { label: 'Returns', value: formatPercent(returnsPct), highlight: returnsPct >= 0 },
            ].map((s) => (
              <View key={s.label} style={styles.summaryStat}>
                <Text style={styles.summaryLabel}>{s.label}</Text>
                <Text style={[styles.summaryValue, s.highlight === false && styles.redText]}>
                  {s.value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll}>
          <View style={styles.tabs}>
            {TABS.map((t) => (
              <TouchableOpacity
                key={t.value}
                onPress={() => setTab(t.value)}
                style={[styles.tab, tab === t.value && styles.tabActive]}
              >
                <Text style={[styles.tabText, tab === t.value && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        {/* List */}
        {isLoading ? (
          <View style={styles.listGap}>
            {[1, 2, 3].map((i) => <Skeleton key={i} height={72} borderRadius={14} style={styles.listItem} />)}
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No investments in this category.</Text>
          </View>
        ) : (
          <View style={styles.listGap}>
            {filtered.map((inv) => {
              const ret = returns(inv);
              const abs = parseFloat(inv.current_value) - parseFloat(inv.invested_amount);
              const positive = ret >= 0;
              return (
                <View key={inv.id} style={styles.invCard}>
                  <View style={styles.invLeft}>
                    <Text style={styles.invName} numberOfLines={1}>{inv.name}</Text>
                    <Text style={styles.invType}>{inv.investment_type.replace('_', ' ')}</Text>
                  </View>
                  <View style={styles.invRight}>
                    <Text style={styles.invValue}>{formatCompact(inv.current_value)}</Text>
                    <View style={styles.invReturnRow}>
                      <Ionicons
                        name={positive ? 'trending-up' : 'trending-down'}
                        size={12}
                        color={positive ? C.emerald : C.red}
                      />
                      <Text style={[styles.invReturn, { color: positive ? C.emerald : C.red }]}>
                        {formatPercent(ret)}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  container: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 32 },
  pageTitle: { color: C.white, fontSize: 26, fontWeight: '700', marginBottom: 20 },
  summaryCard: {
    backgroundColor: C.card,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 20,
  },
  summaryRow: { flexDirection: 'row' },
  summaryStat: { flex: 1, alignItems: 'center' },
  summaryLabel: { color: C.slate500, fontSize: 11, marginBottom: 4 },
  summaryValue: { color: C.white, fontSize: 16, fontWeight: '700' },
  redText: { color: C.red },
  tabsScroll: { marginBottom: 16 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  tabActive: { backgroundColor: C.indigo, borderColor: C.indigo },
  tabText: { color: C.slate400, fontSize: 12, fontWeight: '500' },
  tabTextActive: { color: C.white },
  listGap: { gap: 8 },
  listItem: { marginBottom: 8 },
  empty: { paddingVertical: 40, alignItems: 'center' },
  emptyText: { color: C.slate500, fontSize: 14 },
  invCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
  },
  invLeft: { flex: 1, marginRight: 12 },
  invName: { color: C.white, fontSize: 14, fontWeight: '500' },
  invType: { color: C.slate500, fontSize: 11, marginTop: 2, textTransform: 'capitalize' },
  invRight: { alignItems: 'flex-end' },
  invValue: { color: C.white, fontSize: 14, fontWeight: '600' },
  invReturnRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  invReturn: { fontSize: 12 },
});
