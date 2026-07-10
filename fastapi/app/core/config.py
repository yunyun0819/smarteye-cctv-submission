import re
from pathlib import Path
from urllib.parse import quote_plus

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    APP_NAME: str = "SmartEye AI Server"
    ENV: str = "development"

    HOST: str = "0.0.0.0"
    PORT: int = 8000

    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:5176",
    ]

    SPRINGBOOT_BASE_URL: str = "http://localhost:8080"

    # springboot/.env와 동일한 값: DB_HOST에는 host/port/db가 포함된 JDBC URL 문자열이 그대로 들어있다.
    DB_HOST: str = "jdbc:mysql://localhost:3306/team3_db"
    DB_USER: str = "root"
    DB_PASS: str = ""

    MODELS_DIR: Path = Path(__file__).resolve().parents[2] / "models"
    KNOWLEDGE_DIR: Path = Path(__file__).resolve().parents[2] / "knowledge"
    RECONCILE_INTERVAL_SEC: float = 7.0
    INFERENCE_THREAD_POOL_SIZE: int = 16
    DB_POOL_SIZE: int = 8
    DB_MAX_OVERFLOW: int = 8

    EVENT_CALLBACK_TIMEOUT_SEC: float = 5.0
    FFMPEG_TIMEOUT_SEC: float = 6.0

    # Q&A 답변 보조 - Gemini API 옵션 (로컬 Qwen 모델의 대안, 답변 화면에서 소스 선택) — 다른 시크릿처럼 GitHub Secrets → CI/CD → .env로 주입
    GOOGLE_API_KEY: str = ""

    @property
    def sqlalchemy_url(self) -> str:
        match = re.match(r"jdbc:mysql://([^:/]+):(\d+)/([^?]+)", self.DB_HOST)
        if not match:
            raise ValueError(f"DB_HOST가 예상한 JDBC URL 형식이 아닙니다: {self.DB_HOST!r}")
        host, port, db = match.group(1), match.group(2), match.group(3)
        return (
            f"mysql+pymysql://{quote_plus(self.DB_USER)}:{quote_plus(self.DB_PASS)}"
            f"@{host}:{port}/{db}?charset=utf8mb4"
        )


settings = Settings()
