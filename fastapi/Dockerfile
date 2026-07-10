# 1. 파이썬 최신 안정 버전을 베이스 이미지로 사용
FROM python:3.11-slim

# 2. 컨테이너 내부 작업 디렉토리 설정
WORKDIR /app

# 3. 리눅스 필수 패키지 설치
#    - ffmpeg: 멀티미디어/CCTV 스트리밍 및 영상 처리용
#    - curl: Q&A 답변 보조용 GGUF 모델을 Hugging Face에서 내려받기 위함
#    - build-essential, cmake: 사전 빌드 wheel 실패 시 소스 빌드 폴백(Fallback) 방어용
#    - fonts-nanum: app/vision/annotate.py가 검출 스냅샷에 한글 라벨을 그릴 때 사용
#      (설치 안 하면 한글 미지원 기본 폰트로 폴백되어 라벨이 깨져 보임)
#    - tzdata: 컨테이너 내부 시간대를 호스트(KST)와 동일하게 맞추기 위함
ENV TZ=Asia/Seoul
RUN apt-get update && apt-get install -y --no-install-recommends \
        ffmpeg \
        curl \
        build-essential \
        cmake \
        fonts-nanum \
        tzdata \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone \
    && rm -rf /var/lib/apt/lists/*

# 4. 종속성 파일 복사 및 pip 업데이트
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip setuptools wheel scikit-build-core

# 5. 핵심: CPU 전용 사전 컴파일된 wheel 인덱스를 사용하여 llama-cpp-python을 먼저 신속하게 설치
#    이렇게 하면 컴파일 과정을 건너뛰어 도커 빌드 속도가 몇 십 배 빨라집니다.
RUN pip install --no-cache-dir --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu llama-cpp-python

# 5-1. ultralytics가 요구하는 torch/torchvision을 CPU 전용 wheel로 먼저 고정 설치
#      (지정하지 않으면 CUDA 포함 wheel이 받아져 이미지 용량이 GB 단위로 불어나
#       배포 서버(OCI E2.1.Micro)에서 docker pull이 시간 초과되는 원인이 됨)
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu

# 6. 나머지 requirements.txt 패키지 설치
#    (앞에서 llama-cpp-python, torch가 이미 설치되었으므로 이 단계에서는 스킵/캐시 처리되어 안전합니다)
RUN pip install --no-cache-dir -r requirements.txt

# 7. 전체 프로젝트 소스 코드 복사
COPY . .

# 8. Q&A 답변 보조용 GGUF 모델(약 490MB) 다운로드
#    용량 문제로 git에는 커밋하지 않고(.gitignore/.dockerignore 참고) 빌드 시 Hugging Face 공식 저장소에서 받는다.
#    파일명은 app/qna_assist/llm.py의 MODEL_FILENAME과 반드시 일치해야 한다.
RUN mkdir -p models && \
    curl -fL --retry 3 -o models/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf \
        https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf

# 9. 서비스 포트 설정 (FastAPI 기본 포트 8000)
EXPOSE 8000

# 10. 컨테이너 시작 시 실행될 명령어 설정
ENTRYPOINT ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
