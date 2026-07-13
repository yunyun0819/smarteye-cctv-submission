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

- `.env`의 `DB_HOST`는 팀 공유 DB(운영과 동일)라서, 여러 인스턴스(로컬 여러 명 + 배포 서버)가 같은 카메라 목록을 본다. 이를 위한 안전장치:
  - `RECONCILER_ENABLED` 미설정 시 `ENV=development`면 카메라 러너 자체를 시작하지 않는다(기본 안전). 로컬에서 카메라 기능을 테스트하려면 `.env`에 `RECONCILER_ENABLED=true` 추가.
  - 켜더라도 러너를 실제로 시작하기 전에 RTSP host:port로 짧은 TCP 연결을 시도해, 이 컴퓨터에서 물리적으로 접근 불가한 카메라(다른 팀원 네트워크의 카메라 등)는 자동으로 건너뛴다 — 테스트 계정을 여러 명이 공유(`u_id` 동일)해도 문제없이 동작한다. 타임아웃은 `RTSP_REACHABILITY_TIMEOUT_SEC`(기본 1.5초).
  - 계정을 분리해서 쓰는 경우에만 `RECONCILE_USER_ID=<본인 로그인 계정>`으로 추가 필터링 가능.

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
