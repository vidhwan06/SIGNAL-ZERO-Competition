# SZ-05C.4 — Frozen checkpoint selection and held-out evaluation

**Held-out evaluation complete. Recommend advancing the frozen candidate to the OpenVINO export authorization gate.** On 20 held-out frames the candidate matched 17 of 18 buildings, with zero false positives at the fixed operating point. The fixed pilot matched zero and produced five false positives. The candidate’s mAP50–95 fell from 0.780965 on validation to 0.700026 on test. The sole candidate miss was a small, heavily occluded distant building.

## Selection and execution

The operator accepted [SZ-05C.3 validation](SZ-05C.3.md) and explicitly authorized selection and the one held-out evaluation of each checkpoint. The accepted validation metrics and per-image files matched their recorded SHA-256 digests. The candidate was the epoch-22 best.pt chosen by validation fitness as documented in [SZ-05C.2](SZ-05C.2.md#training-results). The historical pilot best.pt was the fixed comparator.

The [selection record](../runs/aura-vision/sz05c1-checkpoint-selection.json) was created exclusively at **2026-12-13 17:36:30.615841 UTC** and verified by read-back before either held-out command. Its bytes, paths and bound digests were rechecked between and after the runs.

| Identity | SHA-256 |
| --- | --- |
| Selection record | e704fb03aecdaa0a36b2cb82d0bf1e83ea51b3ffaca0fd3e338f393b5b6e25bc |
| Candidate best.pt | 7fb2605ec917b6f46497ea32e1b5c588713d43f4aaa43bca2e93b9dfee1f4f9d |
| Fixed pilot best.pt | 1ee87a937a3ad60e6bc3f151edc2bab161f0d94a3ef5da91a48470f7c2bd8e3a |
| Approved manifest | f23fa8050a1e8aa1eec4d753ad8e4d5f98ed35a9f7b362b8491870ffb0770706 |

Ran [the documented held-out commands](SZ-05C.1.md#freeze-selection-then-one-independent-held-out-test-evaluation) once per model, candidate first, using the existing Windows Python 3.11.9 environment on an Intel Core i7-13650HX. Both used PyTorch 2.5.1+cpu, Ultralytics 8.3.0, CPU, 640 px, batch 8 and workers 0. Curve evaluation used confidence 0.001 and NMS IoU 0.60. Fixed predictions used confidence 0.25 and NMS IoU 0.60, with greedy one-to-one matching at IoU 0.50. The commands ran with approval outside the Windows sandbox to permit Ultralytics’ local named-pipe creation. The existing offline guard remained active. Ultralytics and Matplotlib used temporary configuration directories with the existing local Arial installed into the temporary Ultralytics directory. Both evaluators wrote to fresh documented paths.

## Held-out comparison

The test split contains 20 images, 15 positive frames and five negative frames, with 18 ground-truth boxes. Curve metrics and fixed-confidence counts come from the two passes defined by the evaluator.

| Measure | Fixed pilot | Candidate |
| --- | ---: | ---: |
| Curve precision | 0.000333 | 0.997019 |
| Curve recall | 0.111111 | 0.944444 |
| mAP50 | 0.003685 | 0.945077 |
| mAP50–95 | 0.000554 | 0.700026 |
| Fixed TP / FP / FN | 0 / 5 / 18 | 17 / 0 / 1 |
| Fixed precision | 0/5 (0%) | 17/17 (100%) |
| Fixed recall | 0/18 (0%) | 17/18 (94.4%) |
| Distant recall | 0/3 | 2/3 (66.7%) |
| Medium recall | 0/3 | 3/3 (100%) |
| Near recall | 0/12 | 12/12 (100%) |
| Occluded recall | 0/17 | 16/17 (94.1%) |
| Clipped recall | 0/3 | 3/3 (100%) |
| Negative frames with ≥1 FP | 1/5 (20%) | 0/5 (0%) |
| Total FP on negative frames | 1 | 0 |

Size bins use the 640-space ground-truth short side. Distant covers 8 to <16 px, medium covers 16 to <40 px, and near covers ≥40 px. Occlusion uses positive visible and occluded source-sample counts. Clipping comes from the source flag. These two strata can overlap size bins and each other.

| Measured time | Fixed pilot | Candidate |
| --- | ---: | ---: |
| Evaluation command wall time | 14.693 s | 16.080 s |
| Ultralytics curve-validation call wall time | 1.709 s | 2.949 s |
| Preprocess / inference / postprocess per image | 1.1 / 39.9 / 4.3 ms | 1.2 / 40.3 / 1.3 ms |

The per-image timings are the evaluator’s Ultralytics console measurements for the curve-validation pass. The successful selection and sequential evaluation, including full integrity checks before, between and after the runs, took **55.618 s**. This excludes preliminary inspection, approval waiting time and reporting. Token usage was unavailable.

## Validation-to-test comparison

| Measure | Pilot validation → test | Candidate validation → test |
| --- | --- | --- |
| Curve precision | 0.000933 → 0.000333 | 0.956286 → 0.997019 |
| Curve recall | 0.318182 → 0.111111 | 0.994583 → 0.944444 |
| mAP50 | 0.000987 → 0.003685 | 0.993261 → 0.945077 |
| mAP50–95 | 0.000177 → 0.000554 | 0.780965 → 0.700026 |
| Fixed TP / FP / FN | 0/3/22 → 0/5/18 | 21/1/1 → 17/0/1 |
| Fixed precision / recall | 0% / 0% → 0% / 0% | 95.5% / 95.5% → 100% / 94.4% |
| Distant recall | 0/1 → 0/3 | 0/1 → 2/3 |
| Medium recall | 0/6 → 0/3 | 6/6 → 3/3 |
| Near recall | 0/15 → 0/12 | 15/15 → 12/12 |
| Occluded recall | 0/19 → 0/17 | 18/19 → 16/17 |
| Clipped recall | 0/3 → 0/3 | 3/3 → 3/3 |
| Negative frames with FP | 0/5 → 1/5 | 0/5 → 0/5 |

The candidate’s mAP50 fell 4.82 percentage points and mAP50–95 fell 8.09 points. Fixed recall fell 1.01 points and fixed precision rose 4.55 points. The candidate retained all medium, near and clipped matches, and the counts support improved distant performance over the pilot on this test split. The validation objective remains unmet on the one distant validation example, and one of the three distant test objects was missed. The pilot’s small AP gains leave it near zero on both splits with zero fixed-confidence matches.

## Per-image failure analysis

- **f080-a4 GT0, shared miss.** The distant, occluded ground-truth box measured 17.4 × 10.6 px, with 34 visible and 69 occluded source samples. Both models had zero overlapping predictions at confidence 0.25. The candidate matched the nearby GT1 at confidence 0.967 and IoU 0.882. Its two other distant matches were f110-a2 GT0 (confidence 0.967, IoU 0.837) and f139-a0 GT1 (confidence 0.960, IoU 0.817).
- **f081-a0, lowest candidate match IoU.** Large foreground leaves obscured the near building (48 visible, 47 occluded source samples). The candidate’s box covered the visible portion and only just passed the IoU gate at 0.505 (confidence 0.619). The pilot’s substantially larger box achieved IoU 0.131 and confidence 0.472.
- **Other candidate localization.** The medium building on f020-a0 matched at IoU 0.738, with a slight down-and-right displacement. Overall, 11 of 12 near matches, two of three medium matches, both distant matches and all three clipped matches reached IoU ≥0.75 in the saved detections. This is a descriptive read-back of saved box overlaps.
- **Remaining pilot localization failures.** The pilot produced oversized boxes on f049-a0 (confidence 0.325, IoU 0.216), f109-a0 (0.386, 0.127) and f110-a2 (0.266, 0.198). The f110-a2 box overlapped the distant label and left the near label untouched. Across the 15 positive frames the pilot had no fixed-confidence detections on 11. Its four boxes on positive frames all fell below IoU 0.50.
- **Negative f119-a0.** The pilot placed a confidence-0.289 box over a tree-lined hillside. This was the only false positive on a negative frame. Both models produced zero boxes on f029-a0, f059-r1-a0, f089-a1 and f149-a0. The candidate also produced zero boxes on f119-a0.

| Frame | Ground truth | Fixed pilot TP/FP/FN | Candidate TP/FP/FN |
| --- | ---: | ---: | ---: |
| f019-a0 | 1 | 0/0/1 | 1/0/0 |
| f020-a0 | 1 | 0/0/1 | 1/0/0 |
| f021-a1 | 1 | 0/0/1 | 1/0/0 |
| f029-a0 | 0 | 0/0/0 | 0/0/0 |
| f049-a0 | 1 | 0/1/1 | 1/0/0 |
| f050-a0 | 1 | 0/0/1 | 1/0/0 |
| f051-r1-a0 | 1 | 0/0/1 | 1/0/0 |
| f059-r1-a0 | 0 | 0/0/0 | 0/0/0 |
| f079-a0 | 1 | 0/0/1 | 1/0/0 |
| f080-a4 | 2 | 0/0/2 | 1/0/1 |
| f081-a0 | 1 | 0/1/1 | 1/0/0 |
| f089-a1 | 0 | 0/0/0 | 0/0/0 |
| f109-a0 | 1 | 0/1/1 | 1/0/0 |
| f110-a2 | 2 | 0/1/2 | 2/0/0 |
| f111-a0 | 1 | 0/0/1 | 1/0/0 |
| f119-a0 | 0 | 0/1/0 | 0/0/0 |
| f139-a0 | 2 | 0/0/2 | 2/0/0 |
| f140-a0 | 1 | 0/0/1 | 1/0/0 |
| f141-a3 | 1 | 0/0/1 | 1/0/0 |
| f149-a0 | 0 | 0/0/0 | 0/0/0 |

## Integrity and retained evidence

Checks passed before selection, between evaluations and after the pilot. They covered the exact set, sizes and SHA-256 digests of all **765 frozen dataset files (553,381,592 bytes)**, all **150 ordered split identities**, the **13 preparation hashes**, the manifest and both checkpoint identities. The verifier read the BOM-aware inventory JSON directly in Python to avoid Windows PowerShell nesting. The standalone dataset validator passed at all three points with 150 images and 135 boxes. The accepted validation artifacts still match their recorded hashes.

Both reports contain only test results and bind to the selected checkpoint and approved manifest. All 20 per-image rows use the same test image order and ground-truth boxes. Matching and stratum counts reconcile with the saved totals. Each run retained 20 previews. Five previews were visually reviewed for the distant miss, the two distant hits, the lowest-IoU candidate match and the negative-frame pilot FP.

| Run | Retained evidence | Metrics SHA-256 | Per-image predictions SHA-256 |
| --- | --- | --- | --- |
| Fixed pilot | [Metrics](../runs/aura-vision/sz05c1-pilot-test-final/metrics.json), [predictions](../runs/aura-vision/sz05c1-pilot-test-final/per-image/test.json), [previews](../runs/aura-vision/sz05c1-pilot-test-final/previews/test/) | 7abdc1cc989338dd3d9a9ebb5c0f07dd3bb472b7cfe60a0ad05ad8579eed7d97 | 09893472cfa2e67b0e884d0a323704005845d2ec37758aa6d5555ee07525e3de |
| Candidate | [Metrics](../runs/aura-vision/sz05c1-candidate-test-final/metrics.json), [predictions](../runs/aura-vision/sz05c1-candidate-test-final/per-image/test.json), [previews](../runs/aura-vision/sz05c1-candidate-test-final/previews/test/) | dbc6ae633012cfb63d8ff2073778404eda55b3816a6fd65b6dfaa3298daf7104 | ea9e333c58854a321a06c20b3585a7ed2a1e318e171f6adb23a3266bca7a9824 |

## Export gate and limitations

The held-out results support exporting the frozen candidate once the operator authorizes OpenVINO export. The export phase should check prediction parity and measure latency in the intended runtime with the approved operating point. The selected checkpoint stays fixed. Production promotion remains a separate gate.

The test is small, with 20 frames, three distant objects and five negatives. All splits depict the same three houses and settlement layout. The zero candidate false positives are a sample observation, and transfer to other settlements remains unverified. Separation from the historical pilot’s training images has not been established.

Competition eligibility remains unresolved for the i7-13650HX versus Core Ultra guidance, RTX 4050 browser capture, and organizer permissions for pretrained weights, remote tooling and other hardware or services. Release licensing remains unresolved for Ultralytics’ AGPL-3.0 terms, the weights and reused assets, including vegetation provenance. [Recorded competition requirements](research/01_Competition_Requirements.md)
