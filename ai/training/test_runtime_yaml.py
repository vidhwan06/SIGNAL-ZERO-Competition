"""Focused compatibility regression for Ultralytics YAML path inputs."""

import tempfile
import unittest
from pathlib import Path

import yaml

from validate_dataset import DatasetAudit, write_runtime_yaml


class RuntimeYamlTests(unittest.TestCase):
    def test_isolated_copies_exclude_test_and_keep_cache_writes_outside_source(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary).resolve()
            root = base / "approved"
            images = {}
            config = {"path": str(root), "names": {0: "building"}, "nc": 1}
            for split, key in (("train", "train"), ("validation", "val"), ("test", "test")):
                image = root / "images" / split / "sample.png"
                label = root / "labels" / split / "sample.txt"
                image.parent.mkdir(parents=True)
                label.parent.mkdir(parents=True)
                image.write_bytes(b"synthetic image bytes")
                label.write_bytes(b"")
                images[split] = [image]
                config[key] = str(image.parent)
            audit = DatasetAudit(root / "dataset.yaml", root, config, images, {}, {}, {})
            path = write_runtime_yaml(audit, base / "runtime" / "dataset.yaml", isolate=True, include_test=False)
            saved = yaml.safe_load(path.read_text())
            self.assertNotIn("test", saved)
            self.assertFalse((path.parent / "dataset/images/test").exists())
            copied = Path(saved["train"]) / "sample.png"
            self.assertEqual(copied.read_bytes(), images["train"][0].read_bytes())
            copied.write_bytes(b"changed runtime copy")
            self.assertEqual(images["train"][0].read_bytes(), b"synthetic image bytes")
            self.assertEqual(audit.ultralytics_data, config)
            with self.assertRaisesRegex(ValueError, "outside"):
                write_runtime_yaml(audit, root / "runtime/dataset.yaml", isolate=True)

    def test_runtime_yaml_is_a_file_with_absolute_split_paths(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary).resolve()
            config = {
                "path": str(root),
                "train": str(root / "images" / "train"),
                "val": str(root / "images" / "validation"),
                "test": str(root / "images" / "test"),
                "names": {0: "building"},
                "nc": 1,
            }
            audit = DatasetAudit(root / "dataset.yaml", root, config, {}, {}, {}, {})
            yaml_path = write_runtime_yaml(audit, root / "runtime" / "dataset.yaml")

            self.assertTrue(yaml_path.is_absolute())
            self.assertTrue(yaml_path.is_file())
            saved = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
            self.assertEqual(saved["path"], str(root))
            for key in ("train", "val", "test"):
                self.assertTrue(Path(saved[key]).is_absolute(), key)
            self.assertEqual(saved["names"], {0: "building"})


if __name__ == "__main__":
    unittest.main()
