-- WealthOS Community Features
-- Migration: 003_community
-- Replaces community-related tables from initial schema with enhanced versions

-- Drop tables from initial schema (handles schema evolution in dev)
DROP TABLE IF EXISTS community_leaderboard CASCADE;
DROP TABLE IF EXISTS post_reports CASCADE;
DROP TABLE IF EXISTS post_likes CASCADE;
DROP TABLE IF EXISTS user_cohort_memberships CASCADE;
DROP TABLE IF EXISTS community_posts CASCADE;
DROP TABLE IF EXISTS wealth_cohorts CASCADE;

-- ============================================
-- COMMUNITY POSTS
-- ============================================

CREATE TABLE community_posts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_type       VARCHAR(30) NOT NULL DEFAULT 'milestone',
    content         TEXT NOT NULL,
    display_name    VARCHAR(80) NOT NULL,
    like_count      INTEGER NOT NULL DEFAULT 0,
    is_flagged      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_posts_type
        CHECK (post_type IN ('milestone', 'question', 'tip', 'win')),
    CONSTRAINT chk_posts_content_len
        CHECK (char_length(content) BETWEEN 10 AND 500),
    CONSTRAINT chk_posts_display_name_len
        CHECK (char_length(display_name) BETWEEN 2 AND 80)
);

CREATE INDEX idx_community_posts_user_id ON community_posts(user_id);
CREATE INDEX idx_community_posts_created_at ON community_posts(created_at DESC);
CREATE INDEX idx_community_posts_type ON community_posts(post_type);

-- ============================================
-- POST LIKES
-- ============================================

CREATE TABLE post_likes (
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id     UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, post_id)
);

CREATE INDEX idx_post_likes_post_id ON post_likes(post_id);

-- ============================================
-- POST REPORTS
-- ============================================

CREATE TABLE post_reports (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id     UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    reason      VARCHAR(100) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, post_id)
);

-- ============================================
-- WEALTH COHORTS
-- ============================================

CREATE TABLE wealth_cohorts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    age_range           VARCHAR(20) NOT NULL,
    income_range        VARCHAR(30) NOT NULL,
    city_tier           VARCHAR(10) NOT NULL,
    member_count        INTEGER NOT NULL DEFAULT 0,
    avg_net_worth       DECIMAL(20, 2) NOT NULL DEFAULT 0,
    avg_savings_rate    DECIMAL(5, 2) NOT NULL DEFAULT 0,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_cohorts_city_tier
        CHECK (city_tier IN ('tier1', 'tier2', 'tier3'))
);

CREATE INDEX idx_cohorts_age_income ON wealth_cohorts(age_range, income_range);

-- ============================================
-- USER COHORT MEMBERSHIPS
-- ============================================

CREATE TABLE user_cohort_memberships (
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cohort_id               UUID NOT NULL REFERENCES wealth_cohorts(id) ON DELETE CASCADE,
    net_worth_percentile    SMALLINT NOT NULL DEFAULT 50,
    savings_rate_percentile SMALLINT NOT NULL DEFAULT 50,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, cohort_id),
    CONSTRAINT chk_membership_nw_pct
        CHECK (net_worth_percentile BETWEEN 0 AND 100),
    CONSTRAINT chk_membership_sr_pct
        CHECK (savings_rate_percentile BETWEEN 0 AND 100)
);

-- ============================================
-- LEADERBOARD (monthly materialized view helper)
-- ============================================

CREATE TABLE community_leaderboard (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    display_name    VARCHAR(80) NOT NULL,
    month           DATE NOT NULL,
    savings_rate    DECIMAL(5, 2) NOT NULL DEFAULT 0,
    net_worth_gain  DECIMAL(20, 2) NOT NULL DEFAULT 0,
    rank            INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, month)
);

CREATE INDEX idx_leaderboard_month_rank ON community_leaderboard(month, rank);
