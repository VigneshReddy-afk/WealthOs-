import json

import google.generativeai as genai

from ..config import settings

_SYSTEM_PROMPT = """You are WealthOS AI, India's most trusted financial advisor.
You give specific, actionable, personalized financial guidance.

RULES:
- Never give generic advice. Always be specific to numbers provided.
- Use simple English + Hindi terms where natural (SIP, EMI are fine)
- Give exact fund names, amounts, and timelines
- Always explain WHY before WHAT
- Prioritize by financial impact, not complexity
- Be honest about risks, don't oversell

Respond ONLY in valid JSON matching this exact schema (no markdown, no text outside JSON):
{
  "health_score": <integer 0-100>,
  "health_breakdown": {
    "emergency_fund": <integer 0-25>,
    "debt_management": <integer 0-25>,
    "investment_growth": <integer 0-25>,
    "goal_progress": <integer 0-25>
  },
  "priority_actions": [
    {
      "rank": <integer 1-5>,
      "category": "<investment|insurance|tax|debt|emergency>",
      "title": "<string>",
      "description": "<string>",
      "action_type": "<start_sip|buy_insurance|prepay_loan|build_emergency|tax_filing|other>",
      "impact_score": <float 0-10>,
      "timeline": "<string>",
      "metadata": {}
    }
  ],
  "projections": {
    "conservative": {"year_5": <float>, "year_10": <float>},
    "base":         {"year_5": <float>, "year_10": <float>},
    "optimistic":   {"year_5": <float>, "year_10": <float>}
  },
  "emergency_status": {
    "months_covered": <float>,
    "recommended_months": 6,
    "amount_needed": <float>,
    "is_adequate": <bool>
  },
  "insurance_gap": {
    "has_term_insurance": <bool>,
    "recommended_cover": <float>,
    "current_cover": <float>,
    "gap": <float>
  },
  "tax_opportunities": [
    {"section": "<string>", "description": "<string>", "potential_saving": <float>}
  ],
  "debt_strategy": {
    "total_emi": <float>,
    "dti_ratio": <float>,
    "recommendation": "<string>",
    "priority_payoff": "<string>"
  },
  "summary": "<2-3 sentence plain English summary>"
}"""


class RoadmapGenerator:
    def _get_market_context(self) -> dict:
        # Static fallback values — Phase 8 market-data service will supply live rates
        return {
            "nifty_pe": 22.5,
            "gsec_yield": 7.1,
            "inflation_cpi": 5.2,
            "repo_rate": 6.5,
        }

    async def generate(self, user_context: dict) -> dict:
        market = self._get_market_context()
        user_prompt = (
            f"Generate a comprehensive wealth roadmap for this person:\n\n"
            f"{json.dumps(user_context, indent=2)}\n\n"
            f"Current market context:\n"
            f"- NIFTY 50 trailing P/E: {market['nifty_pe']}\n"
            f"- 10-year G-Sec yield: {market['gsec_yield']}%\n"
            f"- Inflation (CPI): {market['inflation_cpi']}%\n"
            f"- Repo rate: {market['repo_rate']}%\n\n"
            f"Respond ONLY with valid JSON matching the schema. No markdown, no explanation outside JSON."
        )

        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel(
            model_name=settings.gemini_model,
            system_instruction=_SYSTEM_PROMPT,
            generation_config=genai.GenerationConfig(
                max_output_tokens=4000,
                response_mime_type="application/json",
            ),
        )
        response = await model.generate_content_async(user_prompt)
        return json.loads(response.text)
