"""
이벤트마다 partial_fit으로 심각도 모델을 갱신하는 온라인 학습기.

  - SGDRegressor      : squared_error
  - SGDRegressor-PA   : epsilon_insensitive + learning_rate=pa1

정답(label)은 요청의 labelRiskScore가 있으면 사용하고,
없으면 규칙 기반 위험 점수로 자동 학습한다.
"""

from __future__ import annotations

import logging
import threading
from pathlib import Path

import joblib
import numpy as np
from sklearn.linear_model import SGDRegressor

from app.core.config import settings
from app.eventlog.features import EVENT_TYPES, build_feature_vector
from app.eventlog.schemas import EventClassifyRequest
from app.eventlog.severity_rules import rule_risk_score

logger = logging.getLogger(__name__)

BOOTSTRAP_SAMPLES = 300

_MODEL_FILES: dict[str, tuple[str, str]] = {
    "SGDRegressor": ("online_sgd_regressor.joblib", "online_xgboost.joblib"),
    "SGDRegressor-PA": ("online_sgd_regressor_pa.joblib", "online_lightgbm.joblib"),
}


def _normalize_model_name(name: str | None) -> str:
    if not name:
        return "SGDRegressor"
    stripped = name.strip()
    if stripped in ("SGDRegressor", "SGDRegressor-PA"):
        return stripped
    lowered = stripped.lower()
    if lowered == "xgboost":
        return "SGDRegressor"
    if lowered == "lightgbm":
        return "SGDRegressor-PA"
    return "SGDRegressor"


def _confidence_from_score(score: float) -> float:
    return 0.75 + min(0.24, abs(score - 50) / 200)


def _resolve_label(req: EventClassifyRequest) -> float:
    if req.labelRiskScore is not None:
        return float(max(0, min(100, int(req.labelRiskScore))))
    risk, _ = rule_risk_score(req)
    return float(risk)


def _model_path(models_dir: Path, model_name: str) -> Path:
    new_name, legacy_name = _MODEL_FILES[model_name]
    new_path = models_dir / new_name
    if new_path.exists():
        return new_path
    legacy_path = models_dir / legacy_name
    if legacy_path.exists():
        return legacy_path
    return new_path


class _OnlineRegressor:
    def __init__(self, path: Path, save_path: Path, factory) -> None:
        self.path = path
        self.save_path = save_path
        self._factory = factory
        self._model = None
        self._fitted = False
        self._lock = threading.Lock()

    def _ensure_model(self) -> None:
        if self._model is not None:
            return
        load_path = self.path if self.path.exists() else self.save_path
        if load_path.exists():
            try:
                payload = joblib.load(load_path)
                self._model = payload["model"]
                self._fitted = bool(payload.get("fitted", True))
                logger.info("온라인 모델 로드: %s", load_path)
                if load_path != self.save_path:
                    logger.info("구 모델 파일 마이그레이션 예정: %s → %s", load_path, self.save_path)
                return
            except Exception as exc:
                logger.warning("온라인 모델 로드 실패(%s): %s", load_path, exc)
        self._model = self._factory()
        self._fitted = False

    def bootstrap(self, features: np.ndarray, labels: np.ndarray) -> None:
        with self._lock:
            self._ensure_model()
            if self._fitted:
                return
            self._model.partial_fit(features, labels)
            self._fitted = True
            self._save_unlocked()

    def predict_and_update(self, features: list[float], label: float) -> float:
        with self._lock:
            self._ensure_model()
            x = np.array([features], dtype=np.float32)

            if self._fitted:
                predicted = float(self._model.predict(x)[0])
            else:
                predicted = label

            self._model.partial_fit(x, [label])
            self._fitted = True
            self._save_unlocked()
            return predicted

    def _save_unlocked(self) -> None:
        self.save_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.save_path.with_suffix(".joblib.tmp")
        joblib.dump({"model": self._model, "fitted": self._fitted}, tmp)
        tmp.replace(self.save_path)


class OnlineLearner:
    def __init__(self, models_dir: Path) -> None:
        sgd_path = _model_path(models_dir, "SGDRegressor")
        pa_path = _model_path(models_dir, "SGDRegressor-PA")
        self._sgd = _OnlineRegressor(
            sgd_path,
            models_dir / "online_sgd_regressor.joblib",
            lambda: SGDRegressor(
                loss="squared_error",
                learning_rate="invscaling",
                eta0=0.05,
                random_state=42,
            ),
        )
        self._sgd_pa = _OnlineRegressor(
            pa_path,
            models_dir / "online_sgd_regressor_pa.joblib",
            lambda: SGDRegressor(
                loss="epsilon_insensitive",
                penalty=None,
                learning_rate="pa1",
                eta0=1.0,
                random_state=42,
            ),
        )
        self._bootstrap_lock = threading.Lock()
        self._bootstrapped = False

    def _generate_bootstrap_data(self) -> tuple[np.ndarray, np.ndarray]:
        rng = np.random.default_rng(42)
        xs: list[list[float]] = []
        ys: list[float] = []
        for _ in range(BOOTSTRAP_SAMPLES):
            event_type = str(rng.choice(EVENT_TYPES))
            hour = int(rng.integers(0, 24))
            frequency = int(rng.integers(0, 8))
            blacklist = "Y" if rng.random() < 0.08 else "N"
            req = EventClassifyRequest(
                eventType=event_type,
                hour=hour,
                frequency1h=frequency,
                model="SGDRegressor",
                isBlacklist=blacklist,
            )
            xs.append(build_feature_vector(req))
            risk, _ = rule_risk_score(req)
            ys.append(float(risk))
        return np.array(xs, dtype=np.float32), np.array(ys, dtype=np.float32)

    def bootstrap_if_needed(self) -> None:
        with self._bootstrap_lock:
            if self._bootstrapped:
                return
            self._sgd._ensure_model()
            self._sgd_pa._ensure_model()
            if self._sgd._fitted and self._sgd_pa._fitted:
                self._bootstrapped = True
                return

            features, labels = self._generate_bootstrap_data()
            if not self._sgd._fitted:
                self._sgd.bootstrap(features, labels)
            if not self._sgd_pa._fitted:
                self._sgd_pa.bootstrap(features, labels)
            self._bootstrapped = True
            logger.info("온라인 심각도 모델 부트스트랩 완료 (%d건)", BOOTSTRAP_SAMPLES)

    def predict_and_learn(self, req: EventClassifyRequest, model_name: str) -> tuple[int, float, str]:
        self.bootstrap_if_needed()
        features = build_feature_vector(req)
        label = _resolve_label(req)

        resolved = _normalize_model_name(model_name)
        regressor = self._sgd_pa if resolved == "SGDRegressor-PA" else self._sgd
        score = regressor.predict_and_update(features, label)

        risk = int(max(0, min(100, round(score))))
        return risk, _confidence_from_score(score), resolved


_learner: OnlineLearner | None = None
_learner_lock = threading.Lock()


def _get_learner() -> OnlineLearner:
    global _learner
    with _learner_lock:
        if _learner is None:
            _learner = OnlineLearner(settings.MODELS_DIR)
        return _learner


def predict_risk_score(req: EventClassifyRequest, model_name: str) -> tuple[int, float, str]:
    return _get_learner().predict_and_learn(req, model_name)
