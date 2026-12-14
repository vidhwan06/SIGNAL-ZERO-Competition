"""Matching must detect deviations, not silently pass unmatched boxes."""
import unittest
from tensor_parity import compare_boxes, score_distribution
import numpy as np


def box(x=0., confidence=.5):
    return {"class_id": 0, "confidence": confidence, "bbox_xyxy": [x, 0., x + 10., 10.]}


class TensorParityTests(unittest.TestCase):
    def test_identical(self):
        self.assertTrue(compare_boxes([box()], [box()])["pass"])

    def test_confidence_deviation(self):
        self.assertFalse(compare_boxes([box()], [box(confidence=.52)])["pass"])

    def test_unmatched_and_localization(self):
        self.assertFalse(compare_boxes([box()], [box(2.)])["pass"])
        self.assertFalse(compare_boxes([], [box()])["pass"])
        self.assertFalse(compare_boxes([box(), box()], [box()])["pass"])

    def test_class_is_not_interchangeable(self):
        other = dict(box(), class_id=1)
        self.assertFalse(compare_boxes([box()], [other])["pass"])

    def test_distribution_preserves_subthreshold_information(self):
        raw = np.zeros((1, 5, 3), dtype=np.float32)
        raw[0, 4] = [.01, .1, .3]
        report = score_distribution(raw)
        self.assertEqual(report["candidate_counts"]["0.25"], 1)
        self.assertEqual(report["candidate_counts"]["0.05"], 2)


if __name__ == "__main__":
    unittest.main()
