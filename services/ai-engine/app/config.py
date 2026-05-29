from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str
    redis_url: str = "redis://localhost:6379"
    gemini_api_key: str
    gemini_model: str = "gemini-2.0-flash"
    log_level: str = "info"
    free_tier_monthly_ai_limit: int = 10

    class Config:
        env_file = ".env"


settings = Settings()
