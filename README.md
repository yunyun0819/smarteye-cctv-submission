# SmartEye CCTV

AI 기반 통합 CCTV 관제 플랫폼. 프론트엔드, 백엔드, 비전 AI 서버 3개 서비스로 구성되어 있습니다.

## 아키텍처

```
┌───────────┐     HTTP     ┌────────────────┐     HTTP     ┌───────────────┐
│  react    │ ───────────▶ │   springboot   │ ───────────▶ │    fastapi    │
│ (Vite/React)│             │ (Spring Boot)  │             │ (Vision AI)   │
└───────────┘              └────────────────┘             └───────────────┘
                                    │                              │
                                    └──────────────┬───────────────┘
                                                    ▼
                                                  MySQL
```

- **react** — 관제 대시보드, 실시간 CCTV 모니터링, AI 분석 결과 조회, 차량/출입 관리 UI
- **springboot** — 인증/CRUD, 이벤트 파이프라인, 프론트엔드-비전AI 사이 중계
- **fastapi** — RTSP 스트림 수신, ONNX 기반 실시간 추론(차량/얼굴/화재/마스크 등), 이벤트 심각도 분류

## 폴더 구조

```
react/       # 프론트엔드 (Vite + React 19)
springboot/  # 백엔드 API 서버 (Spring Boot)
fastapi/     # 비전 AI 추론 서버 (Python)
```

각 폴더의 README를 참고해 개별 실행 방법을 확인하세요.

## 실행 준비

세 서비스 모두 `.env.example`을 `.env`로 복사한 뒤 값을 채워 넣어야 합니다.

```
react/.env.example       -> react/.env.development / react/.env.production
springboot/.env.example  -> springboot/.env
fastapi/.env.example     -> fastapi/.env
```

`react`는 `VITE_USE_MOCK=true`로 두면 백엔드 없이 목업 데이터만으로 UI를 확인할 수 있습니다.

## AI 비전 서버 모델

`fastapi/models/`에 사전 학습된 ONNX/joblib 모델 파일이 포함되어 있어 별도 다운로드 없이 바로 추론 서버를 실행할 수 있습니다(얼굴 인식, 화재 감지, 차량/번호판, 마스크 착용 감지 등).
