import os
from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    PROJECT_NAME: str = "DocuMind AI"
    
    # Supabase credentials (optional for Mock Mode)
    SUPABASE_URL: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    
    # Gemini API Key (needed for AI functionality, will use dummy mocks if missing)
    GEMINI_API_KEY: Optional[str] = None
    
    # Force use of local mock database (SQLite + local files)
    USE_LOCAL_MOCK: bool = False
    
    # Local Auth configurations
    JWT_SECRET: str = "documind-super-secret-key-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    
    # Storage directories (when running in Local Mock Mode)
    LOCAL_STORAGE_DIR: str = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "storage")
    
    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()

# Auto-detect if we should run in local mock mode
if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
    settings.USE_LOCAL_MOCK = True
    print("[DocuMind] Missing Supabase configuration. Running in LOCAL MOCK DATABASE MODE.")
else:
    print("[DocuMind] Supabase configuration detected. Running in LIVE DATABASE MODE.")

if not settings.GEMINI_API_KEY:
    print("[DocuMind] WARNING: Missing GEMINI_API_KEY. AI calls will be simulated using mock responses.")

# Ensure local storage directory exists
os.makedirs(settings.LOCAL_STORAGE_DIR, exist_ok=True)
