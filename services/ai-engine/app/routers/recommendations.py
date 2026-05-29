import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..dependencies import get_user_id
from ..services.context_builder import FinancialContextBuilder
from ..services.roadmap_generator import RoadmapGenerator

log = logging.getLogger(__name__)
router = APIRouter()


@router.get("/v1/recommendations")
async def list_recommendations(
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            text(
                """SELECT id, category, title, description, action_type, priority,
                          impact_score, is_completed, metadata, created_at
                   FROM recommendations
                   WHERE user_id = :uid AND is_dismissed = FALSE
                   ORDER BY priority ASC, impact_score DESC"""
            ),
            {"uid": user_id},
        )
    ).mappings().all()

    return {
        "success": True,
        "data": [
            {
                "id": str(r["id"]),
                "category": r["category"],
                "title": r["title"],
                "description": r["description"],
                "action_type": r["action_type"],
                "priority": r["priority"],
                "impact_score": float(r["impact_score"]) if r["impact_score"] is not None else None,
                "is_completed": r["is_completed"],
                "metadata": r["metadata"],
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ],
    }


@router.patch("/v1/recommendations/{rec_id}/dismiss")
async def dismiss_recommendation(
    rec_id: str,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    res = (
        await db.execute(
            text("UPDATE recommendations SET is_dismissed = TRUE WHERE id = :rid AND user_id = :uid RETURNING id"),
            {"rid": rec_id, "uid": user_id},
        )
    ).mappings().first()

    if not res:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    await db.commit()
    return {"success": True, "data": None}


@router.patch("/v1/recommendations/{rec_id}/complete")
async def complete_recommendation(
    rec_id: str,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    res = (
        await db.execute(
            text("UPDATE recommendations SET is_completed = TRUE WHERE id = :rid AND user_id = :uid RETURNING id"),
            {"rid": rec_id, "uid": user_id},
        )
    ).mappings().first()

    if not res:
        raise HTTPException(status_code=404, detail="Recommendation not found")
    await db.commit()
    return {"success": True, "data": None}


@router.post("/v1/recommendations/generate", status_code=201)
async def generate_recommendations(
    response: Response,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Re-generate recommendations from the latest active roadmap.
    If no roadmap exists, generates one first."""
    roadmap_row = (
        await db.execute(
            text(
                """SELECT roadmap_data FROM wealth_roadmaps
                   WHERE user_id = :uid AND is_active = TRUE
                   ORDER BY generated_at DESC LIMIT 1"""
            ),
            {"uid": user_id},
        )
    ).mappings().first()

    if roadmap_row:
        roadmap_data = roadmap_row["roadmap_data"]
    else:
        # No roadmap yet — generate one
        try:
            ctx = await FinancialContextBuilder(db).build_user_context(user_id)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc))

        try:
            roadmap_data = await RoadmapGenerator().generate(ctx)
        except Exception as exc:
            log.error("Gemini API error generating recommendations: %s", exc)
            response.headers["Retry-After"] = "60"
            raise HTTPException(status_code=503, detail="AI service temporarily unavailable.")

    # Replace undismissed/incomplete recommendations
    await db.execute(
        text(
            "DELETE FROM recommendations WHERE user_id = :uid AND is_dismissed = FALSE AND is_completed = FALSE"
        ),
        {"uid": user_id},
    )
    inserted = []
    for action in roadmap_data.get("priority_actions", [])[:10]:
        row = (
            await db.execute(
                text(
                    """INSERT INTO recommendations
                           (user_id, category, title, description, action_type, priority, impact_score, metadata)
                       VALUES (:uid, :cat, :title, :desc, :atype, :prio, :impact, :meta::jsonb)
                       RETURNING id, category, title, priority, impact_score, created_at"""
                ),
                {
                    "uid": user_id,
                    "cat": action.get("category", "other"),
                    "title": action.get("title", ""),
                    "desc": action.get("description", ""),
                    "atype": action.get("action_type", "other"),
                    "prio": action.get("rank", 1),
                    "impact": action.get("impact_score", 5.0),
                    "meta": json.dumps(action.get("metadata", {})),
                },
            )
        ).mappings().first()
        inserted.append({
            "id": str(row["id"]),
            "category": row["category"],
            "title": row["title"],
            "priority": row["priority"],
            "impact_score": float(row["impact_score"]) if row["impact_score"] is not None else None,
            "created_at": row["created_at"].isoformat(),
        })

    await db.commit()
    return {"success": True, "data": inserted}
