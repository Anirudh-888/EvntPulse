import os
from pydantic_settings import BaseSettings
from typing import List

def _get_default_database_url() -> str:
    env_url = os.getenv("DATABASE_URL")
    if env_url:
        return env_url
    if os.path.exists("/home"):
        try:
            os.makedirs("/home/data", exist_ok=True)
            return "sqlite:////home/data/evntpulse.db"
        except Exception:
            pass
    # Locate canonical evntpulse.db in backend or project root
    backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    backend_db = os.path.join(backend_dir, "evntpulse.db")
    root_db = os.path.join(os.path.dirname(backend_dir), "evntpulse.db")
    if os.path.exists(backend_db):
        return f"sqlite:///{backend_db}"
    if os.path.exists(root_db):
        return f"sqlite:///{root_db}"
    return f"sqlite:///{backend_db}"

class Settings(BaseSettings):
    PROJECT_NAME: str = "EvntPulse"
    API_V1_STR: str = "/api/v1"
    DATABASE_URL: str = _get_default_database_url()
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "evntpulse-super-secret-jwt-key-change-in-production-2026")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440")) # 24 hours
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*"
    ]

    class Config:
        case_sensitive = True

settings = Settings()
