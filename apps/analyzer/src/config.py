"""
Configuration management for Analyzer service
"""

from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    """Application settings"""

    # Database - accepts direct DATABASE_URL (Supabase style)
    database_url: str = "postgresql://postgres:postgres@localhost:5432/postgres"

    # Supabase configuration (for storage access)
    supabase_url: Optional[str] = None
    supabase_service_role_key: Optional[str] = None

    # API
    api_key: str = "dev-api-key"
    port: int = 8000

    class Config:
        env_file = ".env"
        case_sensitive = False


settings = Settings()
