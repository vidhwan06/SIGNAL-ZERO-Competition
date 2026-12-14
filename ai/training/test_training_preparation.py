"""Lightweight preparation checks: no model, training or network access."""
import socket
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from evaluate import match_predictions, object_strata, parse_args
from offline import local_checkpoint, offline_execution, require_yolo11n, sha256


class PreparationTests(unittest.TestCase):
    def test_compatible_architecture_only(self):
        model = SimpleNamespace(task="detect", model=SimpleNamespace(yaml={"scale": "n", "yaml_file": "yolo11n.yaml"}))
        require_yolo11n(model)
        for scale, filename in (("s", "yolo11s.yaml"), ("n", "yolov8n.yaml")):
            model.model.yaml.update(scale=scale, yaml_file=filename)
            with self.assertRaisesRegex(ValueError, "YOLO11n"):
                require_yolo11n(model)

    def test_existing_weights_only(self):
        with tempfile.TemporaryDirectory() as temporary:
            weights = Path(temporary) / "local.pt"
            with self.assertRaises(FileNotFoundError):
                local_checkpoint(weights)
            weights.write_bytes(b"fixture")
            self.assertEqual(local_checkpoint(weights), weights.resolve())
            self.assertEqual(len(sha256(weights)), 64)
        with self.assertRaises(FileNotFoundError):
            local_checkpoint("https://example.invalid/yolo11n.pt")

    def test_test_metrics_require_selection_confirmation(self):
        with patch("sys.argv", ["evaluate.py", "--weights", "local.pt"]):
            self.assertEqual(parse_args().split, "validation")
        with patch("sys.argv", ["evaluate.py", "--weights", "local.pt", "--split", "test"]):
            with self.assertRaises(SystemExit):
                parse_args()
        with patch("sys.argv", ["evaluate.py", "--weights", "local.pt", "--split", "test", "--confirm-checkpoint-selected"]):
            self.assertEqual(parse_args().split, "test")

    def test_measured_size_boundaries_and_overlapping_flags(self):
        frame = {"labels": [{"yolo": [0.5, 0.5, 0.1, 8 / 640]}],
                 "training": {"labels": [{"box": {"clipped": True}, "visibleSamples": 4, "occludedSamples": 1}]}}
        self.assertEqual(object_strata(frame, 0), ["distant", "clipped", "occluded"])
        for size, expected in ((16, "medium"), (40, "near")):
            frame["labels"][0]["yolo"][3] = size / 640
            self.assertEqual(object_strata(frame, 0)[0], expected)

    def test_one_to_one_matching_and_negative_false_positives(self):
        predictions = [{"confidence": 0.9, "xyxy": [0, 0, 10, 10]},
                       {"confidence": 0.8, "xyxy": [0, 0, 10, 10]}]
        matched, missing = match_predictions([[0, 0, 10, 10]], predictions, 0.5)
        self.assertEqual([p["outcome"] for p in matched], ["true_positive", "false_positive"])
        self.assertEqual(missing, [])
        matched, _ = match_predictions([], predictions, 0.5)
        self.assertTrue(all(p["outcome"] == "false_positive" for p in matched))

    def test_network_guard_and_settings_are_process_local(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "Arial.ttf").write_bytes(b"fixture")
            settings = {"sync": True, "wandb": True}
            fake = SimpleNamespace(SETTINGS=settings, USER_CONFIG_DIR=root)
            with patch.dict("sys.modules", {"ultralytics.utils": fake}):
                with offline_execution():
                    self.assertFalse(settings["sync"])
                    self.assertFalse(settings["wandb"])
                    with self.assertRaisesRegex(RuntimeError, "Network access"):
                        socket.create_connection(("example.invalid", 443))


if __name__ == "__main__":
    unittest.main()
