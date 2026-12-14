"""Minimal native OpenVINO CPU inference for the exported one-class YOLO11n IR."""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import openvino as ov
from PIL import Image


@dataclass(frozen=True)
class LetterboxTransform:
    original_width: int
    original_height: int
    scale: float
    pad_left: int
    pad_top: int
    input_width: int
    input_height: int


def _as_rgb_array(image: str | Path | Image.Image | np.ndarray) -> np.ndarray:
    if isinstance(image, (str, Path)):
        path = Path(image).expanduser()
        if not path.is_file():
            raise FileNotFoundError(f"Input image not found: {path}")
        with Image.open(path) as opened:
            return np.array(opened.convert("RGB"), dtype=np.uint8, copy=True)
    if isinstance(image, Image.Image):
        return np.array(image.convert("RGB"), dtype=np.uint8, copy=True)
    if not isinstance(image, np.ndarray):
        raise TypeError("Image input must be a path, PIL image, or uint8 RGB NumPy array")
    if image.ndim != 3 or image.shape[2] != 3 or image.shape[0] <= 0 or image.shape[1] <= 0:
        raise ValueError("NumPy image must have shape HxWx3 (RGB)")
    if image.dtype != np.uint8:
        raise TypeError("NumPy image input must use uint8 RGB pixels")
    return np.ascontiguousarray(image)


def preprocess_rgb(image: str | Path | Image.Image | np.ndarray, input_height: int = 640, input_width: int = 640) -> tuple[np.ndarray, LetterboxTransform]:
    """RGB HWC pixels to normalized FP32 NCHW with centered 114-padding."""
    if input_height <= 0 or input_width <= 0:
        raise ValueError("Input dimensions must be positive")
    rgb = _as_rgb_array(image)
    original_height, original_width = rgb.shape[:2]
    if original_height <= 0 or original_width <= 0:
        raise ValueError("Image dimensions must be positive")
    scale = min(input_width / original_width, input_height / original_height)
    resized_width = max(1, int(round(original_width * scale)))
    resized_height = max(1, int(round(original_height * scale)))
    pad_left = int(round((input_width - resized_width) / 2 - 0.1))
    pad_top = int(round((input_height - resized_height) / 2 - 0.1))
    if (resized_width, resized_height) != (original_width, original_height):
        resized = np.asarray(Image.fromarray(rgb).resize((resized_width, resized_height), Image.Resampling.BILINEAR), dtype=np.uint8)
    else:
        resized = rgb
    canvas = np.full((input_height, input_width, 3), 114, dtype=np.uint8)
    canvas[pad_top:pad_top + resized_height, pad_left:pad_left + resized_width] = resized
    tensor = np.ascontiguousarray(canvas.transpose(2, 0, 1)[None], dtype=np.float32) / np.float32(255.0)
    transform = LetterboxTransform(original_width, original_height, scale, pad_left, pad_top, input_width, input_height)
    return tensor, transform


def class_aware_nms(boxes: np.ndarray, scores: np.ndarray, class_ids: np.ndarray, iou_threshold: float = 0.5, max_detections: int = 300) -> list[int]:
    boxes = np.asarray(boxes, dtype=np.float32)
    scores = np.asarray(scores, dtype=np.float32)
    class_ids = np.asarray(class_ids, dtype=np.int64)
    if boxes.ndim != 2 or boxes.shape[1] != 4 or scores.ndim != 1 or class_ids.ndim != 1 or len(boxes) != len(scores) or len(scores) != len(class_ids):
        raise ValueError("NMS expects boxes Nx4, scores N, and class_ids N")
    if not 0 <= iou_threshold <= 1 or max_detections <= 0:
        raise ValueError("Invalid NMS threshold or maximum detection count")
    if not np.isfinite(boxes).all() or not np.isfinite(scores).all() or np.any(scores < 0) or np.any(scores > 1) or np.any(class_ids < 0):
        raise ValueError("NMS boxes, confidence scores and class IDs must be finite and in range")
    if np.any(boxes[:, 2] < boxes[:, 0]) or np.any(boxes[:, 3] < boxes[:, 1]):
        raise ValueError("NMS xyxy boxes must have non-negative width and height")

    keep: list[int] = []
    for class_id in np.unique(class_ids):
        pending = np.flatnonzero(class_ids == class_id)
        pending = pending[np.argsort(scores[pending])[::-1]]
        while len(pending) and len(keep) < max_detections:
            selected = int(pending[0])
            keep.append(selected)
            remaining = pending[1:]
            if not len(remaining):
                break
            left_top = np.maximum(boxes[selected, :2], boxes[remaining, :2])
            right_bottom = np.minimum(boxes[selected, 2:], boxes[remaining, 2:])
            intersection_size = np.maximum(0.0, right_bottom - left_top)
            intersection = intersection_size[:, 0] * intersection_size[:, 1]
            selected_area = np.prod(np.maximum(0.0, boxes[selected, 2:] - boxes[selected, :2]))
            remaining_area = np.prod(np.maximum(0.0, boxes[remaining, 2:] - boxes[remaining, :2]), axis=1)
            union = selected_area + remaining_area - intersection
            iou = np.divide(intersection, union, out=np.zeros_like(intersection), where=union > 0)
            pending = remaining[iou <= iou_threshold]
    return sorted(keep, key=lambda index: float(scores[index]), reverse=True)[:max_detections]


def decode_yolo_output(output: np.ndarray, num_classes: int, confidence_threshold: float = 0.25, iou_threshold: float = 0.5, max_detections: int = 300) -> list[dict[str, Any]]:
    """Decode raw YOLO xywh + class-score output in either NCHW- or NHWC-like layout."""
    if num_classes <= 0 or not 0 <= confidence_threshold <= 1 or not 0 <= iou_threshold <= 1 or max_detections <= 0:
        raise ValueError("Invalid class count, confidence/IoU threshold, or maximum detection count")
    tensor = np.asarray(output, dtype=np.float32)
    if tensor.ndim == 3:
        if tensor.shape[0] != 1:
            raise ValueError(f"Only batch size 1 is supported, received output shape {tensor.shape}")
        tensor = tensor[0]
    if tensor.ndim != 2:
        raise ValueError(f"Expected a rank-2 raw YOLO output after batch removal, received {tensor.shape}")
    expected_channels = 4 + num_classes
    if tensor.shape[0] == expected_channels:
        candidates = tensor.T
        layout = "channels_first"
    elif tensor.shape[1] == expected_channels:
        candidates = tensor
        layout = "channels_last"
    else:
        raise ValueError(f"Unsupported output shape {tensor.shape}: expected one axis to have {expected_channels} fields (xywh + classes)")
    if not np.isfinite(candidates).all():
        raise ValueError("Model output contains non-finite values")

    class_scores = candidates[:, 4:]
    class_ids = np.argmax(class_scores, axis=1).astype(np.int64)
    scores = class_scores[np.arange(len(class_scores)), class_ids]
    selected = scores >= confidence_threshold
    candidates, scores, class_ids = candidates[selected], scores[selected], class_ids[selected]
    if not len(candidates):
        return []
    center_x, center_y, widths, heights = (candidates[:, index] for index in range(4))
    boxes = np.column_stack((center_x - widths / 2, center_y - heights / 2, center_x + widths / 2, center_y + heights / 2)).astype(np.float32)
    valid = np.isfinite(boxes).all(axis=1) & (widths > 0) & (heights > 0)
    boxes, scores, class_ids = boxes[valid], scores[valid], class_ids[valid]
    if not len(boxes):
        return []
    keep = class_aware_nms(boxes, scores, class_ids, iou_threshold, max_detections)
    return [{"class_id": int(class_ids[index]), "confidence": float(scores[index]), "bbox_xyxy": [float(value) for value in boxes[index]], "output_layout": layout} for index in keep]


def restore_boxes(detections: list[dict[str, Any]], transform: LetterboxTransform) -> list[dict[str, Any]]:
    """Remove letterbox scale/padding and clip boxes to the source image bounds."""
    restored = []
    for detection in detections:
        x1, y1, x2, y2 = detection["bbox_xyxy"]
        x1 = float(np.clip((x1 - transform.pad_left) / transform.scale, 0, transform.original_width))
        x2 = float(np.clip((x2 - transform.pad_left) / transform.scale, 0, transform.original_width))
        y1 = float(np.clip((y1 - transform.pad_top) / transform.scale, 0, transform.original_height))
        y2 = float(np.clip((y2 - transform.pad_top) / transform.scale, 0, transform.original_height))
        if x2 <= x1 or y2 <= y1:
            continue
        restored.append({
            "class_id": detection["class_id"],
            "class_name": detection.get("class_name"),
            "confidence": detection["confidence"],
            "bbox_xyxy": [x1, y1, x2, y2],
        })
    return restored


class OpenVINODetector:
    """Reusable synchronous CPU detector; inputs are RGB pixels only."""

    def __init__(self, model_path: str | Path, performance_hint: str = "LATENCY"):
        path = Path(model_path).expanduser().resolve()
        if path.is_dir():
            candidates = sorted(path.glob("*.xml"))
            if len(candidates) != 1:
                raise FileNotFoundError(f"Expected one OpenVINO XML in {path}, found {len(candidates)}")
            path = candidates[0]
        if not path.is_file() or path.suffix.lower() != ".xml":
            raise FileNotFoundError(f"OpenVINO IR XML not found: {path}")
        weights = path.with_suffix(".bin")
        if not weights.is_file():
            raise FileNotFoundError(f"OpenVINO IR weights not found: {weights}")
        metadata_path = path.parent / "model_metadata.json"
        if not metadata_path.is_file():
            raise FileNotFoundError(f"Model contract metadata not found: {metadata_path}; re-export with export_openvino.py")
        self.xml_path = path
        self.metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        if self.metadata.get("export_status") != "complete":
            raise ValueError("OpenVINO export metadata is incomplete; refusing inference")
        if self.metadata.get("runtime_versions", {}).get("conversion", {}).get("expected") != "2024.6.0":
            raise ValueError("OpenVINO IR was not produced by the pinned conversion runtime")
        self.class_names = {int(key): str(value) for key, value in self.metadata["class_names"].items()}
        if not self.class_names or sorted(self.class_names) != list(range(len(self.class_names))):
            raise ValueError("Invalid class-name mapping in OpenVINO metadata")

        self.core = ov.Core()
        self.model = self.core.read_model(str(path))
        if len(self.model.inputs) != 1 or len(self.model.outputs) != 1:
            raise ValueError("Only a single-input, single-output YOLO IR is supported")
        self.input_port, self.output_port = self.model.input(0), self.model.output(0)
        self.input_shape = tuple(int(dim.get_length()) if dim.is_static else -1 for dim in self.input_port.partial_shape)
        self.output_shape = tuple(int(dim.get_length()) if dim.is_static else -1 for dim in self.output_port.partial_shape)
        expected_output_shape = tuple(self.metadata["outputs"][0]["shape"])
        if self.output_shape != expected_output_shape:
            raise ValueError(f"IR output shape {self.output_shape} disagrees with exported metadata {expected_output_shape}")
        if len(self.input_shape) != 4 or self.input_shape[0] != 1 or self.input_shape[1] != 3 or self.input_shape[2] <= 0 or self.input_shape[3] <= 0:
            raise ValueError(f"Expected static NCHW batch-one image input, got {self.input_shape}")
        if self.input_shape != tuple(self.metadata["conversion"]["input_shape"]):
            raise ValueError(f"IR input {self.input_shape} disagrees with export metadata")
        expected_fields = 4 + len(self.class_names)
        if len(self.output_shape) != 3 or self.output_shape[0] != 1 or expected_fields not in self.output_shape[1:]:
            raise ValueError(f"Unsupported raw YOLO output shape {self.output_shape}; expected batch, candidates, {expected_fields} fields")
        self.input_height, self.input_width = self.input_shape[2:]
        self.input_type = self.input_port.get_element_type().get_type_name()
        self.output_type = self.output_port.get_element_type().get_type_name()
        if self.input_type != "f32" or self.output_type != "f32":
            raise ValueError(f"Expected FP32 OpenVINO input/output, got {self.input_type}/{self.output_type}")

        config = {"PERFORMANCE_HINT": performance_hint}
        if performance_hint == "LATENCY":
            config["NUM_STREAMS"] = "1"
        start = time.perf_counter()
        self.compiled_model = self.core.compile_model(self.model, "CPU", config=config)
        self.compile_time_ms = (time.perf_counter() - start) * 1000
        try:
            self.actual_devices = list(self.compiled_model.get_property("EXECUTION_DEVICES"))
        except Exception:
            self.actual_devices = ["CPU (compile target)"]

    def infer_raw(self, tensor: np.ndarray) -> np.ndarray:
        expected = (1, 3, self.input_height, self.input_width)
        if not isinstance(tensor, np.ndarray) or tensor.shape != expected or tensor.dtype != np.float32 or not np.isfinite(tensor).all():
            raise ValueError(f"Inference tensor must be finite FP32 NCHW {expected}")
        return self._run_compiled(tensor)

    def _run_compiled(self, tensor: np.ndarray) -> np.ndarray:
        """Synchronous compiled-model call for the timed benchmark after input validation."""
        result = self.compiled_model({self.compiled_model.input(0): tensor})
        return np.asarray(result[self.compiled_model.output(0)])

    def predict(self, image: str | Path | Image.Image | np.ndarray, confidence_threshold: float = 0.25, iou_threshold: float = 0.5, max_detections: int = 300) -> list[dict[str, Any]]:
        tensor, transform = preprocess_rgb(image, self.input_height, self.input_width)
        raw = self.infer_raw(tensor)
        detections = decode_yolo_output(raw, len(self.class_names), confidence_threshold, iou_threshold, max_detections)
        named = [{**detection, "class_name": self.class_names[detection["class_id"]]} for detection in detections]
        return restore_boxes(named, transform)
