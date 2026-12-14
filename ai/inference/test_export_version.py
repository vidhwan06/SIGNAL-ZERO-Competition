"""Regression test for OpenVINO version strings carrying package build suffixes."""

import unittest

from export_openvino import normalize_openvino_version


class ExportVersionTests(unittest.TestCase):
    def test_conversion_pin_accepts_build_suffix_but_keeps_semantic_version(self):
        self.assertEqual(normalize_openvino_version("2024.6.0-17404-abc"), "2024.6.0")
        self.assertEqual(normalize_openvino_version("2024.6.0"), "2024.6.0")
        self.assertNotEqual(normalize_openvino_version("2026.5.1-123"), "2024.6.0")


if __name__ == "__main__":
    unittest.main()
