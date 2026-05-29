import json
import logging
from datetime import datetime, timezone

import google.generativeai as genai
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..database import get_db
from ..dependencies import get_redis, get_user_id
from ..services.context_builder import FinancialContextBuilder

log = logging.getLogger(__name__)
router = APIRouter()


class CreateSessionRequest(BaseModel):
    title: str | None = None
    context_type: str = "general"


class SendMessageRequest(BaseModel):
    message: str


@router.post("/v1/chat/sessions", status_code=201)
async def create_session(
    req: CreateSessionRequest,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    row = (
        await db.execute(
            text(
                """INSERT INTO ai_chat_sessions (user_id, title, context_type)
                   VALUES (:uid, :title, :ctx)
                   RETURNING id, title, context_type, created_at"""
            ),
            {"uid": user_id, "title": req.title, "ctx": req.context_type},
        )
    ).mappings().first()
    await db.commit()

    return {
        "success": True,
        "data": {
            "id": str(row["id"]),
            "title": row["title"],
            "context_type": row["context_type"],
            "created_at": row["created_at"].isoformat(),
            "messages": [],
        },
    }


@router.get("/v1/chat/sessions")
async def list_sessions(
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            text(
                """SELECT id, title, context_type, created_at, last_message_at
                   FROM ai_chat_sessions WHERE user_id = :uid
                   ORDER BY COALESCE(last_message_at, created_at) DESC
                   LIMIT 20"""
            ),
            {"uid": user_id},
        )
    ).mappings().all()

    return {
        "success": True,
        "data": [
            {
                "id": str(r["id"]),
                "title": r["title"],
                "context_type": r["context_type"],
                "created_at": r["created_at"].isoformat(),
                "last_message_at": r["last_message_at"].isoformat() if r["last_message_at"] else None,
            }
            for r in rows
        ],
    }


@router.get("/v1/chat/sessions/{session_id}")
async def get_session(
    session_id: str,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
):
    sess = (
        await db.execute(
            text(
                "SELECT id, title, context_type, created_at FROM ai_chat_sessions WHERE id = :sid AND user_id = :uid"
            ),
            {"sid": session_id, "uid": user_id},
        )
    ).mappings().first()

    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    msgs = (
        await db.execute(
            text(
                "SELECT role, content, created_at FROM ai_chat_messages WHERE session_id = :sid ORDER BY created_at ASC"
            ),
            {"sid": session_id},
        )
    ).mappings().all()

    return {
        "success": True,
        "data": {
            "id": str(sess["id"]),
            "title": sess["title"],
            "context_type": sess["context_type"],
            "created_at": sess["created_at"].isoformat(),
            "messages": [
                {"role": m["role"], "content": m["content"], "created_at": m["created_at"].isoformat()}
                for m in msgs
            ],
        },
    }


@router.post("/v1/chat/sessions/{session_id}/messages")
async def send_message(
    session_id: str,
    req: SendMessageRequest,
    response: Response,
    user_id: str = Depends(get_user_id),
    db: AsyncSession = Depends(get_db),
    redis: Redis = Depends(get_redis),
):
    # Ownership check
    sess = (
        await db.execute(
            text("SELECT id FROM ai_chat_sessions WHERE id = :sid AND user_id = :uid"),
            {"sid": session_id, "uid": user_id},
        )
    ).mappings().first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    # Rate limit check (free tier: 10 messages / calendar month)
    now = datetime.now(timezone.utc)
    rate_key = f"ai_msg_count:{user_id}:{now.year}:{now.month:02d}"
    count_raw = await redis.get(rate_key)
    count = int(count_raw) if count_raw else 0
    limit = settings.free_tier_monthly_ai_limit

    if count >= limit:
        raise HTTPException(
            status_code=429,
            detail=f"Monthly AI message limit ({limit}) reached. Upgrade for unlimited access.",
            headers={"X-AI-Limit": str(limit), "X-AI-Used": str(count)},
        )

    # Conversation history (last 20 messages, oldest first)
    hist = (
        await db.execute(
            text(
                """SELECT role, content FROM ai_chat_messages
                   WHERE session_id = :sid ORDER BY created_at DESC LIMIT 20"""
            ),
            {"sid": session_id},
        )
    ).mappings().all()
    history = [{"role": r["role"], "content": r["content"]} for r in reversed(hist)]

    # Build user financial context (best-effort — chat still works if profile is missing)
    try:
        ctx = await FinancialContextBuilder(db).build_user_context(user_id)
        ctx_json = json.dumps(ctx, indent=2)
    except ValueError:
        ctx_json = "{}"

    system_prompt = (
        "You are WealthOS AI advisor for this specific user.\n\n"
        f"THEIR FINANCIAL PROFILE:\n{ctx_json}\n\n"
        "You have full access to their financial data. Give specific advice based on THEIR actual numbers.\n"
        "Never say \"I don't have access to your data\" — you do.\n"
        "Keep responses concise (under 200 words unless a complex calculation is needed).\n"
        "Always end with one clear next action they can take today."
    )

    messages = history + [{"role": "user", "content": req.message}]

    # Call Gemini
    try:
        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel(
            model_name=settings.gemini_model,
            system_instruction=system_prompt,
            generation_config=genai.GenerationConfig(max_output_tokens=1000),
        )
        # Convert to Gemini content format: role must be "user" or "model"
        gemini_history = [
            {"role": "model" if m["role"] == "assistant" else "user", "parts": [m["content"]]}
            for m in history
        ]
        chat = model.start_chat(history=gemini_history)
        ai_resp = await chat.send_message_async(req.message)
        ai_text = ai_resp.text
    except Exception as exc:
        log.error("Gemini API error during chat: %s", exc)
        response.headers["Retry-After"] = "60"
        raise HTTPException(status_code=503, detail="AI service temporarily unavailable.")

    # Persist both messages and update session timestamp
    await db.execute(
        text("INSERT INTO ai_chat_messages (session_id, role, content) VALUES (:sid, 'user', :content)"),
        {"sid": session_id, "content": req.message},
    )
    await db.execute(
        text("INSERT INTO ai_chat_messages (session_id, role, content) VALUES (:sid, 'assistant', :content)"),
        {"sid": session_id, "content": ai_text},
    )
    await db.execute(
        text("UPDATE ai_chat_sessions SET last_message_at = NOW() WHERE id = :sid"),
        {"sid": session_id},
    )
    await db.commit()

    # Increment rate-limit counter (expire after ~32 days so it covers month boundaries)
    await redis.incr(rate_key)
    await redis.expire(rate_key, 32 * 24 * 3600)

    return {
        "success": True,
        "data": {
            "message": ai_text,
            "ai_messages_used": count + 1,
            "ai_messages_limit": limit,
        },
    }
