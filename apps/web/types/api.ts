export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export interface User {
  id: string;
  phone: string | null;
  email: string | null;
  full_name: string;
  subscription_tier: 'free' | 'pro' | 'enterprise';
  preferred_language: string;
  is_verified: boolean;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface AuthResponse extends AuthTokens {
  user: User;
  is_new_user: boolean;
}

export interface FinancialProfile {
  id: string;
  user_id: string;
  monthly_income: string;
  income_type: 'salaried' | 'self_employed' | 'business' | 'freelance';
  employer_name: string | null;
  job_title: string | null;
  industry: string | null;
  years_of_experience: number | null;
  monthly_expenses: string | null;
  existing_emi: string | null;
  dependents: number;
  city: string | null;
  risk_appetite: 'conservative' | 'moderate' | 'aggressive';
}

export interface Goal {
  id: string;
  goal_name: string;
  goal_type: string | null;
  target_amount: string;
  current_amount: string;
  progress_percent: string;
  target_date: string | null;
  priority: number;
  status: string;
  monthly_required: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface NetWorth {
  net_worth: string;
  total_assets: string;
  total_liabilities: string;
  snapshot_date: string;
}

export interface NetWorthSnapshot {
  snapshot_date: string;
  net_worth: string;
  total_assets: string;
  total_liabilities: string;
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

export interface Investment {
  id: string;
  investment_type: string;
  instrument_name: string;
  instrument_code: string | null;
  units: string | null;
  purchase_price: string | null;
  current_price: string | null;
  purchase_date: string | null;
  invested_amount: string;
  current_value: string;
  returns_percent: string | null;
  returns_amount: string;
  is_sip: boolean;
  sip_amount: string | null;
  sip_date: number | null;
  last_updated: string;
  created_at: string;
}

export interface Loan {
  id: string;
  loan_type: string;
  lender_name: string | null;
  principal_amount: string | null;
  outstanding_amount: string | null;
  interest_rate: string | null;
  emi_amount: string | null;
  start_date: string | null;
  end_date: string | null;
  months_remaining: number | null;
  is_active: boolean;
  created_at: string;
}

export interface GoalProgress {
  id: string;
  goal_name: string;
  target_amount: string;
  current_amount: string;
  progress_percent: string;
  amount_remaining: string;
  months_remaining: number | null;
  monthly_required: string | null;
  status: string;
  contribution_history: Array<{ month: string; amount: string }>;
}

export interface RoadmapPriorityAction {
  rank: number;
  category: string;
  title: string;
  description: string;
  action_type: string;
  impact_score: number;
  timeline: string;
  metadata: Record<string, unknown>;
}

export interface RoadmapData {
  health_score: number;
  health_breakdown: {
    emergency_fund: number;
    debt_management: number;
    investment_growth: number;
    goal_progress: number;
  };
  priority_actions: RoadmapPriorityAction[];
  projections: {
    conservative: { year_5: number; year_10: number };
    base: { year_5: number; year_10: number };
    optimistic: { year_5: number; year_10: number };
  };
  emergency_status: {
    months_covered: number;
    recommended_months: number;
    amount_needed: number;
    is_adequate: boolean;
  };
  insurance_gap: {
    has_term_insurance: boolean;
    recommended_cover: number;
    current_cover: number;
    gap: number;
  };
  tax_opportunities: Array<{
    section: string;
    description: string;
    potential_saving: number;
  }>;
  debt_strategy: {
    total_emi: number;
    dti_ratio: number;
    recommendation: string;
    priority_payoff: string;
  };
  summary: string;
}

export interface Roadmap {
  id: string;
  version: number;
  generated_at: string;
  valid_until: string | null;
  summary: string;
  roadmap: RoadmapData;
}

export interface RoadmapAction {
  id: string;
  category: string;
  title: string;
  description: string;
  action_type: string;
  impact_score: number;
  priority: number;
  is_dismissed: boolean;
  is_completed: boolean;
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

export interface BenchmarkResponse {
  net_worth_percentile: number;
  savings_rate_percentile: number;
  cohort_avg_net_worth: string;
  cohort_avg_savings_rate: string;
  cohort_member_count: number;
}
