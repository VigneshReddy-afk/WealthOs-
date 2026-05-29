import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .config import settings
from .routers import chat, recommendations, roadmap

logging.basicConfig(
    level=settings.log_level.upper(),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)

app = FastAPI(title="WealthOS AI Engine", version="0.1.0", docs_url="/docs")

app.include_router(roadmap.router)
app.include_router(chat.router)
app.include_router(recommendations.router)


@app.get("/health")
async def health():
    return {"success": True, "data": {"status": "ok", "service": "ai-engine"}}


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logging.error("Unhandled exception on %s: %s", request.url, exc, exc_info=True)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {"code": "INTERNAL_ERROR", "message": "An internal error occurred"},
        },
    )
