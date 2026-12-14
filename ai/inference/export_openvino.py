"""Export the trained YOLO11n checkpoint to static FP32 OpenVINO IR."""

from __future__ import annotations

import argparse
import gc
import hashlib
import json
import os
import shutil
import sys
import tempfile
from collections import Counter
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
EXPECTED_ULTRALYTICS = "8.3.0"
EXPECTED_OPENVINO = "2024.6.0"
TARGET_INFERENCE_OPENVINO = "2026.5.1"
INPUT_SHAPE = [1, 3, 640, 640]


def normalize_openvino_version(version: str) -> str:
    """Remove build suffixes while preserving the pinned semantic version check."""
    return version.split("-", 1)[0]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def port_shape(port) -> list[int]:
    return [int(dimension.get_length()) if dimension.is_static else -1 for dimension in port.partial_shape]


def port_name(port, kind: str, index: int) -> str:
    """Some OpenVINO Result ports have no tensor names; provide stable metadata names."""
    names = sorted(port.get_names())
    return names[0] if names else f"{kind}_{index}"


def validate_fp32_precision(input_type, output_type, constant_types) -> tuple[str, str, dict[str, int]]:
    """Validate native OpenVINO element types; non-floating index constants are legal."""
    input_name, output_name = input_type.get_type_name(), output_type.get_type_name()
    constant_counts = Counter(element_type.get_type_name() for element_type in constant_types)
    non_fp32_floats = sorted({
        element_type.get_type_name()
        for element_type in constant_types
        if element_type.is_real() and element_type.get_type_name() != "f32"
    })
    if input_name != "f32" or output_name != "f32" or non_fp32_floats:
        raise RuntimeError(
            "Requested FP32 export but native OpenVINO element types are "
            f"input={input_name}, output={output_name}, non-FP32 floating constants={non_fp32_floats}, "
            f"all constants={dict(constant_counts)}"
        )
    return input_name, output_name, dict(constant_counts)


def validate_export_bundle(directory: Path, expected_checkpoint_sha256: str) -> dict:
    metadata_path = directory / "model_metadata.json"
    if not metadata_path.is_file():
        raise FileNotFoundError(f"Incomplete OpenVINO export: missing {metadata_path.name}")
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    if metadata.get("export_status") != "complete":
        raise RuntimeError("OpenVINO export metadata is not marked complete")
    if metadata.get("source_checkpoint_sha256") != expected_checkpoint_sha256:
        raise RuntimeError("OpenVINO export checkpoint provenance does not match the supplied checkpoint")
    if metadata.get("runtime_versions", {}).get("conversion", {}).get("expected") != EXPECTED_OPENVINO:
        raise RuntimeError("OpenVINO export metadata has the wrong conversion runtime")
    if metadata.get("class_names") != {"0": "building"} or metadata.get("conversion", {}).get("nms") is not False:
        raise RuntimeError("OpenVINO export metadata does not describe this raw one-class detector")
    artifacts = metadata.get("artifacts", {})
    for filename in ("best.xml", "best.bin"):
        path = directory / filename
        if not path.is_file() or path.stat().st_size <= 0 or artifacts.get(filename) != path.stat().st_size:
            raise RuntimeError(f"OpenVINO export artifact is missing or has an invalid recorded size: {filename}")
    if metadata.get("inputs", [{}])[0].get("shape") != INPUT_SHAPE:
        raise RuntimeError("OpenVINO export metadata does not contain the required static input shape")
    if not metadata.get("outputs") or metadata["outputs"][0].get("shape") != [1, 5, 8400]:
        raise RuntimeError("OpenVINO export metadata does not contain the expected raw YOLO11n output contract")
    return metadata


def publish_staged_export(staging_dir: Path, output_dir: Path, expected_checkpoint_sha256: str) -> dict:
    """Publish only a complete validated directory; never merge into an existing destination."""
    if output_dir.exists():
        raise FileExistsError(f"Refusing to overwrite existing export destination: {output_dir}")
    metadata = validate_export_bundle(staging_dir, expected_checkpoint_sha256)
    os.replace(staging_dir, output_dir)
    return metadata


def cleanup_export_workspace(path: Path) -> Exception | None:
    """Release Python references/GC and best-effort remove only our private temp directory."""
    try:
        gc.collect()
        shutil.rmtree(path)
    except Exception as error:
        return error
    return None


def find_export_xml(exported: object, checkpoint: Path) -> Path:
    path = Path(str(exported)).expanduser().resolve()
    if path.is_file() and path.suffix.lower() == ".xml":
        return path
    roots = [path] if path.is_dir() else []
    roots.append(checkpoint.parent / f"{checkpoint.stem}_openvino_model")
    for root in roots:
        if root.is_dir():
            matches = sorted(root.glob("*.xml"))
            if len(matches) == 1:
                return matches[0].resolve()
            if len(matches) > 1:
                raise RuntimeError(f"Expected one IR XML in {root}, found {len(matches)}")
    raise FileNotFoundError(f"Ultralytics export did not produce an OpenVINO XML model (returned {exported!r})")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", type=Path, default=REPO_ROOT / "runs/aura-vision/pilot-seed-422/weights/best.pt")
    parser.add_argument("--output-dir", type=Path, default=REPO_ROOT / "runs/aura-vision-openvino/pilot-seed-422")
    parser.add_argument("--imgsz", type=int, default=640)
    args = parser.parse_args()
    if args.imgsz != 640:
        parser.error("This pilot conversion is fixed to static 640x640 input")
    return args


def main() -> int:
    args = parse_args()
    checkpoint = args.checkpoint.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()
    if not checkpoint.is_file():
        raise FileNotFoundError(f"Trained checkpoint not found: {checkpoint}")
    if output_dir.exists():
        raise FileExistsError(f"Refusing to overwrite existing export destination: {output_dir}; choose a fresh directory")

    import openvino as ov
    import torch
    import ultralytics
    from ultralytics import YOLO

    if ultralytics.__version__ != EXPECTED_ULTRALYTICS:
        raise RuntimeError(f"Expected Ultralytics {EXPECTED_ULTRALYTICS}, found {ultralytics.__version__}")
    if normalize_openvino_version(ov.__version__) != EXPECTED_OPENVINO:
        raise RuntimeError(f"Expected OpenVINO {EXPECTED_OPENVINO}, found {ov.__version__}")
    if torch.__version__.split("+")[0] != "2.5.1":
        raise RuntimeError(f"Expected PyTorch 2.5.1, found {torch.__version__}")

    checkpoint_hash_before = sha256(checkpoint)
    output_dir.parent.mkdir(parents=True, exist_ok=True)
    # Use a private same-volume workspace. Ultralytics writes its intermediate IR
    # beside the temporary checkpoint, never beside the source or public destination.
    work_dir = Path(tempfile.mkdtemp(prefix="signal-zero-openvino-", dir=output_dir.parent))
    yolo = exported = core = ov_model = node = None
    constant_types = None
    try:
        temporary_checkpoint = work_dir / checkpoint.name
        shutil.copy2(checkpoint, temporary_checkpoint)
        if sha256(temporary_checkpoint) != checkpoint_hash_before:
            raise RuntimeError("Temporary export checkpoint copy does not match the source checkpoint")

        yolo = YOLO(str(temporary_checkpoint), task="detect")
        class_names = {str(index): str(name) for index, name in yolo.names.items()}
        if class_names != {"0": "building"}:
            raise ValueError(f"Unexpected checkpoint classes: {class_names}")

        # Ultralytics 8.3.0 uses OpenVINO's PyTorch frontend; no ONNX or NMS wrapper.
        exported = yolo.export(
            format="openvino",
            imgsz=INPUT_SHAPE[-1],
            batch=1,
            device="cpu",
            dynamic=False,
            half=False,
            int8=False,
            nms=False,
        )
        source_xml = find_export_xml(exported, temporary_checkpoint)
        source_dir = source_xml.parent
        source_bin = source_xml.with_suffix(".bin")
        if not source_bin.is_file():
            raise FileNotFoundError(f"OpenVINO weights binary not found: {source_bin}")

        core = ov.Core()
        ov_model = core.read_model(str(source_xml))
        if len(ov_model.inputs) != 1 or len(ov_model.outputs) != 1:
            raise RuntimeError(f"Expected one image input and one raw detection output, got {len(ov_model.inputs)} inputs and {len(ov_model.outputs)} outputs")
        input_shape = port_shape(ov_model.input(0))
        output_shape = port_shape(ov_model.output(0))
        if input_shape != INPUT_SHAPE:
            raise RuntimeError(f"Exported input shape {input_shape} does not match required static shape {INPUT_SHAPE}")
        if output_shape != [1, 5, 8400]:
            raise RuntimeError(f"Unsupported YOLO11n raw output shape: {output_shape}; expected [1,5,8400]")
        output_layout = "batch_channels_candidates"

        constant_types = []
        for node in ov_model.get_ops():
            if node.get_type_name() == "Constant":
                constant_types.append(node.output(0).get_element_type())
        input_type, output_type, constant_precisions = validate_fp32_precision(
            ov_model.input(0).get_element_type(), ov_model.output(0).get_element_type(), constant_types
        )

        staging_dir = work_dir / "publish"
        staging_dir.mkdir()
        xml_path, bin_path = staging_dir / source_xml.name, staging_dir / source_bin.name
        shutil.copy2(source_xml, xml_path)
        shutil.copy2(source_bin, bin_path)
        source_metadata = source_dir / "metadata.yaml"
        if source_metadata.is_file():
            shutil.copy2(source_metadata, staging_dir / source_metadata.name)
        metadata = {
            "export_status": "complete",
            "format": "OpenVINO IR",
            "source_checkpoint": str(checkpoint),
            "source_checkpoint_sha256": checkpoint_hash_before,
            "ultralytics_version": ultralytics.__version__,
            "torch_version": torch.__version__,
            "runtime_versions": {
                "conversion": {"expected": EXPECTED_OPENVINO, "actual": ov.__version__},
                "inference": {"target": TARGET_INFERENCE_OPENVINO, "actual": None, "verification": "pending"},
            },
            "conversion": {"format": "openvino", "input_shape": INPUT_SHAPE, "batch": 1, "precision": "FP32", "dynamic": False, "nms": False, "int8": False, "half": False, "device": "cpu"},
            "class_names": class_names,
            "inputs": [{"name": port_name(port, "input", index), "shape": port_shape(port), "element_type": port.get_element_type().get_type_name()} for index, port in enumerate(ov_model.inputs)],
            "outputs": [{"name": port_name(port, "output", index), "shape": port_shape(port), "element_type": port.get_element_type().get_type_name()} for index, port in enumerate(ov_model.outputs)],
            "output_layout": output_layout,
            "output_interpretation": "Raw decoded YOLO xywh coordinates in 640x640 model-input pixels followed by sigmoid class scores; no embedded NMS.",
            "constant_element_type_counts": dict(constant_precisions),
            "precision": {"requested": "FP32", "input_element_type": input_type, "output_element_type": output_type, "constant_element_type_counts": dict(constant_precisions)},
            "artifacts": {
                xml_path.name: xml_path.stat().st_size,
                bin_path.name: bin_path.stat().st_size,
                "total_bytes": xml_path.stat().st_size + bin_path.stat().st_size,
            },
        }
        (staging_dir / "model_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        if sha256(checkpoint) != checkpoint_hash_before:
            raise RuntimeError("Source checkpoint changed during export; refusing to publish")
        validate_export_bundle(staging_dir, checkpoint_hash_before)
        publish_staged_export(staging_dir, output_dir, checkpoint_hash_before)
    finally:
        # OpenVINO may memory-map IR weights. Drop graph/runtime/model references
        # before removing the temporary checkpoint/export files on Windows.
        yolo = None
        exported = None
        ov_model = None
        core = None
        node = None
        constant_types = None
        cleanup_error = cleanup_export_workspace(work_dir)
        if cleanup_error is not None:
            print(f"WARNING: export workspace cleanup failed at {work_dir}: {cleanup_error}", file=sys.stderr)

    print(f"OpenVINO IR copied to: {output_dir}")
    print(f"Input: {input_shape} {metadata['inputs'][0]['element_type']}; output: {output_shape} {metadata['outputs'][0]['element_type']} ({output_layout})")
    print(f"Artifacts: {metadata['artifacts']}")
    print(f"Checkpoint SHA-256: {checkpoint_hash_before}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
