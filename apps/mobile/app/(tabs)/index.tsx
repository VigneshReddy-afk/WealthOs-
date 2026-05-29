import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Skeleton } from '@/components/ui/Skeleton';
import { C } from '@/constants/colors';
import { formatCompact, formatPercent } from '@/lib/formatters';
import type { ApiResponse, NetWorth, Goal, Recommendation } from '@/types/api';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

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

function useGoals() {
  return useQuery({
    queryKey: ['goals'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Goal[]>>('/goals');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

function useRecommendations() {
  return useQuery({
    queryKey: ['recommendations'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Recommendation[]>>('/recommendations');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

function GoalCard({ goal }: { goal: Goal }) {
  const current = parseFloat(goal.current_amount);
  const target = parseFloat(goal.target_amount);
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;

  return (
    <View style={styles.goalCard}>
      <Text style={styles.goalName} numberOfLines={1}>{goal.name}</Text>
      <View style={styles.goalBar}>
        <View style={[styles.goalFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.goalPct}>{pct}%</Text>
    </View>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { data: nw, isLoading: nwLoading, refetch: refetchNw } = useNetWorth();
  const { data: goals = [], isLoading: goalsLoading, refetch: refetchGoals } = useGoals();
  const { data: recs = [], isLoading: recsLoading } = useRecommendations();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchNw(), refetchGoals()]);
    setRefreshing(false);
  };

  const activeGoals = goals.filter((g) => g.is_active).slice(0, 5);
  const topRec = recs.find((r) => !r.is_dismissed && !r.is_completed);

  const handleLogout = () => {
    logout();
    router.replace('/(auth)/login');
  };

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
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{greeting()},</Text>
          <Text style={styles.name}>{user?.full_name?.split(' ')[0] ?? 'Welcome'}</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.iconBtn}>
          <Ionicons name="log-out-outline" size={22} color={C.slate400} />
        </TouchableOpacity>
      </View>

      {/* Net Worth Hero */}
      <TouchableOpacity
        style={styles.heroCard}
        onPress={() => router.push('/(tabs)/networth')}
        activeOpacity={0.9}
      >
        <Text style={styles.heroLabel}>Total Net Worth</Text>
        {nwLoading ? (
          <Skeleton height={44} width="60%" borderRadius={8} style={styles.skeleton} />
        ) : (
          <Text style={styles.heroAmount}>{formatCompact(nw?.net_worth ?? '0')}</Text>
        )}
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Assets</Text>
            {nwLoading ? (
              <Skeleton height={18} width={60} borderRadius={4} />
            ) : (
              <Text style={styles.heroStatValue}>{formatCompact(nw?.total_assets ?? '0')}</Text>
            )}
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Liabilities</Text>
            {nwLoading ? (
              <Skeleton height={18} width={60} borderRadius={4} />
            ) : (
              <Text style={[styles.heroStatValue, styles.redText]}>
                {formatCompact(nw?.total_liabilities ?? '0')}
              </Text>
            )}
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStat}>
            <Text style={styles.heroStatLabel}>Savings Rate</Text>
            {nwLoading ? (
              <Skeleton height={18} width={40} borderRadius={4} />
            ) : (
              <Text style={styles.heroStatValue}>
                {nw?.savings_rate !== null ? formatPercent(nw?.savings_rate ?? null) : '—'}
              </Text>
            )}
          </View>
        </View>
      </TouchableOpacity>

      {/* Top recommendation */}
      {!recsLoading && topRec && (
        <View style={styles.recCard}>
          <View style={styles.recHeader}>
            <Text style={styles.recCategory}>{topRec.category.toUpperCase()}</Text>
            <Text style={styles.recScore}>{topRec.impact_score}/10</Text>
          </View>
          <Text style={styles.recTitle}>{topRec.title}</Text>
          <Text style={styles.recDesc} numberOfLines={2}>{topRec.description}</Text>
        </View>
      )}

      {/* Goals */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Goals</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/goals')}>
            <Text style={styles.sectionLink}>See all</Text>
          </TouchableOpacity>
        </View>
        {goalsLoading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} width={130} height={88} borderRadius={12} style={styles.goalSkeleton} />
            ))}
          </ScrollView>
        ) : activeGoals.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyGoals}
            onPress={() => router.push('/(tabs)/goals')}
          >
            <Text style={styles.emptyGoalsText}>+ Add your first goal</Text>
          </TouchableOpacity>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.goalsScroll}>
            {activeGoals.map((g) => (
              <GoalCard key={g.id} goal={g} />
            ))}
          </ScrollView>
        )}
      </View>

      {/* Quick links */}
      <View style={styles.quickGrid}>
        {[
          { label: 'Investments', icon: 'bar-chart' as const, route: '/(tabs)/investments' },
          { label: 'AI Advisor', icon: 'chatbubble-ellipses' as const, route: '/(tabs)/advisor' },
        ].map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.quickCard}
            onPress={() => router.push(item.route)}
            activeOpacity={0.8}
          >
            <Ionicons name={item.icon} size={24} color={C.indigo} />
            <Text style={styles.quickLabel}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: C.bg },
  container: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  greeting: { color: C.slate400, fontSize: 14 },
  name: { color: C.white, fontSize: 26, fontWeight: '700', marginTop: 2 },
  iconBtn: { padding: 4 },
  heroCard: {
    backgroundColor: '#0d1733',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1a2a5e',
    marginBottom: 16,
  },
  heroLabel: { color: C.slate400, fontSize: 13, marginBottom: 8 },
  heroAmount: { color: C.white, fontSize: 40, fontWeight: '800', marginBottom: 16 },
  skeleton: { marginBottom: 16 },
  heroStats: { flexDirection: 'row', alignItems: 'center' },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatLabel: { color: C.slate500, fontSize: 11, marginBottom: 4 },
  heroStatValue: { color: C.white, fontSize: 14, fontWeight: '600' },
  heroStatDivider: { width: 1, height: 28, backgroundColor: C.border },
  redText: { color: C.red },
  recCard: {
    backgroundColor: '#1a160a',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#3d2e08',
    marginBottom: 20,
  },
  recHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  recCategory: { color: C.amber, fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  recScore: { color: C.amber, fontSize: 12, fontWeight: '700' },
  recTitle: { color: C.white, fontSize: 14, fontWeight: '600', marginBottom: 4 },
  recDesc: { color: C.slate400, fontSize: 13, lineHeight: 18 },
  section: { marginBottom: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: C.white, fontSize: 17, fontWeight: '700' },
  sectionLink: { color: C.indigo, fontSize: 13 },
  goalsScroll: { overflow: 'visible' },
  goalCard: {
    width: 130,
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    marginRight: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  goalName: { color: C.white, fontSize: 13, fontWeight: '600', marginBottom: 10 },
  goalBar: {
    height: 4,
    backgroundColor: C.slate700,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 6,
  },
  goalFill: { height: 4, backgroundColor: C.indigo, borderRadius: 2 },
  goalPct: { color: C.slate400, fontSize: 11 },
  goalSkeleton: { marginRight: 10 },
  emptyGoals: {
    height: 60,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGoalsText: { color: C.indigo, fontSize: 14 },
  quickGrid: { flexDirection: 'row', gap: 12 },
  quickCard: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  quickLabel: { color: C.slate300, fontSize: 13, fontWeight: '500' },
});
