"""Smoke-test conversion IR loading/compilation/inference in the newer runtime."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import openvino as ov


EXPECTED_RUNTIME_VERSION = "2026.5.1"


def normalize_version(version: str) -> str:
    return version.split("-", 1)[0]


def shape_of(port) -> list[int]:
    return [int(dimension.get_length()) if dimension.is_static else -1 for dimension in port.partial_shape]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="Export directory or XML IR")
    args = parser.parse_args()
    path = args.model.expanduser().resolve()
    if path.is_dir():
        models = sorted(path.glob("*.xml"))
        if len(models) != 1:
            raise FileNotFoundError(f"Expected one XML IR in {path}, found {len(models)}")
        path = models[0]
    if not path.is_file() or path.suffix.lower() != ".xml" or not path.with_suffix(".bin").is_file():
        raise FileNotFoundError(f"A matching OpenVINO XML/BIN pair is required: {path}")
    metadata_path = path.parent / "model_metadata.json"
    if not metadata_path.is_file():
        raise FileNotFoundError(f"Conversion metadata not found: {metadata_path}")
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    if metadata.get("export_status") != "complete":
        raise RuntimeError("OpenVINO export is incomplete and cannot be accepted")
    if normalize_version(ov.__version__) != EXPECTED_RUNTIME_VERSION:
        raise RuntimeError(f"Expected inference runtime {EXPECTED_RUNTIME_VERSION}, found {ov.__version__}")
    if metadata.get("runtime_versions", {}).get("conversion", {}).get("expected") != "2024.6.0":
        raise RuntimeError("Metadata does not identify the expected OpenVINO 2024.6.0 conversion runtime")

    core = ov.Core()
    model = core.read_model(str(path))
    if len(model.inputs) != 1 or len(model.outputs) != 1:
        raise RuntimeError("Expected one input and one output in converted IR")
    input_shape, output_shape = shape_of(model.input(0)), shape_of(model.output(0))
    if input_shape != metadata["inputs"][0]["shape"] or output_shape != metadata["outputs"][0]["shape"]:
        raise RuntimeError(f"2026.5.1 IR shapes differ from export metadata: input={input_shape}, output={output_shape}")
    input_type = model.input(0).get_element_type().get_type_name()
    output_type = model.output(0).get_element_type().get_type_name()
    if input_type != "f32" or output_type != "f32":
        raise RuntimeError(f"2026.5.1 IR is not FP32: input={input_type}, output={output_type}")
    if input_type != metadata["inputs"][0]["element_type"] or output_type != metadata["outputs"][0]["element_type"]:
        raise RuntimeError("2026.5.1 IR element types differ from conversion metadata")
    compiled = core.compile_model(model, "CPU", config={"PERFORMANCE_HINT": "LATENCY", "NUM_STREAMS": "1"})
    smoke_input = np.zeros(input_shape, dtype=np.float32)
    output = compiled({compiled.input(0): smoke_input})[compiled.output(0)]
    if list(output.shape) != output_shape:
        raise RuntimeError(f"Compiled inference output shape {list(output.shape)} differs from IR output {output_shape}")
    try:
        actual_devices = list(compiled.get_property("EXECUTION_DEVICES"))
    except Exception:
        actual_devices = ["CPU (compile target)"]

    metadata["runtime_versions"]["inference"] = {
        "target": EXPECTED_RUNTIME_VERSION,
        "actual": ov.__version__,
        "verification": "passed",
        "ir_load": "passed",
        "cpu_compile": "passed",
        "zero_input_inference": "passed",
        "actual_devices": actual_devices,
        "input_element_type": input_type,
        "output_element_type": output_type,
    }
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Cross-runtime IR verification passed: conversion={metadata['runtime_versions']['conversion']['actual']}, inference={ov.__version__}, device={actual_devices}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

