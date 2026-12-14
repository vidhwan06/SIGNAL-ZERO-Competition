"""Synthetic recovery tests only. Never reads or writes a real pilot."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from PIL import Image, ImageChops

import representative_dataset as dataset
from recover_representative import RecoveryWriter, VERSION, IDENTITY, MISSING, validate_recovery
from test_representative_dataset import candidate, source


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.old = self.base / 'original'
        self.old.mkdir()
        writer = dataset.PilotWriter(self.old)
        source(self.old)
        writer.candidate(candidate(0, 'test'))
        self.old_frame = copy.deepcopy(writer.frames[0])
        self.manifest = {'seed': 20261213, 'frames': writer.frames, 'provenance': {'seed': 20261213},
                         'report': {'duplicateCheck': {'comparisons': 0}}}
        dataset.write_json(self.old / 'manifest.json', self.manifest)
        (self.old / 'attempts.jsonl').write_text('')
        self.frame = candidate(25)
        self.frame.update({'sceneGroup': 25, 'session': 'source-session', 'heading': 1.5})
        self.frame['recovery'] = {'version': VERSION, 'round': 1, 'poolIndex': 0,
                                  'subSeed': self.frame['seed'] ^ 0x85ebca6b ^ 0x05b30001}
        self.audit = patch('recover_representative.audit_source', return_value=(self.manifest,
            {'executionSeconds': 1263.463}, [{'id': f'old-{i}', 'accepted': i == 0, 'reason': None if i == 0 else 'synthetic'} for i in range(367)],
            [{'slot': {k: self.frame[k] for k in IDENTITY}, 'rejectedAttempts': []}]))
        self.audit.start()
        self.addCleanup(self.audit.stop)
        old_limit = dataset.MAX_DISK
        self.addCleanup(setattr, dataset, 'MAX_DISK', old_limit)
        self.out = self.base / 'recovery'
        self.out.mkdir()
        dataset.write_json(self.out / 'provenance.json', {'seed': 20261213})
        self.writer = RecoveryWriter(self.out, self.old)

    def test_preserved_bytes_records_and_seeded_cross_split_duplicate_screen(self):
        self.assertEqual(self.writer.frames[0], self.old_frame)
        for key in ('original', 'image', 'annotation'):
            self.assertEqual((self.old / self.old_frame[key]).read_bytes(), (self.out / self.old_frame[key]).read_bytes())
        source(self.out)
        self.assertEqual(self.writer.candidate(self.frame)['reason'], 'exact-rgb')
        self.assertEqual(len(self.writer.frames), 1)
        self.assertTrue((self.out / 'rejected/f025-r1-a0.png').exists())
        image = source(self.out)
        ImageChops.add(image, Image.new('RGB', image.size, (1, 1, 1))).save(self.out / 'incoming.png')
        frame = copy.deepcopy(self.frame)
        frame['attempt'] = 1
        self.assertEqual(self.writer.candidate(frame)['reason'], 'near-dhash-mae')

    def test_refuses_preserved_slots_reassigned_splits_and_fake_subseeds(self):
        for key, value in (('index', 0), ('split', 'test'), ('seed', 999)):
            frame = copy.deepcopy(self.frame)
            frame[key] = value
            with self.assertRaisesRegex(ValueError, 'identity'):
                self.writer.candidate(frame)
        frame = copy.deepcopy(self.frame)
        frame['recovery']['subSeed'] = 123
        with self.assertRaisesRegex(ValueError, 'sub-seed|candidate'):
            self.writer.candidate(frame)

    def test_accepts_distinct_new_candidate_without_rewriting_preserved_bytes(self):
        source(self.out, 3)
        self.assertTrue(self.writer.candidate(self.frame)['accepted'])
        self.assertEqual(len(self.writer.frames), 2)
        self.assertEqual(self.writer.frames[0], self.old_frame)
        self.assertEqual(self.writer.frames[1]['index'], 25)
        self.assertEqual(self.writer.frames[1]['recovery'], self.frame['recovery'])
        for key in ('original', 'image', 'annotation'):
            self.assertEqual((self.old / self.old_frame[key]).read_bytes(), (self.out / self.old_frame[key]).read_bytes())

    def test_does_not_relax_ambiguity_and_supports_bounded_recovery_attempts(self):
        frame = copy.deepcopy(self.frame)
        frame['attempt'] = 15
        frame['training']['candidates'] = [{'buildingIndex': 1, 'box': None, 'reason': 'insufficient visible surface evidence'}]
        source(self.out, 1)
        self.assertEqual(self.writer.candidate(frame)['reason'], 'ambiguous')
        self.assertFalse(list((self.out / 'quarantine').glob('*.txt')))
        frame['attempt'] = 16
        with self.assertRaisesRegex(ValueError, 'bounded'):
            self.writer.candidate(frame)

    def test_cumulative_attempt_time_and_disk_guards(self):
        self.writer.attempts += [{'id': f'new-{i}'} for i in range(208)]
        with self.assertRaisesRegex(ValueError, 'bounded'):
            self.writer.candidate(self.frame)
        self.writer.deadline = 0
        with self.assertRaisesRegex(ValueError, 'budget'):
            self.writer.check_budget()
        self.writer.deadline = float('inf')
        dataset.MAX_DISK = 0
        with self.assertRaisesRegex(ValueError, 'budget'):
            self.writer.check_budget()

    def test_incomplete_is_never_published_complete_on_failed_audit(self):
        result = self.writer.finish({'boundsUnchanged': True, 'protectedFilesUnchanged': True,
                                     'sourceFilesUnchanged': True, 'missedSlots': MISSING})
        self.assertEqual(result['status'], 'incomplete')
        manifest = json.loads((self.out / 'manifest.json').read_text())
        self.assertEqual(manifest['manualReview'], 'pending')
        self.assertEqual(manifest['status'], 'incomplete')

    def test_recovery_validator_rejects_source_snapshot_tampering(self):
        provenance = json.loads((self.out / 'provenance.json').read_text())
        (self.out / 'source-manifest.json').write_text('{}')
        with self.assertRaisesRegex(ValueError, 'snapshot hash'):
            validate_recovery(self.out, {'provenance': provenance, 'manualReview': 'pending'})

    def test_recovery_validator_rejects_changed_preserved_annotation_bytes(self):
        provenance = json.loads((self.out / 'provenance.json').read_text())
        (self.out / self.old_frame['annotation']).write_text('tampered')
        with self.assertRaisesRegex(ValueError, 'metadata hash mismatch'):
            validate_recovery(self.out, {'provenance': provenance, 'manualReview': 'pending'})
        self.assertNotEqual((self.old / self.old_frame['annotation']).read_text(), 'tampered')

    def test_operator_approval_does_not_bypass_integrity_checks(self):
        provenance = json.loads((self.out / 'provenance.json').read_text())
        (self.out / 'source-manifest.json').write_text('{}')
        with self.assertRaisesRegex(ValueError, 'snapshot hash'):
            validate_recovery(self.out, {'provenance': provenance, 'manualReview': 'approved-by-operator'})
        with self.assertRaisesRegex(ValueError, 'review state'):
            validate_recovery(self.out, {'provenance': provenance, 'manualReview': 'automatically-approved'})

    def test_in_memory_full_validator_failure_leaves_disk_manifest_incomplete(self):
        with patch('validate_dataset.validate_dataset', side_effect=ValueError('synthetic independent audit failure')) as validate:
            result = self.writer.finish({'boundsUnchanged': True, 'protectedFilesUnchanged': True,
                                         'sourceFilesUnchanged': True, 'missedSlots': []})
        validate.assert_called_once()
        self.assertIn('independent audit failure', result['validationError'])
        self.assertEqual(json.loads((self.out / 'manifest.json').read_text())['status'], 'incomplete')


if __name__ == '__main__':
    unittest.main()
