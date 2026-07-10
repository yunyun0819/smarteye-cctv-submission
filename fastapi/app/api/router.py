from fastapi import APIRouter

from app.api.routes import ai, cameras, eventlog, fall_detection, health, qna_assist, status

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(status.router)
api_router.include_router(ai.router)
api_router.include_router(cameras.router)
api_router.include_router(eventlog.router)
api_router.include_router(fall_detection.router)
api_router.include_router(qna_assist.router)
