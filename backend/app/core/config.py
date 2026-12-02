from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """App settings, read from environment variables or backend/.env.

    Every value has a local-development default, so the API starts with no
    .env file at all. Add real values (see .env.example) to use Supabase,
    Qdrant Cloud and Groq.
    """

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        extra="ignore",
    )

    APP_NAME: str = "OmniMemory"
    DEBUG: bool = False

    SECRET_KEY: str = "dev-only-change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    # Local SQLite by default; set to your Supabase Postgres URL to use it.
    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'omnimemory.db').as_posix()}"

    # Optional: chat, summaries and document analysis need a Groq key.
    GROQ_API_KEY: str = ""
    # Groq retires models from time to time; set these in .env/Render if one stops working.
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    # Empty = pick an image-capable model automatically from what Groq offers.
    GROQ_VISION_MODEL: str = ""

    # Empty QDRANT_URL means an embedded, on-disk vector store (QDRANT_LOCAL_PATH).
    QDRANT_URL: str = ""
    QDRANT_API_KEY: str = ""
    QDRANT_COLLECTION: str = "omni_memory"
    QDRANT_LOCAL_PATH: str = str(BACKEND_DIR / "qdrant_data")

    # Comma separated list of extra allowed browser origins.
    CORS_ORIGINS: str = ""


settings = Settings()
