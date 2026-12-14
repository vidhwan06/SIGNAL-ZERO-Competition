"""Regression tests: a partial IR must never be published as a complete export."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import openvino as ov

from export_openvino import cleanup_export_workspace, port_name, publish_staged_export, validate_fp32_precision


class ExportAtomicityTests(unittest.TestCase):
    def test_native_fp32_accepts_integer_and_boolean_constants(self):
        input_name, output_name, counts = validate_fp32_precision(
            ov.Type.f32, ov.Type.f32, [ov.Type.f32, ov.Type.i64, ov.Type.i32, ov.Type.boolean]
        )
        self.assertEqual((input_name, output_name), ("f32", "f32"))
        self.assertEqual(counts, {"f32": 1, "i64": 1, "i32": 1, "boolean": 1})

    def test_native_reduced_precision_constants_are_rejected(self):
        for reduced_type in (ov.Type.f16, ov.Type.bf16):
            with self.subTest(element_type=reduced_type.get_type_name()):
                with self.assertRaisesRegex(RuntimeError, "non-FP32 floating constants"):
                    validate_fp32_precision(ov.Type.f32, ov.Type.f32, [ov.Type.f32, reduced_type])

    def test_non_fp32_ir_ports_are_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "input=f16"):
            validate_fp32_precision(ov.Type.f16, ov.Type.f32, [ov.Type.f32])

    def test_unnamed_ir_result_port_gets_a_stable_fallback_name(self):
        class UnnamedPort:
            def get_names(self):
                return set()

        self.assertEqual(port_name(UnnamedPort(), "output", 0), "output_0")

    def test_ir_without_custom_metadata_is_not_published(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            staged = root / "staging"
            destination = root / "published"
            staged.mkdir()
            (staged / "best.xml").write_text("partial ir", encoding="utf-8")
            (staged / "best.bin").write_bytes(b"partial weights")
            (staged / "metadata.yaml").write_text("task: detect\n", encoding="utf-8")

            with self.assertRaisesRegex(FileNotFoundError, "missing model_metadata.json"):
                publish_staged_export(staged, destination, "expected-checkpoint-hash")

            self.assertFalse(destination.exists())
            self.assertTrue((staged / "best.xml").is_file())

    def test_checkpoint_provenance_mismatch_is_not_published(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            staged, destination = root / "staging", root / "published"
            staged.mkdir()
            (staged / "best.xml").write_bytes(b"xml")
            (staged / "best.bin").write_bytes(b"bin")
            metadata = {
                "export_status": "complete",
                "source_checkpoint_sha256": "different-checkpoint",
                "runtime_versions": {"conversion": {"expected": "2024.6.0"}},
                "class_names": {"0": "building"},
                "conversion": {"nms": False},
                "inputs": [{"shape": [1, 3, 640, 640]}],
                "outputs": [{"shape": [1, 5, 8400]}],
                "artifacts": {"best.xml": 3, "best.bin": 3},
            }
            (staged / "model_metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

            with self.assertRaisesRegex(RuntimeError, "provenance"):
                publish_staged_export(staged, destination, "expected-checkpoint-hash")
            self.assertFalse(destination.exists())

    def test_only_complete_metadata_and_matching_artifacts_are_published(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            staged, destination = root / "staging", root / "published"
            staged.mkdir()
            (staged / "best.xml").write_bytes(b"xml")
            (staged / "best.bin").write_bytes(b"bin")
            metadata = {
                "export_status": "complete",
                "source_checkpoint_sha256": "expected-checkpoint-hash",
                "runtime_versions": {"conversion": {"expected": "2024.6.0"}},
                "class_names": {"0": "building"},
                "conversion": {"nms": False},
                "inputs": [{"shape": [1, 3, 640, 640]}],
                "outputs": [{"shape": [1, 5, 8400]}],
                "artifacts": {"best.xml": 3, "best.bin": 3},
            }
            (staged / "model_metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

            publish_staged_export(staged, destination, "expected-checkpoint-hash")

            self.assertTrue((destination / "model_metadata.json").is_file())
            self.assertTrue((destination / "best.xml").is_file())
            self.assertFalse(staged.exists())

    def test_temporary_workspace_is_removed(self):
        with tempfile.TemporaryDirectory() as temporary:
            workspace = Path(temporary) / "export-work"
            workspace.mkdir()
            (workspace / "temporary.bin").write_bytes(b"weights")
            self.assertIsNone(cleanup_export_workspace(workspace))
            self.assertFalse(workspace.exists())

    def test_cleanup_error_is_returned_not_raised_or_used_to_mask_failure(self):
        with tempfile.TemporaryDirectory() as temporary:
            workspace = Path(temporary) / "locked-work"
            workspace.mkdir()
            with patch("export_openvino.shutil.rmtree", side_effect=PermissionError("file is locked")):
                error = cleanup_export_workspace(workspace)
            self.assertIsInstance(error, PermissionError)
            self.assertTrue(workspace.exists())


if __name__ == "__main__":
    unittest.main()
