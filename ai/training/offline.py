"""Process-local offline guard for the existing training/evaluation entry points."""
from __future__ import annotations

from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
from unittest.mock import patch


def sha256(path: Path) -> str:
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def local_checkpoint(value: str | Path) -> Path:
    path = Path(value).expanduser().resolve()
    if path.suffix.lower() != ".pt" or not path.is_file():
        raise FileNotFoundError(f"Existing local .pt weights required (no downloads): {value}")
    return path


def require_yolo11n(model) -> None:
    architecture = model.model.yaml
    if (model.task != "detect" or architecture.get("scale") != "n"
            or "yolo11" not in str(architecture.get("yaml_file", "")).lower()):
        raise ValueError("Expected an existing compatible YOLO11n detection checkpoint")


@contextmanager
def offline_execution():
    """Deny network connections, dependency installation and service integrations.

    Must wrap the first Ultralytics import as well as all model operations.
    Only trusted local checkpoints are supported (PyTorch checkpoints use pickle).
    """
    def denied(*args, **kwargs):
        raise RuntimeError("Network access is disabled for offline training/evaluation")

    with patch.dict(os.environ, {"YOLO_OFFLINE": "true", "YOLO_AUTOINSTALL": "false",
                                 "WANDB_MODE": "disabled", "COMET_MODE": "DISABLED"}), \
            patch("socket.socket.connect", denied), patch("socket.socket.connect_ex", denied), \
            patch("socket.create_connection", denied), patch("socket.getaddrinfo", denied), \
            patch("socket.socket.sendto", denied):
        from ultralytics.utils import SETTINGS, USER_CONFIG_DIR
        # In-memory only: do not rewrite the operator's global settings file.
        for key in ("sync", "hub", "wandb", "clearml", "comet", "dvc", "mlflow",
                    "neptune", "raytune", "tensorboard"):
            dict.__setitem__(SETTINGS, key, False)
        from matplotlib import font_manager
        if not (USER_CONFIG_DIR / "Arial.ttf").is_file() and not any(
                "Arial.ttf" in font for font in font_manager.findSystemFonts()):
            raise FileNotFoundError("Ultralytics 8.3.0 requires an existing local Arial.ttf; no font download permitted")
        yield
