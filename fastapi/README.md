# SmartEye AI Server (FastAPI)

react/springboot와 같은 레벨의 Python/FastAPI 서버. CCTV 비전 추론·이벤트 심각도 분류를 담당한다.

## 실행

```bash
python -m venv .venv
.venv\Scripts\activate      # Windows (실행 정책 오류 시: Set-ExecutionPolicy RemoteSigned -Scope CurrentUser)
# .venv\Scripts\python.exe로 명시 실행: activate가 적용 안 된 셸에서 실행돼도 항상 .venv를 사용하도록 보장
.venv\Scripts\python.exe -m pip install -r requirements.txt
# .env 파일을 프로젝트 루트에 준비 (DB, SPRINGBOOT_BASE_URL 등)

.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

## 구조

```
app/
  main.py              # FastAPI 앱 생성, 미들웨어, 라우터 등록
  core/config.py        # 환경변수 기반 설정 (pydantic-settings)
  api/
    router.py           # 개별 라우터 취합
    routes/
      health.py         # GET /health
      ai.py              # AI 추론 엔드포인트 (placeholder)
  schemas/               # pydantic 요청/응답 모델
  services/              # 모델 로딩, 추론 로직
```

- Swagger UI: http://localhost:8000/docs
- Spring Boot(springboot/) 쪽과는 HTTP로 연동 (`SPRINGBOOT_BASE_URL` 참고)
