"""Unit tests for RGB preprocessing and the exported raw YOLO output contract."""

import unittest
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

from openvino_detector import (
    OpenVINODetector,
    class_aware_nms,
    decode_yolo_output,
    preprocess_rgb,
    restore_boxes,
)


class PreprocessingTests(unittest.TestCase):
    def test_rgb_input_becomes_normalized_nchw_without_channel_swap(self):
        image = np.zeros((640, 640, 3), dtype=np.uint8)
        image[:, :, 0] = 255
        image[:, :, 1] = 128
        tensor, transform = preprocess_rgb(image)
        self.assertEqual(tensor.shape, (1, 3, 640, 640))
        self.assertEqual(tensor.dtype, np.float32)
        np.testing.assert_allclose(tensor[0, :, 10, 10], [1.0, 128 / 255, 0.0])
        self.assertEqual((transform.pad_left, transform.pad_top, transform.scale), (0, 0, 1.0))

    def test_non_square_image_is_letterboxed_and_coordinates_restore(self):
        image = Image.new("RGB", (640, 320), (20, 40, 60))
        tensor, transform = preprocess_rgb(image)
        self.assertEqual(tensor.shape, (1, 3, 640, 640))
        self.assertEqual((transform.pad_left, transform.pad_top), (0, 160))
        self.assertAlmostEqual(float(tensor[0, 0, 0, 0]), 114 / 255)
        restored = restore_boxes([{"class_id": 0, "class_name": "building", "confidence": .9, "bbox_xyxy": [0, 160, 640, 480]}], transform)
        self.assertEqual(restored[0]["bbox_xyxy"], [0.0, 0.0, 640.0, 320.0])

    def test_invalid_image_inputs_fail_clearly(self):
        with self.assertRaises(ValueError):
            preprocess_rgb(np.zeros((640, 640), dtype=np.uint8))
        with self.assertRaises(TypeError):
            preprocess_rgb(np.zeros((640, 640, 3), dtype=np.float32))
        with self.assertRaises(FileNotFoundError):
            preprocess_rgb("missing-aura-image.png")

    def test_missing_model_file_fails_before_runtime_compilation(self):
        with tempfile.TemporaryDirectory() as temporary:
            with self.assertRaises(FileNotFoundError):
                OpenVINODetector(Path(temporary) / "missing.xml")


class DetectionPostprocessingTests(unittest.TestCase):
    def test_decode_channel_first_raw_output_confidence_and_nms(self):
        output = np.zeros((1, 5, 3), dtype=np.float32)
        output[0, :, 0] = [100, 100, 40, 40, .90]
        output[0, :, 1] = [102, 101, 40, 40, .80]
        output[0, :, 2] = [400, 400, 20, 20, .10]
        detections = decode_yolo_output(output, num_classes=1, confidence_threshold=.25, iou_threshold=.5)
        self.assertEqual(len(detections), 1)
        self.assertEqual(detections[0]["bbox_xyxy"], [80.0, 80.0, 120.0, 120.0])
        self.assertAlmostEqual(detections[0]["confidence"], .9)

    def test_channel_last_and_class_aware_nms(self):
        output = np.asarray([[[40, 40, 20, 20, .8, .1], [40, 40, 20, 20, .1, .9]]], dtype=np.float32)
        detections = decode_yolo_output(output, num_classes=2, confidence_threshold=.25, iou_threshold=.5)
        self.assertEqual([item["class_id"] for item in detections], [1, 0])
        kept = class_aware_nms(np.asarray([[0, 0, 10, 10], [0, 0, 10, 10]]), np.asarray([.9, .8]), np.asarray([0, 1]), .5)
        self.assertEqual(len(kept), 2)

    def test_bad_output_shapes_and_nms_inputs_are_rejected(self):
        with self.assertRaises(ValueError):
            decode_yolo_output(np.zeros((1, 6, 10), dtype=np.float32), num_classes=1)
        with self.assertRaises(ValueError):
            decode_yolo_output(np.zeros((1, 5, 0), dtype=np.float32), num_classes=1, iou_threshold=2)
        with self.assertRaises(ValueError):
            class_aware_nms(np.zeros((2, 5)), np.zeros(2), np.zeros(2), .5)
        with self.assertRaises(ValueError):
            class_aware_nms(np.asarray([[0, 0, 10, 10]]), np.asarray([np.nan]), np.asarray([0]), .5)


if __name__ == "__main__":
    unittest.main()
