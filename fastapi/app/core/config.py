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
    # 모든 인스턴스(개발자 로컬 다수 + 배포 서버)가 같은 공유 DB를 보고 있어,
    # 로컬에서 켜두면 서로 남의 카메라(다른 네트워크라 물리적으로 접근 불가)까지
    # 관리하려다 RTSP 연결이 반복 실패한다. 명시적으로 설정 안 하면 ENV=production일
    # 때만 켜지고 로컬(development)에서는 꺼진 채로 시작 — 카메라 기능을 실제로
    # 테스트할 때만 .env에 RECONCILER_ENABLED=true를 추가해 옵트인할 것.
    RECONCILER_ENABLED: bool | None = None
    # 계정을 분리해서 쓰는 경우에만 의미 있는 부가 필터(u_id 기준). 테스트 계정을
    # 여러 명이 공유(u_id 동일)하면 이건 아무 효과가 없으니 아래
    # RTSP_REACHABILITY_TIMEOUT_SEC 기반 자동 감지에 의존할 것.
    RECONCILE_USER_ID: str = ""
    # 계정 공유 등으로 소유자(u_id) 기준 구분이 불가능한 상황을 위한 자동 필터.
    # 러너를 띄우기 전에 RTSP host:port로 가벼운 TCP 연결을 시도해, 이 인스턴스가
    # 물리적으로 접근 불가한 카메라는 건드리지 않고 자동으로 건너뛴다.
    RTSP_REACHABILITY_TIMEOUT_SEC: float = 1.5
    INFERENCE_THREAD_POOL_SIZE: int = 16
    DB_POOL_SIZE: int = 8
    DB_MAX_OVERFLOW: int = 8

    EVENT_CALLBACK_TIMEOUT_SEC: float = 5.0
    FFMPEG_TIMEOUT_SEC: float = 6.0

    # Q&A 답변 보조 - Gemini API 옵션 (로컬 Qwen 모델의 대안, 답변 화면에서 소스 선택) — 다른 시크릿처럼 GitHub Secrets → CI/CD → .env로 주입
    GOOGLE_API_KEY: str = ""

    @property
    def reconciler_enabled(self) -> bool:
        if self.RECONCILER_ENABLED is not None:
            return self.RECONCILER_ENABLED
        return self.ENV != "development"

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
