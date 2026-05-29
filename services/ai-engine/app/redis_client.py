from redis.asyncio import Redis

from .config import settings

# Shared connection pool — one instance for the entire process
redis = Redis.from_url(settings.redis_url, decode_responses=True)
