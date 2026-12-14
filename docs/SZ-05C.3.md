# SZ-05C.3 — Representative validation comparison

**Validation complete. Recommend advancing the candidate to a separate checkpoint-selection and held-out evaluation step, with distant recall recorded as an unmet objective.** At the fixed operating point the candidate matched 21 of 22 buildings, compared with zero for the fixed pilot. Both models missed the only distant building. The checkpoint selection record, held-out evaluation, OpenVINO export and production promotion remain pending.

## Protocol and execution

Executed the [SZ-05C.1 validation protocol](SZ-05C.1.md#validation-comparison--no-test-metrics) sequentially, pilot first, on the same 25 frozen validation images containing 22 labeled buildings and five negatives. Both used the Intel Core i7-13650HX CPU, Python 3.11.9, PyTorch 2.5.1+cpu, Ultralytics 8.3.0, 640 px, batch 8 and workers 0. Ultralytics used confidence 0.001 and NMS IoU 0.60 for curve metrics. The fixed predictions used confidence 0.25 and NMS IoU 0.60 with greedy one-to-one matching at IoU 0.50.

The first pilot attempt stopped before validation batches when the Windows sandbox denied creation of a named pipe for Ultralytics’ label-cache thread pool. Its documented output directory remains in place without a metrics report. With authorization, both evaluations ran offline outside the sandbox. The pilot used a fresh **sz05c1-pilot-validation-retry** directory, and the candidate used the documented **sz05c1-candidate-validation** directory. Ultralytics and Matplotlib used temporary configuration directories, with the existing local Arial copied for the run.

| Measured time | Pilot | Candidate |
| --- | ---: | ---: |
| Evaluation command wall time | 17.213 s | 15.526 s |
| Ultralytics validation call | 3.331 s | 1.900 s |
| Preprocessing / inference / postprocessing per image | 1.4 / 41.9 / 4.0 ms | 1.6 / 39.7 / 1.6 ms |

The successful sequence, including integrity verification before, between and after the runs, took **57.570 s**. It excludes the failed sandbox attempt, approval waiting time and reporting. Token usage was unavailable.

## Side-by-side results

| Measure | Fixed pilot | Candidate |
| --- | ---: | ---: |
| Curve precision | 0.000933 | 0.956286 |
| Curve recall | 0.318182 | 0.994583 |
| mAP50 | 0.000987 | 0.993261 |
| mAP50–95 | 0.000177 | 0.780965 |
| Fixed TP / FP / FN | 0 / 3 / 22 | 21 / 1 / 1 |
| Fixed precision / recall | 0 / 0 | 0.954545 / 0.954545 |
| Distant recall | 0/1 (0%) | 0/1 (0%) |
| Medium recall | 0/6 (0%) | 6/6 (100%) |
| Near recall | 0/15 (0%) | 15/15 (100%) |
| Occluded recall | 0/19 (0%) | 18/19 (94.7%) |
| Clipped recall | 0/3 (0%) | 3/3 (100%) |
| Negative images with ≥1 FP | 0/5 | 0/5 |
| Total FP on negative images | 0 | 0 |

The pilot’s curve recall comes from the low-confidence sweep. Its three predictions at confidence 0.25 all missed the required IoU. The candidate’s epoch-22 training-validation mAP50–95 was 0.79288 under the training run’s settings. The standalone protocol measured 0.780965. Use the standalone comparison values for the engineering decision. Size bins use the ground-truth short side at 640 px (distant 8–<16, medium 16–<40, near ≥40). Occluded and clipped strata can overlap the size bins and each other.

## Failure analysis

- **Shared distant miss, f136-a2 GT1.** The occluded building’s ground-truth box is about 11.2 × 8.0 px in model space (100 visible, six occluded source samples). Neither model produced an overlapping box at the fixed confidence. The candidate matched the other building at IoU 0.855. The pilot’s oversized box around that other building scored confidence 0.459 and IoU 0.136, producing one FP and leaving both objects unmatched.
- **Candidate’s sole FP, f135-a1.** The candidate’s confidence-0.671 box matched the partly occluded near building at IoU 0.636 and extended left into foreground foliage. A second, wider box extended into the tree canopy at confidence 0.421 and had IoU 0.308 against that building. Greedy matching had already assigned the building, so the secondary box appears with IoU 0 in the evaluator’s unmatched-GT field. The preview and geometric overlap support describing it as an oversized overlapping detection.
- **Clipped localization, f108-a0 GT0.** The candidate matched the right-edge building at confidence 0.888, IoU 0.646. Its box ended about 15 px above the ground-truth bottom. The source annotation recorded 47 visible and 55 occluded samples. The candidate also matched the medium building at IoU 0.875. The pilot left the clipped building untouched and placed an oversized box around the medium building at confidence 0.783, IoU 0.250.
- **Remaining pilot FP, f107-r1-a0.** The pilot’s confidence-0.439 box was wider than the medium building and achieved IoU 0.244. The candidate matched the object at IoU 0.846. Across the 20 positive frames, the pilot produced no fixed-confidence prediction on 17. The three predictions on the other positive frames all overlapped buildings at IoUs below 0.25.
- **Medium and near localization.** All six candidate medium matches had IoU ≥0.75, with median 0.893. Thirteen of 15 near matches had IoU ≥0.75, with median 0.901. The two lower-IoU near matches were f135-a1 and f108-a0, detailed above. The pilot had no medium or near match at the official 0.50 operating point. The ≥0.75 figures summarize saved matched-box IoUs and leave the evaluation settings intact.

### Per-image comparison

Counts are TP / FP / FN. Each row with zero ground truth is one of the five negative frames. All five have zero predictions for both models.

| Image | Ground truth | Pilot | Candidate |
| --- | ---: | ---: | ---: |
| f015-a3 | 1 | 0/0/1 | 1/0/0 |
| f016-a0 | 1 | 0/0/1 | 1/0/0 |
| f017-a0 | 1 | 0/0/1 | 1/0/0 |
| f018-a0 | 1 | 0/0/1 | 1/0/0 |
| f028-a0 | 0 | 0/0/0 | 0/0/0 |
| f045-a6 | 1 | 0/0/1 | 1/0/0 |
| f046-a0 | 1 | 0/0/1 | 1/0/0 |
| f047-a0 | 1 | 0/0/1 | 1/0/0 |
| f048-a0 | 1 | 0/0/1 | 1/0/0 |
| f058-a0 | 0 | 0/0/0 | 0/0/0 |
| f075-a6 | 1 | 0/0/1 | 1/0/0 |
| f076-a0 | 1 | 0/0/1 | 1/0/0 |
| f077-a2 | 1 | 0/0/1 | 1/0/0 |
| f078-r1-a1 | 1 | 0/0/1 | 1/0/0 |
| f088-a1 | 0 | 0/0/0 | 0/0/0 |
| f105-a0 | 1 | 0/0/1 | 1/0/0 |
| f106-a0 | 1 | 0/0/1 | 1/0/0 |
| f107-r1-a0 | 1 | 0/1/1 | 1/0/0 |
| f108-a0 | 2 | 0/1/2 | 2/0/0 |
| f118-a3 | 0 | 0/0/0 | 0/0/0 |
| f135-a1 | 1 | 0/0/1 | 1/1/0 |
| f136-a2 | 2 | 0/1/2 | 1/0/1 |
| f137-a0 | 1 | 0/0/1 | 1/0/0 |
| f138-r1-a0 | 1 | 0/0/1 | 1/0/0 |
| f148-a0 | 0 | 0/0/0 | 0/0/0 |

## Evidence and decision

Both reports bind the verified pilot and candidate hashes to the same approved manifest. The post-training audit reverified all 765 dataset files, 13 preparation inputs, 150 ordered split identities and checkpoint bytes. The output review checked that each report contains only validation results, all per-image counts reconcile, both models have identical image order and ground-truth boxes, and each has 25 previews. Four previews covering the candidate’s miss and principal localization failures were visually checked, including the pilot’s corresponding f108-a0 preview. [Training audit and full checkpoint identities](SZ-05C.2.md#artifact-integrity)

| Run | Evidence | Metrics SHA-256 |
| --- | --- | --- |
| Pilot | [Metrics](../runs/aura-vision/sz05c1-pilot-validation-retry/metrics.json), [predictions](../runs/aura-vision/sz05c1-pilot-validation-retry/per-image/validation.json), [previews](../runs/aura-vision/sz05c1-pilot-validation-retry/previews/validation/) | ed4fc59677445e4649b7e1e09f1fa331ee058160c6f2367090c9932a587d7552 |
| Candidate | [Metrics](../runs/aura-vision/sz05c1-candidate-validation/metrics.json), [predictions](../runs/aura-vision/sz05c1-candidate-validation/per-image/validation.json), [previews](../runs/aura-vision/sz05c1-candidate-validation/previews/validation/) | c465c7394216431ed53f3ed3e53c1883a421e39381c04f1ba2fc771d55e67752 |

The candidate meets the current-scene and occluded recall objectives and improves medium/near localization at the fixed operating point. The negative-FP objective is met in this sample. The distant recall objective is unmet, so the candidate meets the engineering objectives in part. Recommend freezing the verified best.pt as the candidate alongside the fixed pilot in a separate checkpoint-selection step, then conducting the single authorized held-out evaluation. The validation set covers one distant object, five negatives and the same three houses/layout represented in the training corpus. Independence from historical pilot training images was not established. This evidence supports advancing to the next evaluation gate.

Competition eligibility remains open for the i7-13650HX versus Core Ultra guidance, the RTX 4050 browser capture adapter, and organizer permissions for pretrained weights, remote tooling, and other development hardware or services. CPU-only training and validation establish how these workloads ran. Release licensing remains unresolved for Ultralytics’ AGPL-3.0 terms, pretrained weights and reused assets, including vegetation provenance. The organizer and licensing review remain separate gates. [Recorded competition requirements](research/01_Competition_Requirements.md)
