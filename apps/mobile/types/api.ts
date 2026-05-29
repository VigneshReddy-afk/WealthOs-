export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export interface NetWorth {
  net_worth: string;
  total_assets: string;
  total_liabilities: string;
  savings_rate: number | null;
  snapshot_date: string;
}

export interface NetWorthSnapshot {
  snapshot_date: string;
  net_worth: string;
  total_assets: string;
  total_liabilities: string;
}

export interface Goal {
  id: string;
  name: string;
  goal_type: string;
  target_amount: string;
  current_amount: string;
  target_date: string;
  priority: number;
  is_active: boolean;
  monthly_required: string | null;
}

export interface Investment {
  id: string;
  investment_type: string;
  name: string;
  invested_amount: string;
  current_value: string;
  returns_percent: string | null;
  is_active: boolean;
}

export interface Loan {
  id: string;
  loan_type: string;
  lender_name: string;
  principal_amount: string;
  outstanding_amount: string;
  interest_rate: string;
  emi_amount: string;
  end_date: string;
  is_active: boolean;
}

export interface Recommendation {
  id: string;
  category: string;
  title: string;
  description: string;
  action_type: string;
  impact_score: number;
  is_dismissed: boolean;
  is_completed: boolean;
  metadata: Record<string, unknown> | null;
}

export interface Roadmap {
  id: string;
  health_score: number;
  health_breakdown: {
    savings: number;
    debt: number;
    investments: number;
    insurance: number;
    emergency: number;
  };
  priority_actions: Array<{
    id: string;
    category: string;
    title: string;
    description: string;
    impact_score: number;
    time_to_implement: string;
    is_dismissed: boolean;
    is_completed: boolean;
  }>;
  projections: Array<{
    scenario: 'conservative' | 'base' | 'optimistic';
    year_10_wealth: string;
    fire_age: number | null;
  }>;
  emergency_fund_months: number;
  fire_number: string;
  savings_rate: number | null;
  generated_at: string;
}

export interface ChatSession {
  id: string;
  title: string | null;
  created_at: string;
  message_count: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface ChatSessionDetail extends ChatSession {
  messages: ChatMessage[];
}

export interface CommunityPost {
  id: string;
  post_type: 'milestone' | 'question' | 'tip' | 'win';
  content: string;
  display_name: string;
  like_count: number;
  liked_by_me: boolean;
  created_at: string;
}

export interface CommunityFeed {
  posts: CommunityPost[];
  total: number;
  page: number;
  per_page: number;
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  savings_rate: string;
  net_worth_gain: string;
}

export interface CohortStats {
  age_range: string;
  income_range: string;
  city_tier: string;
  member_count: number;
  avg_net_worth: string;
  avg_savings_rate: string;
  your_net_worth_percentile: number;
  your_savings_rate_percentile: number;
}
