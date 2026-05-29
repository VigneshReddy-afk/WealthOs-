from datetime import date

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


class FinancialContextBuilder:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def build_user_context(self, user_id: str) -> dict:
        user_row = (
            await self.db.execute(
                text("SELECT full_name, date_of_birth FROM users WHERE id = :uid AND is_active = TRUE"),
                {"uid": user_id},
            )
        ).mappings().first()

        fp_row = (
            await self.db.execute(
                text(
                    """SELECT monthly_income, monthly_expenses, existing_emi,
                              income_type, industry, years_of_experience, city, state,
                              risk_appetite, investment_horizon, financial_knowledge
                       FROM financial_profiles WHERE user_id = :uid"""
                ),
                {"uid": user_id},
            )
        ).mappings().first()

        if fp_row is None:
            raise ValueError("Financial profile not found. Complete onboarding first.")

        nw_row = (
            await self.db.execute(
                text(
                    """SELECT net_worth, total_assets, total_liabilities
                       FROM net_worth_snapshots WHERE user_id = :uid
                       ORDER BY snapshot_date DESC LIMIT 1"""
                ),
                {"uid": user_id},
            )
        ).mappings().first()

        inv_rows = (
            await self.db.execute(
                text(
                    """SELECT investment_type,
                              SUM(invested_amount) AS invested,
                              SUM(current_value)   AS value
                       FROM investments WHERE user_id = :uid
                       GROUP BY investment_type"""
                ),
                {"uid": user_id},
            )
        ).mappings().all()

        total_invested = sum(float(r["invested"] or 0) for r in inv_rows)
        total_value = sum(float(r["value"] or 0) for r in inv_rows)
        allocation = {r["investment_type"]: float(r["value"] or 0) for r in inv_rows}

        loan_rows = (
            await self.db.execute(
                text(
                    """SELECT loan_type, outstanding_amount, emi_amount, interest_rate
                       FROM loans WHERE user_id = :uid AND is_active = TRUE"""
                ),
                {"uid": user_id},
            )
        ).mappings().all()

        goal_rows = (
            await self.db.execute(
                text(
                    """SELECT goal_name, target_amount, current_amount, target_date
                       FROM financial_goals WHERE user_id = :uid AND status = 'active'"""
                ),
                {"uid": user_id},
            )
        ).mappings().all()

        # Compute age from date_of_birth
        age = None
        if user_row and user_row["date_of_birth"]:
            today = date.today()
            dob = user_row["date_of_birth"]
            age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))

        # Compute savings_rate from raw values
        income = float(fp_row["monthly_income"] or 0)
        expenses = float(fp_row["monthly_expenses"] or 0)
        emi = float(fp_row["existing_emi"] or 0)
        savings_rate = ((income - expenses - emi) / income * 100) if income > 0 else 0.0

        # Build goals with months_remaining
        today = date.today()
        goals = []
        for g in goal_rows:
            months_remaining = None
            if g["target_date"]:
                td = g["target_date"]
                months_remaining = max(0, (td.year - today.year) * 12 + (td.month - today.month))
            goals.append({
                "name": g["goal_name"],
                "target": float(g["target_amount"]),
                "current": float(g["current_amount"]),
                "timeline_months": months_remaining,
            })

        return {
            "user": {
                "age": age,
                "city": fp_row["city"],
                "income_type": fp_row["income_type"],
                "industry": fp_row["industry"],
                "years_of_experience": fp_row["years_of_experience"],
            },
            "finances": {
                "monthly_income": income,
                "monthly_expenses": expenses,
                "existing_emi": emi,
                "savings_rate": round(savings_rate, 2),
                "net_worth": float(nw_row["net_worth"] or 0) if nw_row else 0.0,
                "total_assets": float(nw_row["total_assets"] or 0) if nw_row else 0.0,
                "total_liabilities": float(nw_row["total_liabilities"] or 0) if nw_row else 0.0,
            },
            "investments": {
                "total_invested": total_invested,
                "current_value": total_value,
                "asset_allocation": allocation,
            },
            "loans": [
                {
                    "type": loan["loan_type"],
                    "outstanding": float(loan["outstanding_amount"]),
                    "emi": float(loan["emi_amount"]),
                    "interest_rate": float(loan["interest_rate"]),
                }
                for loan in loan_rows
            ],
            "goals": goals,
            "risk_profile": fp_row["risk_appetite"],
            "financial_knowledge": fp_row["financial_knowledge"],
            "investment_horizon": fp_row["investment_horizon"],
        }
