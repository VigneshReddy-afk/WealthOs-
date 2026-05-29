from fastapi import Header, HTTPException

from .redis_client import redis as _redis


async def get_user_id(x_user_id: str = Header(default=None)) -> str:
    if not x_user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    return x_user_id


async def get_redis():
    return _redis
