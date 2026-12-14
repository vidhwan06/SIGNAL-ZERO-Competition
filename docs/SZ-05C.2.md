# SZ-05C.2 — CPU training execution and integrity audit

Operator-authorized YOLO11n training completed on 2026-12-13. The post-training audit verified the saved configuration, checkpoint identities, and frozen inputs. The training run is at [sz05c1-yolo11n-cpu-seed20261213](../runs/aura-vision/sz05c1-yolo11n-cpu-seed20261213/). The separate validation comparison is in [SZ-05C.3](SZ-05C.3.md).

## Training results

| Measure | Result |
| --- | --- |
| CPU and runtime | Intel Core i7-13650HX, eight PyTorch threads, Python 3.11.9, PyTorch 2.5.1+cpu, Ultralytics 8.3.0 |
| Training duration | 789.7103933 s (13 min 9.710 s) |
| Model load | 0.0788755 s, recorded separately |
| Epochs | 42 of 100 maximum, early stopping patience 20 |
| Best validation epoch | 22, with CSV-derived fitness 0.812918 using 0.1 × mAP50 + 0.9 × mAP50–95 |
| Epoch 22 precision / recall | 0.95616 / 0.99158 |
| Epoch 22 mAP50 / mAP50–95 | 0.99326 / 0.79288 |
| Operator-reported preprocessing / inference / postprocessing | 0.9 / 40.4 / 2.5 ms per image |
| Checkpoint sizes | 5,469,523 bytes each for best and last |

The duration and runtime metadata come from [training_summary.json](../runs/aura-vision/sz05c1-yolo11n-cpu-seed20261213/training_summary.json). [results.csv](../runs/aura-vision/sz05c1-yolo11n-cpu-seed20261213/results.csv) contains 42 consecutive epoch rows. The maximum recorded fitness at epoch 22 and the final row at epoch 42 agree with the operator’s early-stopping report. The speed figures are the operator’s training-time measurements. SZ-05C.3 records separately measured validation timings.

## Approved configuration and split isolation

The recorded command configuration in the summary and the resolved [args.yaml](../runs/aura-vision/sz05c1-yolo11n-cpu-seed20261213/args.yaml) matched [SZ-05C.1 section C](SZ-05C.1.md#c-exact-recommended-training-configuration).

| Settings audited | Effective values |
| --- | --- |
| Initialization and execution | Trusted local yolo11n.pt, detect/train, CPU FP32, AMP off, deterministic, 640 px, batch 8, workers 0, seed 20261213 |
| Optimization | AdamW, lr0 0.002, lrf 0.01, momentum 0.9, weight decay 0.0005, 3 warmup epochs, warmup bias LR 0, nbs 64, box/cls/dfl gains 7.5/0.5/1.5, linear schedule |
| Augmentation | fliplr 0.5, translate 0.05, scale 0.10, HSV 0.015/0.20/0.15. Vertical flip, rotation, shear, perspective, mosaic, mixup, copy-paste and erasing all zero |
| Run and output settings | No resume or frozen layers. Rectangular batches, multiscale, image cache and close_mosaic disabled. Validation, plots and checkpoint saving enabled. exist_ok false |

The hash-matched training entry point passed **isolate=True, include_test=False** to the runtime YAML writer and supplied that YAML to Ultralytics. The writer removes the test key before staging files and skips the test image and label directories. The saved arguments reference the temporary runtime YAML and **split=val**. The summary records **test_split_used_during_training=false**. The temporary YAML had been cleaned up by audit time. Both existing runtime-YAML tests passed, including the test that verifies staged copies exclude test and cache writes stay outside the source. The 20 test identities were read for data integrity. Training had 105 training images and 25 validation images available to the trainer.

## Artifact integrity

The operator approval record and the manifest both record **approved-by-operator**. The audit verified the exact path set, sizes and SHA-256 digests of all 765 frozen files (553,381,592 bytes), all 150 ordered split identities across 30 split-exclusive sessions and all 13 preparation hashes. The verifier parsed the UTF-8 BOM-aware JSON directly in Python and required a flat list of 765 records. This avoided Windows PowerShell’s nested-array behavior. The entry-point and four support-source hashes matched the training summary.

| Artifact | SHA-256 |
| --- | --- |
| Approved dataset manifest | **f23fa8050a1e8aa1eec4d753ad8e4d5f98ed35a9f7b362b8491870ffb0770706** |
| Dataset files inventory | 7aff2b21974d5ea306148379e4373ba15ef30a078f70dac3e851f8c14cbd80cc |
| Split identities | 4c559d7ec22a30a2d1b722cdfe14e2aca1d89323bcf321b9c82af744e01925be |
| Preparation hashes | 53d1e650afac8466743c33cccec88c8a721f64ffb300abaaec220fda92eb4435 |
| Operator approval | 68661cbf3c6d74a59b7ba675ab9a15224441dfbdb0908d8ab553fc9d9d7420fd |
| Local initialization checkpoint | 0ebbc80d4a7680d14987a577cd21342b65ecfd94632bd9a8da63ae6417644ee1 |
| Fixed pilot best.pt | **1ee87a937a3ad60e6bc3f151edc2bab161f0d94a3ef5da91a48470f7c2bd8e3a** |
| Candidate best.pt | **7fb2605ec917b6f46497ea32e1b5c588713d43f4aaa43bca2e93b9dfee1f4f9d** |
| Candidate last.pt | 16fab6d6684066cda97dcf1929ac4a92712cade821b5ec8e8329500636816619 |
| Resolved args.yaml | 3bb9f61c73c9e7841b4f7c00ceaa3a8c41fb7cfeba9ddf14b63e6a86cbd38da0 |
| results.csv | 5792316dcbc4900628713e35ab76d1c9aa996cfa9390bf6c1e1281fdf63d27cb |
| training_summary.json | fa972f33484233b6ec3dba596b3e0d2dda506e441f3ecc6fcdd35b3f3a53151f |

The candidate best.pt and resolved arguments matched both their recorded training identities and the read-back hashes. The candidate last.pt, results.csv and training_summary.json digests were measured at audit entry and rechecked through validation. The standalone dataset validator passed before the successful pilot run, between models, and after the candidate. It covered 150 images and 135 boxes. The original dataset and training artifacts were preserved.
