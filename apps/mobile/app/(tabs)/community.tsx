import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api, getApiError } from '@/lib/api';
import { C } from '@/constants/colors';
import { formatCompact } from '@/lib/formatters';
import type { ApiResponse, CommunityPost, CommunityFeed, LeaderboardEntry, CohortStats } from '@/types/api';

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = 'feed' | 'leaderboard' | 'peers';

const POST_TYPES = [
  { value: 'milestone', label: 'Milestone', icon: 'flag' as const, color: C.indigo },
  { value: 'question', label: 'Question', icon: 'help-circle' as const, color: '#60a5fa' },
  { value: 'tip', label: 'Tip', icon: 'bulb' as const, color: C.amber },
  { value: 'win', label: 'Win', icon: 'star' as const, color: C.emerald },
] as const;

function postTypeConfig(type: string) {
  return POST_TYPES.find((p) => p.value === type) ?? POST_TYPES[0];
}

function timeAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ── Post Card ─────────────────────────────────────────────────────────────────

function PostCard({ post }: { post: CommunityPost }) {
  const qc = useQueryClient();
  const cfg = postTypeConfig(post.post_type);

  const likeMutation = useMutation({
    mutationFn: () => api.post(`/community/posts/${post.id}/like`, {}),
    onSuccess: async () => {
      await Haptics.selectionAsync();
      void qc.invalidateQueries({ queryKey: ['community', 'feed'] });
    },
  });

  const handleReport = () => {
    Alert.prompt(
      'Report post',
      'Why are you reporting this post?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Report',
          style: 'destructive',
          onPress: (reason) => {
            if (!reason || reason.trim().length < 5) return;
            api
              .post(`/community/posts/${post.id}/report`, { reason })
              .then(() => Alert.alert('Reported', 'Thank you for keeping community safe.'))
              .catch(() => {});
          },
        },
      ],
      'plain-text'
    );
  };

  return (
    <View style={styles.postCard}>
      <View style={styles.postMeta}>
        <View style={[styles.postTypeBadge, { borderColor: cfg.color + '44' }]}>
          <Ionicons name={cfg.icon} size={11} color={cfg.color} />
          <Text style={[styles.postTypeText, { color: cfg.color }]}>{cfg.label}</Text>
        </View>
        <Text style={styles.postName} numberOfLines={1}>{post.display_name}</Text>
        <Text style={styles.postTime}>{timeAgo(post.created_at)}</Text>
      </View>

      <Text style={styles.postContent}>{post.content}</Text>

      <View style={styles.postActions}>
        <TouchableOpacity
          onPress={() => likeMutation.mutate()}
          disabled={likeMutation.isPending}
          style={styles.likeBtn}
        >
          <Ionicons
            name={post.liked_by_me ? 'heart' : 'heart-outline'}
            size={16}
            color={post.liked_by_me ? '#f43f5e' : C.slate500}
          />
          <Text style={[styles.likeCount, post.liked_by_me && styles.likedCount]}>
            {post.like_count}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleReport} style={styles.reportBtn}>
          <Ionicons name="flag-outline" size={14} color={C.slate600} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Create Post Modal ─────────────────────────────────────────────────────────

function CreateModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [postType, setPostType] = useState<string>('milestone');
  const [content, setContent] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/community/posts', { post_type: postType, content, display_name: displayName }),
    onSuccess: async () => {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void qc.invalidateQueries({ queryKey: ['community', 'feed'] });
      setContent(''); setDisplayName(''); setError('');
      onClose();
    },
    onError: (e) => setError(getApiError(e)),
  });

  const handlePost = () => {
    if (displayName.trim().length < 2) { setError('Display name too short'); return; }
    if (content.trim().length < 10) { setError('Content must be at least 10 characters'); return; }
    setError('');
    mutation.mutate();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalFlex}
      >
        <ScrollView
          contentContainerStyle={styles.modal}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Share with community</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={C.slate400} />
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Post Type</Text>
          <View style={styles.typeRow}>
            {POST_TYPES.map((pt) => (
              <TouchableOpacity
                key={pt.value}
                onPress={() => setPostType(pt.value)}
                style={[
                  styles.typeChip,
                  postType === pt.value && { borderColor: pt.color, backgroundColor: pt.color + '18' },
                ]}
              >
                <Ionicons name={pt.icon} size={13} color={postType === pt.value ? pt.color : C.slate500} />
                <Text style={[styles.typeChipText, postType === pt.value && { color: pt.color }]}>
                  {pt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>Your display name</Text>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="e.g. Mumbai Saver, Anonymous"
            placeholderTextColor={C.slate600}
            style={styles.textInput}
            maxLength={80}
          />

          <View style={styles.fieldRow}>
            <Text style={styles.fieldLabel}>Content</Text>
            <Text style={styles.charCount}>{content.length}/500</Text>
          </View>
          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder="Share a milestone, tip, or question…"
            placeholderTextColor={C.slate600}
            style={[styles.textInput, styles.textArea]}
            multiline
            maxLength={500}
          />

          {error ? <Text style={styles.fieldError}>{error}</Text> : null}

          <TouchableOpacity
            onPress={handlePost}
            disabled={mutation.isPending}
            style={[styles.postBtn, mutation.isPending && styles.postBtnDisabled]}
          >
            <Text style={styles.postBtnText}>
              {mutation.isPending ? 'Posting…' : 'Post'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Feed Tab ──────────────────────────────────────────────────────────────────

function FeedTab() {
  const qc = useQueryClient();
  const [typeFilter, setTypeFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['community', 'feed', typeFilter],
    queryFn: async () => {
      const params = typeFilter !== 'all' ? `?post_type=${typeFilter}` : '';
      const { data } = await api.get<ApiResponse<CommunityFeed>>(`/community/feed${params}`);
      return data.data!;
    },
    staleTime: 60_000,
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const filters = [
    { value: 'all', label: 'All' },
    ...POST_TYPES.map((p) => ({ value: p.value, label: p.label })),
  ];

  return (
    <View style={{ flex: 1 }}>
      {/* Filter row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {filters.map((f) => (
          <TouchableOpacity
            key={f.value}
            onPress={() => setTypeFilter(f.value)}
            style={[styles.filterChip, typeFilter === f.value && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, typeFilter === f.value && styles.filterChipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {isLoading ? (
        <View style={styles.loadingState}>
          <Text style={styles.loadingText}>Loading…</Text>
        </View>
      ) : (
        <FlatList
          data={data?.posts ?? []}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <PostCard post={item} />}
          contentContainerStyle={styles.feedList}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={C.indigo}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={40} color={C.slate700} />
              <Text style={styles.emptyText}>No posts yet. Be the first to share!</Text>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity
        onPress={() => setShowCreate(true)}
        style={styles.fab}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={24} color={C.white} />
      </TouchableOpacity>

      <CreateModal visible={showCreate} onClose={() => setShowCreate(false)} />
    </View>
  );
}

// ── Leaderboard Tab ───────────────────────────────────────────────────────────

function LeaderboardTab() {
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['community', 'leaderboard'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<LeaderboardEntry[]>>('/community/leaderboard');
      return data.data ?? [];
    },
    staleTime: 5 * 60_000,
  });

  const medals: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

  if (isLoading) {
    return (
      <View style={styles.loadingState}>
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.tabContent}>
      <View style={styles.leaderCard}>
        <View style={styles.leaderHeader}>
          <Ionicons name="trophy" size={16} color={C.amber} />
          <Text style={styles.leaderTitle}>Monthly Savers Leaderboard</Text>
        </View>
        {entries.length === 0 ? (
          <Text style={styles.emptyText}>Leaderboard updates monthly.</Text>
        ) : (
          entries.map((e, i) => (
            <View key={e.rank} style={[styles.leaderRow, i === 0 && styles.leaderRowFirst]}>
              <Text style={styles.leaderRank}>
                {medals[e.rank] ?? <Text style={styles.leaderRankNum}>{e.rank}</Text>}
              </Text>
              <Text style={styles.leaderName} numberOfLines={1}>{e.display_name}</Text>
              <View style={styles.leaderRight}>
                <Text style={styles.leaderSavings}>
                  {parseFloat(e.savings_rate).toFixed(1)}% saved
                </Text>
                <Text style={styles.leaderGain}>+{formatCompact(e.net_worth_gain)}</Text>
              </View>
            </View>
          ))
        )}
      </View>
      <Text style={styles.disclaimer}>
        Rankings are anonymous. Based on savings rate and net worth growth this month.
      </Text>
    </ScrollView>
  );
}

// ── Peers Tab ─────────────────────────────────────────────────────────────────

function PercentileBar({ value, label }: { value: number; label: string }) {
  const color =
    value >= 75 ? C.emerald : value >= 50 ? C.indigo : C.amber;

  return (
    <View style={styles.pctBarWrap}>
      <View style={styles.pctBarHeader}>
        <Text style={styles.pctLabel}>{label}</Text>
        <Text style={styles.pctValue}>Top {100 - value}%</Text>
      </View>
      <View style={styles.pctTrack}>
        <View style={[styles.pctFill, { width: `${value}%` as `${number}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function PeersTab() {
  const { data: cohort, isLoading: cohortLoading } = useQuery({
    queryKey: ['community', 'cohort'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<CohortStats>>('/community/cohort');
      return data.data;
    },
    staleTime: 10 * 60_000,
  });

  if (cohortLoading) {
    return (
      <View style={styles.loadingState}>
        <Text style={styles.loadingText}>Loading…</Text>
      </View>
    );
  }

  if (!cohort) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="people-outline" size={40} color={C.slate700} />
        <Text style={styles.emptyText}>
          Complete your financial profile to see peer benchmarks.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.tabContent}>
      {/* Cohort info */}
      <View style={styles.cohortCard}>
        <View style={styles.cohortCardHeader}>
          <Ionicons name="people" size={15} color={C.indigoLight} />
          <Text style={styles.cohortCardTitle}>Your Peer Group</Text>
        </View>

        <View style={styles.tagsRow}>
          {[
            cohort.age_range,
            cohort.income_range,
            cohort.city_tier.replace('tier', 'Tier '),
          ].map((tag) => (
            <View key={tag} style={styles.tag}>
              <Text style={styles.tagText}>{tag}</Text>
            </View>
          ))}
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Avg Net Worth</Text>
            <Text style={styles.statValue}>{formatCompact(cohort.avg_net_worth)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Avg Savings Rate</Text>
            <Text style={styles.statValue}>
              {parseFloat(cohort.avg_savings_rate).toFixed(1)}%
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Peers in group</Text>
            <Text style={styles.statValue}>
              {cohort.member_count.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>
      </View>

      {/* Percentile bars */}
      <View style={styles.cohortCard}>
        <Text style={[styles.cohortCardTitle, { marginBottom: 16 }]}>How you compare</Text>
        <PercentileBar value={cohort.your_net_worth_percentile} label="Net Worth" />
        <View style={{ height: 16 }} />
        <PercentileBar value={cohort.your_savings_rate_percentile} label="Savings Rate" />
      </View>

      <Text style={styles.disclaimer}>
        Percentile rankings are calculated anonymously across your cohort.
      </Text>
    </ScrollView>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────

const TABS: Array<{ value: Tab; label: string; icon: string }> = [
  { value: 'feed', label: 'Feed', icon: 'chatbubbles' },
  { value: 'leaderboard', label: 'Leaders', icon: 'trophy' },
  { value: 'peers', label: 'Peers', icon: 'people' },
];

export default function CommunityScreen() {
  const [tab, setTab] = useState<Tab>('feed');

  return (
    <View style={styles.flex}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.pageTitle}>Community</Text>
        <Text style={styles.pageSubtitle}>Anonymous peer insights</Text>
      </View>

      {/* Tab selector */}
      <View style={styles.tabBar}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.value}
            onPress={() => setTab(t.value)}
            style={[styles.tabBtn, tab === t.value && styles.tabBtnActive]}
          >
            <Ionicons
              name={tab === t.value ? (t.icon as any) : (`${t.icon}-outline` as any)}
              size={15}
              color={tab === t.value ? C.white : C.slate500}
            />
            <Text style={[styles.tabBtnText, tab === t.value && styles.tabBtnTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      <View style={styles.flex}>
        {tab === 'feed' && <FeedTab />}
        {tab === 'leaderboard' && <LeaderboardTab />}
        {tab === 'peers' && <PeersTab />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 12,
  },
  pageTitle: { color: C.white, fontSize: 26, fontWeight: '700' },
  pageSubtitle: { color: C.slate500, fontSize: 13, marginTop: 2 },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 9,
  },
  tabBtnActive: { backgroundColor: C.indigo },
  tabBtnText: { color: C.slate500, fontSize: 12, fontWeight: '600' },
  tabBtnTextActive: { color: C.white },

  // Feed
  filterRow: { paddingHorizontal: 20, paddingBottom: 10, gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  filterChipActive: { borderColor: C.indigo, backgroundColor: C.indigoDim },
  filterChipText: { color: C.slate400, fontSize: 12, fontWeight: '500' },
  filterChipTextActive: { color: C.indigoLight },
  feedList: { paddingHorizontal: 16, paddingBottom: 80, gap: 12 },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: C.slate500, fontSize: 14 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60, gap: 12 },
  emptyText: { color: C.slate500, fontSize: 14, textAlign: 'center', paddingHorizontal: 32 },

  // Post card
  postCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  postMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  postTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  postTypeText: { fontSize: 10, fontWeight: '600' },
  postName: { flex: 1, color: C.slate400, fontSize: 12 },
  postTime: { color: C.slate600, fontSize: 11 },
  postContent: { color: C.slate100, fontSize: 14, lineHeight: 20 },
  postActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  likeBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  likeCount: { color: C.slate500, fontSize: 13 },
  likedCount: { color: '#f43f5e' },
  reportBtn: { marginLeft: 'auto' },

  // FAB
  fab: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.indigo,
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  // Leaderboard
  tabContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 },
  leaderCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
  },
  leaderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  leaderTitle: { color: C.white, fontSize: 14, fontWeight: '600' },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: C.border + '80',
    gap: 12,
  },
  leaderRowFirst: { borderTopWidth: 0 },
  leaderRank: { fontSize: 18, width: 28 },
  leaderRankNum: { color: C.slate500, fontSize: 13 },
  leaderName: { flex: 1, color: C.slate100, fontSize: 13 },
  leaderRight: { alignItems: 'flex-end' },
  leaderSavings: { color: C.emerald, fontSize: 13, fontWeight: '600' },
  leaderGain: { color: C.slate500, fontSize: 11, marginTop: 1 },
  disclaimer: {
    color: C.slate600,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
  },

  // Peers
  cohortCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    marginBottom: 12,
  },
  cohortCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cohortCardTitle: { color: C.white, fontSize: 14, fontWeight: '600' },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: C.slate800,
    borderRadius: 8,
  },
  tagText: { color: C.slate300, fontSize: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statBox: { minWidth: '44%' },
  statLabel: { color: C.slate500, fontSize: 11, marginBottom: 3 },
  statValue: { color: C.white, fontSize: 16, fontWeight: '700' },
  pctBarWrap: {},
  pctBarHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  pctLabel: { color: C.slate400, fontSize: 13 },
  pctValue: { color: C.white, fontSize: 13, fontWeight: '600' },
  pctTrack: {
    height: 8,
    backgroundColor: C.slate800,
    borderRadius: 4,
    overflow: 'hidden',
  },
  pctFill: { height: 8, borderRadius: 4 },

  // Modal
  modalFlex: { flex: 1, backgroundColor: C.bg },
  modal: { padding: 24, flexGrow: 1, backgroundColor: C.bg },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: { color: C.white, fontSize: 20, fontWeight: '700' },
  fieldLabel: { color: C.slate400, fontSize: 13, fontWeight: '500', marginBottom: 8 },
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  charCount: { color: C.slate600, fontSize: 12 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  typeChipText: { color: C.slate500, fontSize: 12, fontWeight: '500' },
  textInput: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    height: 48,
    color: C.white,
    fontSize: 15,
    marginBottom: 16,
  },
  textArea: { height: 120, paddingTop: 12, textAlignVertical: 'top' },
  fieldError: { color: C.red, fontSize: 13, marginBottom: 12 },
  postBtn: {
    backgroundColor: C.indigo,
    borderRadius: 14,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  postBtnDisabled: { opacity: 0.5 },
  postBtnText: { color: C.white, fontSize: 16, fontWeight: '600' },
});
