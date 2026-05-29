import json
import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..dependencies import get_user_id
from ..services.context_builder import FinancialContextBuilder
from ..services.roadmap_generator import RoadmapGenerator

log = logging.getLogger(__name__)
router = APIRouter()


@router.get("/v1/roadmap")
async def get_roadmap(
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    row = (
        await db.execute(
            text(
                """SELECT id, version, generated_at, valid_until, roadmap_data, summary
                   FROM wealth_roadmaps
                   WHERE user_id = :uid AND is_active = TRUE
                   ORDER BY generated_at DESC LIMIT 1"""
            ),
            {"uid": user_id},
        )
    ).mappings().first()

    if not row:
        raise HTTPException(
            status_code=404,
            detail="No roadmap found. Call POST /v1/roadmap/generate to create one.",
        )

    return {
        "success": True,
        "data": {
            "id": str(row["id"]),
            "version": row["version"],
            "generated_at": row["generated_at"].isoformat(),
            "valid_until": row["valid_until"].isoformat() if row["valid_until"] else None,
            "summary": row["summary"],
            "roadmap": row["roadmap_data"],
        },
    }


@router.post("/v1/roadmap/generate", status_code=201)
async def generate_roadmap(
    response: Response,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    # Build user financial context
    try:
        ctx = await FinancialContextBuilder(db).build_user_context(user_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # Call Gemini
    try:
        roadmap_data = await RoadmapGenerator().generate(ctx)
    except (json.JSONDecodeError, KeyError, IndexError) as exc:
        log.error("Failed to parse AI response: %s", exc)
        raise HTTPException(status_code=502, detail="AI returned an unexpected response format.")
    except Exception as exc:
        log.error("Gemini API error during roadmap generation: %s", exc)
        response.headers["Retry-After"] = "60"
        raise HTTPException(status_code=503, detail="AI service temporarily unavailable. Please retry.")

    summary = roadmap_data.get("summary", "")
    valid_until = datetime.now(timezone.utc) + timedelta(days=7)

    # Atomically replace roadmap + recommendations in one transaction
    await db.execute(
        text("UPDATE wealth_roadmaps SET is_active = FALSE WHERE user_id = :uid"),
        {"uid": user_id},
    )

    ver_result = await db.execute(
        text("SELECT COALESCE(MAX(version), 0) + 1 AS next_v FROM wealth_roadmaps WHERE user_id = :uid"),
        {"uid": user_id},
    )
    next_version = ver_result.scalar()

    ins = await db.execute(
        text(
            """INSERT INTO wealth_roadmaps (user_id, version, roadmap_data, summary, valid_until, is_active)
               VALUES (:uid, :ver, :data::jsonb, :summary, :valid_until, TRUE)
               RETURNING id, generated_at"""
        ),
        {
            "uid": user_id,
            "ver": next_version,
            "data": json.dumps(roadmap_data),
            "summary": summary,
            "valid_until": valid_until,
        },
    )
    new_row = ins.mappings().first()

    # Replace undismissed/incomplete recommendations with fresh ones
    await db.execute(
        text(
            "DELETE FROM recommendations WHERE user_id = :uid AND is_dismissed = FALSE AND is_completed = FALSE"
        ),
        {"uid": user_id},
    )
    for action in roadmap_data.get("priority_actions", [])[:10]:
        await db.execute(
            text(
                """INSERT INTO recommendations
                       (user_id, category, title, description, action_type, priority, impact_score, metadata)
                   VALUES (:uid, :cat, :title, :desc, :atype, :prio, :impact, :meta::jsonb)"""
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

    await db.commit()

    return {
        "success": True,
        "data": {
            "id": str(new_row["id"]),
            "version": next_version,
            "generated_at": new_row["generated_at"].isoformat(),
            "valid_until": valid_until.isoformat(),
            "summary": summary,
            "roadmap": roadmap_data,
        },
    }
