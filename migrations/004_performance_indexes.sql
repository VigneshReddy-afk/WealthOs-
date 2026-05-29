-- WealthOS Performance Indexes
-- Migration: 004_performance_indexes
-- Added after EXPLAIN ANALYZE review of hot query paths

-- Community feed: most reads skip flagged posts — partial index is ~5x smaller
CREATE INDEX IF NOT EXISTS idx_community_posts_feed
ON community_posts (created_at DESC) WHERE is_flagged = FALSE;

-- Report counting per post (used in auto-flag logic: COUNT(*) WHERE post_id = ?)
CREATE INDEX IF NOT EXISTS idx_post_reports_post_id ON post_reports(post_id);

-- OTP lookup: nearly all queries only care about unused tokens
CREATE INDEX IF NOT EXISTS idx_otp_unused
ON otp_tokens (identifier, expires_at) WHERE used_at IS NULL;

-- Active roadmap fetch is the hot path before every AI call
CREATE INDEX IF NOT EXISTS idx_roadmaps_active_user
ON wealth_roadmaps (user_id, generated_at DESC) WHERE is_active = TRUE;

-- Active sessions lookup (refresh + logout flows)
CREATE INDEX IF NOT EXISTS idx_sessions_active_refresh
ON user_sessions (refresh_token) WHERE is_active = TRUE;

-- Recommendation feed: undismissed + incomplete is the default view
CREATE INDEX IF NOT EXISTS idx_recommendations_active
ON recommendations (user_id, priority ASC, impact_score DESC)
WHERE is_dismissed = FALSE AND is_completed = FALSE;

-- Goal contributions sorted by date for chart queries
CREATE INDEX IF NOT EXISTS idx_goal_contributions_date
ON goal_contributions (goal_id, contribution_date DESC);

-- Chat messages — session + timestamp is the only access pattern
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_desc
ON ai_chat_messages (session_id, created_at DESC);

-- Payment history pagination (user + date is always together)
CREATE INDEX IF NOT EXISTS idx_payments_user_status
ON payment_transactions (user_id, status, created_at DESC);
