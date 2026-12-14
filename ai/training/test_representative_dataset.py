"""Small synthetic export/validation fixtures only. No browser, model or inference."""
import copy
import json
from pathlib import Path
import tempfile
import unittest

from PIL import Image, ImageDraw

from representative_dataset import (FORMAT, POLICY, TRANSFORM, PilotWriter, annotation_rejection,
                                    duplicate_kind, fingerprint, letterbox, transform_box,
                                    validate_representative, validate_sessions, write_json)
from validate_dataset import _parse_label, validate_dataset


def candidate(index=0, split="train"):
    label = {"buildingIndex": 0, "box": {"x": .5, "y": .5, "width": .2, "height": .2, "clipped": False},
             "visibleSamples": 12, "totalSamples": 16, "occludedSamples": 4, "meanTransmission": .9}
    return {"index": index, "attempt": 0, "split": split, "sceneGroup": index, "session": f"session-{index}",
            "expected": "positive", "house": 0, "role": "near", "legal": True, "seed": 42,
            "pose": {}, "scene": {}, "glErrors": [], "assetFallbacks": [],
            "training": {"policy": POLICY, "status": "positive", "labels": [label], "candidates": []}}


def source(root, variant=0):
    image = Image.new("RGB", (1280, 720), (24 + variant * 30, 70, 40))
    draw = ImageDraw.Draw(image)
    draw.rectangle((100+variant*80, 100, 400+variant*80, 500), fill=(190, 30, 80))
    image.save(root / "incoming.png")
    return image


class RepresentativeTests(unittest.TestCase):
    def test_letterbox_pixels_labels_and_inverse(self):
        image = Image.new("RGB", (1280, 720), (20, 40, 60))
        out = letterbox(image)
        self.assertEqual(out.mode, "RGB")
        self.assertEqual(out.size, (640, 640))
        self.assertEqual(out.getpixel((5, 139)), (114, 114, 114))
        self.assertEqual(out.getpixel((5, 140)), (20, 40, 60))
        self.assertEqual(out.getpixel((5, 500)), (114, 114, 114))
        box = {"x": .3, "y": .4, "width": .2, "height": .1}
        x, y, w, h = transform_box(box)
        self.assertAlmostEqual((y * 640 - 140) / 360, box["y"])
        self.assertAlmostEqual(h * 640 / 360, box["height"])
        self.assertEqual((x, w), (.3, .2))
        self.assertEqual(transform_box({"x": .5, "y": .5, "width": 1, "height": 1}), [.5, .5, 1, .5625])

    def test_duplicate_exact_near_and_different(self):
        image = Image.new("RGB", (128, 72), (30, 50, 80))
        fp = fingerprint(image)
        self.assertEqual(duplicate_kind(fp, fingerprint(image.copy())), "exact-rgb")
        near = fingerprint(Image.new("RGB", image.size, (31, 51, 81)))
        self.assertEqual(duplicate_kind(fp, near), "near-dhash-mae")
        self.assertIsNone(duplicate_kind(fp, fingerprint(Image.new("RGB", image.size, "white"))))

    def test_complete_session_contract_and_split_assignment(self):
        frames = []
        roles = ["near", "medium", "distant", "clipped", "occlusion", "chase"]
        negatives = ["roads", "rocks", "riverbanks", "woodland", "roof-like-vegetation"]
        for index in range(150):
            group, step = index % 30, index // 30
            split = ("train" if group < 15 else "validation" if group < 19 else "test") if group < 22 else ("train" if group < 28 else "validation" if group == 28 else "test")
            frames.append({"index": index, "sceneGroup": group, "house": group % 3, "expected": "positive" if group < 22 else "negative",
                           "session": f"{FORMAT}-42-route-{group:02d}", "split": split, "attempt": 0,
                           "role": roles[(step+group) % 6] if group < 22 else negatives[(step+group) % 5]})
        validate_sessions(frames, 42)
        frames[30]["split"] = "test"
        with self.assertRaisesRegex(ValueError, "session"):
            validate_sessions(frames, 42)

    def test_ambiguity_is_never_negative_even_with_other_good_label(self):
        frame = candidate()
        frame["training"]["candidates"] = [{"buildingIndex": 1, "box": None, "reason": "fog"}]
        self.assertEqual(annotation_rejection(frame), "ambiguous")
        frame["training"]["status"] = "ambiguous"
        self.assertEqual(annotation_rejection(frame), "ambiguous")

    def test_measured_clipping_occlusion_assets_and_camera_gates(self):
        frame = candidate()
        frame["role"] = "clipped"
        self.assertEqual(annotation_rejection(frame), "clipping-not-observed")
        frame["role"] = "occlusion"
        self.assertIsNone(annotation_rejection(frame))
        frame["training"]["labels"][0]["occludedSamples"] = 0
        self.assertEqual(annotation_rejection(frame), "external-occlusion-not-observed")
        frame["role"] = "near"
        frame["assetFallbacks"] = ["tree unavailable"]
        self.assertEqual(annotation_rejection(frame), "renderer-or-assets")

    def test_disk_writer_quarantine_and_cross_split_duplicate_rejection(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            writer = PilotWriter(root)
            source(root)
            self.assertTrue(writer.candidate(candidate())["accepted"])
            source(root)
            result = writer.candidate(candidate(1, "test"))
            self.assertEqual(result["reason"], "exact-rgb")
            frame = candidate(2)
            frame["training"]["status"] = "ambiguous"
            frame["training"]["candidates"] = [{"buildingIndex": 1, "box": None, "reason": "fog"}]
            source(root, 2)
            self.assertEqual(writer.candidate(frame)["reason"], "ambiguous")
            self.assertEqual(len(writer.frames), 1)
            self.assertEqual(len(writer.quarantine), 1)
            self.assertEqual(list((root / "quarantine").glob("*.txt")), [])
            self.assertFalse((root / "images/test/f001-a0.png").exists())
            self.assertEqual(writer.frames[0]["letterbox"], TRANSFORM)
            write_json(root / "provenance.json", {"seed": 42})
            result = writer.finish({"boundsUnchanged": True, "protectedFilesUnchanged": True})
            self.assertEqual(result["status"], "incomplete")
            manifest = json.loads((root / "manifest.json").read_text())
            self.assertEqual(manifest["manualReview"], "pending")
            self.assertIn('data-kind="quarantine"', (root / "index.html").read_text())

    def test_validator_rejects_session_leak_and_bad_letterbox(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            writer = PilotWriter(root)
            source(root)
            writer.candidate(candidate())
            manifest = {"annotationPolicy": POLICY, "manualReview": "pending", "provenance": {"gitCheckpoint": "fixture", "assets": ["fixture"]},
                        "report": {"capture": {"boundsUnchanged": True, "protectedFilesUnchanged": True}}, "frames": writer.frames}
            bad = copy.deepcopy(manifest)
            bad["frames"][0]["letterbox"]["padTop"] = 0
            with self.assertRaisesRegex(ValueError, "letterbox"):
                validate_representative(root, bad)
            second = copy.deepcopy(writer.frames[0])
            second["index"] = 1
            second["split"] = "test"
            manifest["frames"] = writer.frames + [second]
            with self.assertRaisesRegex(ValueError, "Session crosses"):
                validate_representative(root, manifest)

    def test_label_parser_rejects_nonfinite_and_out_of_bounds(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "label.txt"
            for text in ("0 nan .5 .1 .1", "0 .99 .5 .2 .1", "1 .5 .5 .1 .1"):
                path.write_text(text)
                with self.assertRaises(ValueError):
                    _parse_label(path)

    def test_legacy_complete_dataset_remains_readable(self):
        # Small flat-color encoded fixture, not captured imagery or a pilot run.
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            frames = []
            image = Image.new("RGB", (640, 640), (20, 30, 40))
            for group in range(10):
                split = "train" if group < 7 else "validation" if group < 9 else "test"
                (root / "images" / split).mkdir(parents=True, exist_ok=True)
                (root / "labels" / split).mkdir(parents=True, exist_ok=True)
                for local in range(10):
                    name = f"{group}-{local}"
                    image_path, label_path = f"images/{split}/{name}.png", f"labels/{split}/{name}.txt"
                    image.save(root / image_path)
                    (root / label_path).write_text("")
                    frames.append({"image": image_path, "annotation": label_path, "split": split, "sceneGroup": group,
                                   "visibleBuildingCount": 0, "labels": []})
            manifest = {"format": "historical", "status": "complete", "classNames": ["building"], "requestedImageCount": 100,
                        "completedImageCount": 100, "resolution": {"width": 640, "height": 640}, "frames": frames}
            write_json(root / "manifest.json", manifest)
            data = root / "dataset.yaml"
            data.write_text("path: .\ntrain: images/train\nval: images/validation\ntest: images/test\nnames:\n  0: building\n")
            self.assertEqual(validate_dataset(data).counts, {"train": 70, "validation": 20, "test": 10})
            manifest["format"] = FORMAT
            write_json(root / "manifest.json", manifest)
            with self.assertRaisesRegex(ValueError, "150-image"):
                validate_dataset(data)


if __name__ == "__main__":
    unittest.main()
