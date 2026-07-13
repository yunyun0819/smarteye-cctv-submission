import asyncio
import logging
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.core.schema_ensure import ensure_schema
from app.manager.reconciler import ReconciliationManager
from app.qna_assist import llm as qna_llm
from app.qna_assist import retriever as qna_retriever
from app.services import face_enrollment
from app.vision.model_registry import init_registry

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout)  # 표준 출력을 명시하여 uvicorn 로그와 정렬
    ]
)

# Windows uvicorn --reload 환경에서 SelectorEventLoop가 선택되면
# asyncio.create_subprocess_exec(ffmpeg 프레임 캡처)가 NotImplementedError를 던진다.
# 서브프로세스를 지원하는 ProactorEventLoop를 명시적으로 강제한다.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())


@asynccontextmanager
async def lifespan(app: FastAPI):
    loop = asyncio.get_running_loop()
    loop.set_default_executor(ThreadPoolExecutor(max_workers=settings.INFERENCE_THREAD_POOL_SIZE))

    init_registry(settings.MODELS_DIR)
    await asyncio.to_thread(ensure_schema)

    qna_retriever.load_knowledge(settings.KNOWLEDGE_DIR)
    await asyncio.to_thread(qna_llm.load_model, settings.MODELS_DIR)

    manager = ReconciliationManager(settings.RECONCILE_INTERVAL_SEC) if settings.reconciler_enabled else None
    reconcile_task = asyncio.create_task(manager.run_forever()) if manager else None
    if manager is None:
        logging.getLogger(__name__).warning(
            "리컨사일러 비활성화 상태(ENV=%s, RECONCILER_ENABLED=%s) — 카메라 러너(ffmpeg 캡처)를 "
            "이 인스턴스에서 시작하지 않습니다. 카메라 기능을 테스트하려면 .env에 "
            "RECONCILER_ENABLED=true 를 추가하세요.",
            settings.ENV, settings.RECONCILER_ENABLED,
        )

    enrollment_stop = asyncio.Event()
    enrollment_task = asyncio.create_task(face_enrollment.run_forever(enrollment_stop))

    yield

    enrollment_stop.set()
    enrollment_task.cancel()
    tasks = [enrollment_task]
    if manager is not None:
        await manager.stop()
        reconcile_task.cancel()
        tasks.append(reconcile_task)
    for task in tasks:
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
