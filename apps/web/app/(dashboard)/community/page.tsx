'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Heart,
  Flag,
  Plus,
  Trophy,
  Users,
  MessageSquare,
  Lightbulb,
  Star,
  Target,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatCompact } from '@/lib/formatters';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  ApiResponse,
  CommunityFeed,
  CommunityPost,
  LeaderboardEntry,
  CohortStats,
  BenchmarkResponse,
} from '@/types/api';

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = 'feed' | 'leaderboard' | 'peers';

const POST_TYPES = [
  { value: 'milestone', label: 'Milestone', icon: Target, color: 'text-indigo-400' },
  { value: 'question', label: 'Question', icon: MessageSquare, color: 'text-blue-400' },
  { value: 'tip', label: 'Tip', icon: Lightbulb, color: 'text-amber-400' },
  { value: 'win', label: 'Win', icon: Star, color: 'text-emerald-400' },
];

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
  const Icon = cfg.icon;

  const likeMutation = useMutation({
    mutationFn: () => api.post(`/community/posts/${post.id}/like`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['community', 'feed'] }),
  });

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const reportMutation = useMutation({
    mutationFn: () =>
      api.post(`/community/posts/${post.id}/report`, { reason: reportReason }),
    onSuccess: () => {
      setShowReport(false);
      setReportReason('');
    },
  });

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border border-slate-700 ${cfg.color}`}
          >
            <Icon className="w-3 h-3" />
            {cfg.label}
          </span>
          <span className="text-slate-500 text-xs truncate">{post.display_name}</span>
        </div>
        <span className="text-slate-600 text-xs shrink-0">{timeAgo(post.created_at)}</span>
      </div>

      <p className="text-slate-200 text-sm leading-relaxed">{post.content}</p>

      <div className="flex items-center gap-4 pt-1">
        <button
          onClick={() => likeMutation.mutate()}
          disabled={likeMutation.isPending}
          className={`flex items-center gap-1.5 text-xs transition-colors ${
            post.liked_by_me
              ? 'text-rose-400'
              : 'text-slate-500 hover:text-rose-400'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${post.liked_by_me ? 'fill-current' : ''}`} />
          {post.like_count}
        </button>

        {!showReport ? (
          <button
            onClick={() => setShowReport(true)}
            className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-400 transition-colors"
          >
            <Flag className="w-3 h-3" />
            Report
          </button>
        ) : (
          <div className="flex items-center gap-2 flex-1">
            <input
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason…"
              className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => reportMutation.mutate()}
              disabled={!reportReason || reportMutation.isPending}
              className="text-xs text-rose-400 hover:text-rose-300 disabled:opacity-40"
            >
              Send
            </button>
            <button
              onClick={() => setShowReport(false)}
              className="text-slate-500 hover:text-slate-400"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Create Post Modal ─────────────────────────────────────────────────────────

function CreatePostModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [postType, setPostType] = useState<string>('milestone');
  const [content, setContent] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/community/posts', {
        post_type: postType,
        content,
        display_name: displayName,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['community', 'feed'] });
      onClose();
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: { message?: string } } } })
        ?.response?.data?.error?.message;
      setError(msg ?? 'Failed to post. Try again.');
    },
  });

  const handleSubmit = () => {
    if (content.trim().length < 10) {
      setError('Content must be at least 10 characters.');
      return;
    }
    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    setError('');
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-white font-semibold text-lg">Share with community</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <p className="text-slate-400 text-xs mb-2">Post type</p>
          <div className="flex gap-2 flex-wrap">
            {POST_TYPES.map((pt) => {
              const Icon = pt.icon;
              return (
                <button
                  key={pt.value}
                  onClick={() => setPostType(pt.value)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    postType === pt.value
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-300'
                      : 'border-slate-700 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {pt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-slate-400 text-xs mb-2">Display name (shown publicly)</p>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Mumbai Saver, Anonymous"
            maxLength={80}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-slate-400 text-xs">Content</p>
            <span className="text-slate-600 text-xs">{content.length}/500</span>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share a milestone, ask a question, post a tip…"
            maxLength={500}
            rows={4}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        {error && <p className="text-rose-400 text-xs">{error}</p>}

        <button
          onClick={handleSubmit}
          disabled={mutation.isPending}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl py-2.5 text-sm font-medium transition-colors"
        >
          {mutation.isPending ? 'Posting…' : 'Post'}
        </button>
      </div>
    </div>
  );
}

// ── Feed Tab ──────────────────────────────────────────────────────────────────

function FeedTab() {
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showCreate, setShowCreate] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['community', 'feed', typeFilter],
    queryFn: async () => {
      const params = typeFilter !== 'all' ? `?post_type=${typeFilter}` : '';
      const { data } = await api.get<ApiResponse<CommunityFeed>>(
        `/community/feed${params}`
      );
      return data.data!;
    },
    staleTime: 60_000,
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ value: 'all', label: 'All' }, ...POST_TYPES.map((p) => ({ value: p.value, label: p.label }))].map(
            (f) => (
              <button
                key={f.value}
                onClick={() => setTypeFilter(f.value)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                  typeFilter === f.value
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'border-slate-700 text-slate-400 hover:border-slate-600'
                }`}
              >
                {f.label}
              </button>
            )
          )}
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl px-3 py-2 text-sm font-medium transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          Post
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : !data?.posts.length ? (
        <div className="text-center py-16 text-slate-500">
          <MessageSquare className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>No posts yet. Be the first to share!</p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}

      {showCreate && <CreatePostModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}

// ── Leaderboard Tab ───────────────────────────────────────────────────────────

function LeaderboardTab() {
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['community', 'leaderboard'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<LeaderboardEntry[]>>(
        '/community/leaderboard'
      );
      return data.data ?? [];
    },
    staleTime: 5 * 60_000,
  });

  const medals: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-800 flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span className="text-white text-sm font-semibold">
            Monthly Savers Leaderboard
          </span>
        </div>

        {isLoading ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            Leaderboard updates monthly.
          </div>
        ) : (
          <div>
            {entries.map((e) => (
              <div
                key={e.rank}
                className="flex items-center px-5 py-3.5 border-b border-slate-800/50 last:border-0 gap-4"
              >
                <span className="text-lg w-7 text-center">
                  {medals[e.rank] ?? (
                    <span className="text-slate-500 text-sm">{e.rank}</span>
                  )}
                </span>
                <span className="flex-1 text-slate-200 text-sm truncate">
                  {e.display_name}
                </span>
                <div className="text-right">
                  <p className="text-emerald-400 text-sm font-semibold">
                    {parseFloat(e.savings_rate).toFixed(1)}% saved
                  </p>
                  <p className="text-slate-500 text-xs">
                    +{formatCompact(e.net_worth_gain)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-slate-600 text-xs text-center">
        Rankings are anonymous. Based on savings rate and net worth growth this month.
      </p>
    </div>
  );
}

// ── Peers Tab ─────────────────────────────────────────────────────────────────

function PercentileBar({ value, label }: { value: number; label: string }) {
  const color =
    value >= 75 ? 'bg-emerald-500' : value >= 50 ? 'bg-indigo-500' : 'bg-amber-500';

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="text-white font-semibold">Top {100 - value}%</span>
      </div>
      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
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

  const { data: bench, isLoading: benchLoading } = useQuery({
    queryKey: ['community', 'benchmarks'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<BenchmarkResponse>>(
        '/community/benchmarks'
      );
      return data.data;
    },
    staleTime: 10 * 60_000,
  });

  const loading = cohortLoading || benchLoading;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    );
  }

  if (!cohort || !bench) {
    return (
      <div className="text-center py-16 text-slate-500">
        <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
        <p>Complete your financial profile to see peer benchmarks.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cohort info */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-indigo-400" />
          <h3 className="text-white text-sm font-semibold">Your Peer Group</h3>
        </div>
        <div className="flex gap-2 flex-wrap mb-4">
          {[
            cohort.age_range,
            cohort.income_range,
            cohort.city_tier.replace('tier', 'Tier '),
          ].map((tag) => (
            <span
              key={tag}
              className="px-2.5 py-1 bg-slate-800 text-slate-300 text-xs rounded-lg"
            >
              {tag}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-slate-500 text-xs mb-1">Avg Net Worth</p>
            <p className="text-white font-semibold text-base">
              {formatCompact(cohort.avg_net_worth)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 text-xs mb-1">Avg Savings Rate</p>
            <p className="text-white font-semibold text-base">
              {parseFloat(cohort.avg_savings_rate).toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-slate-500 text-xs mb-1">Peers in group</p>
            <p className="text-white font-semibold text-base">
              {cohort.member_count.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* Percentile bars */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
        <h3 className="text-white text-sm font-semibold">How you compare</h3>
        <PercentileBar
          value={bench.net_worth_percentile}
          label="Net Worth"
        />
        <PercentileBar
          value={bench.savings_rate_percentile}
          label="Savings Rate"
        />
      </div>

      <p className="text-slate-600 text-xs text-center">
        Percentile rankings are calculated anonymously across your cohort.
      </p>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

const TABS: Array<{ value: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: 'feed', label: 'Feed', icon: MessageSquare },
  { value: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { value: 'peers', label: 'Peers', icon: Users },
];

export default function CommunityPage() {
  const [tab, setTab] = useState<Tab>('feed');

  return (
    <div className="max-w-2xl mx-auto px-5 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Community</h1>
        <p className="text-slate-400 text-sm mt-1">
          Anonymous peer insights and financial milestones
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t.value
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'feed' && <FeedTab />}
      {tab === 'leaderboard' && <LeaderboardTab />}
      {tab === 'peers' && <PeersTab />}
    </div>
  );
}
