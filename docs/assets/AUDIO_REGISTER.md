# SIGNAL ZERO · Audio asset register

Measured 2026-12-14 using FFmpeg and SHA-256. Durations are decoded sample lengths, in seconds. The eight production MP3s are 44.1 kHz. The forest WAV entry refers to the retained project copy. Main-menu background music is disabled and its asset is not included in this public source release.

## Production files

| Use | Repository path | Bytes | Seconds | SHA-256 | Modification |
| --- | --- | ---: | ---: | --- | --- |
| Drone propeller | `public/assets/audio/drone/drone_flight.mp3` | 1,311,181 | 81.888 | `ef7e2e3f9db0f3a28ce7f6d0c5b7185e583ae1b4da3b41e9f068fa89cda2c6ea` | Trimmed the quiet endpoints to 0.012–82.18 s and circularly crossfaded 280 ms from the WAV. Encoded at 128 kb/s. |
| Mission failure | `public/assets/audio/gameplay/mission_fail.mp3` | 110,803 | 5.462 | `519697cbd93d271473d7090ad9226201be764d9b9942f7b64e0081b4a026effa` | Copied supplied MP3 byte for byte. |
| Mission success | `public/assets/audio/music/mission_success.mp3` | 138,543 | 6.857 | `94586abffcdcf4feb81d0853a7a7cbe2b7382743185d2b8e121b9af65d37e60a` | Copied supplied MP3 byte for byte. |
| Rain ambience | `public/assets/audio/environment/rain_ambience.mp3` | 419,674 | 26.170 | `ce74b1cb8e74bc4fcd01d020d688ad36966b4e589482177d31093e1a3a7ccf1f` | Added 14 dB and circularly crossfaded 150 ms from the WAV. Encoded at 128 kb/s. |
| Relay placement | `public/assets/audio/gameplay/relayplacing.mp3` | 12,581 | 0.730 | `4b22d12dd4384ca323b7499206d29a06fae9da22fcab0613ff5b214963f96f87` | Kept 1.05–1.78 s from the WAV and added 10 dB. Encoded at 128 kb/s. |
| Relay retrieval | `public/assets/audio/gameplay/relay_retrieval.mp3` | 2,968 | 0.125 | `2ce538eda9075e77a667b486558a495d4cfc0e34ff789f62bdeffdb704003bc2` | Copied supplied MP3 byte for byte. |
| Scan | `public/assets/audio/gameplay/scan.mp3` | 57,303 | 3.504 | `874ad1996d07343223265b3ba83b4ab39c863257b41583a0f371b7eaf8f5c906` | Copied supplied MP3 byte for byte. |
| Interface click | `public/assets/audio/interface/uiclick.mp3` | 3,805 | 0.236 | `e24a5259a57e4f666998897f17be743bd41d2ed5df85141a0037f3db6265764b` | Copied supplied MP3 byte for byte. |
| Forest ambience | `public/assets/audio/environment/forest_ambience.wav` | 21,403,284 | 111.470 | `7672c1f8a38b0c9d1d7d519c94bc5f38c1c723d2617566a25402b116049f3465` | Existing WAV retained byte for byte. |

## Sources and originals

| Use | Creator | Source | License | Original file | Format | Bytes | Seconds | SHA-256 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | --- |
| Drone propeller | LudwigMueller | [Freesound 329523](https://freesound.org/people/LudwigMueller/sounds/329523/) | CC0 1.0 | `329523__ludwigmueller__fxlm-drone-quadrocopter-flying-close-t02-xy.wav` | WAV PCM 24-bit · 48,000 Hz · 2 ch | 23,963,656 | 83.205 | `246c4bf418d95c0dfae2470e6b27a3c93a669f20716bd9f68a58d24cf4463c7c` |
| Mission failure | Qvantor | [Freesound 879280](https://freesound.org/people/Qvantor/sounds/879280/) | CC0 1.0 | `879280__qvantor__dramatic-piano-sting.wav` | WAV PCM 24-bit · 48,000 Hz · 2 ch | 1,573,248 | 5.462 | `2cfd87292ce8205b4046520f5cbf2b2c0d71dae57ea773b8e2c0bcebe86ddd97` |
| Mission success | rocketpancake | [Freesound 582970](https://freesound.org/people/rocketpancake/sounds/582970/) | CC0 1.0 | `582970__rocketpancake__mission-successful.wav` | WAV float 32-bit · 44,100 Hz · 2 ch | 2,419,570 | 6.857 | `1dc1648276870d55b991f97afdee4dd35f69f56105df79a073b01848def1e2a9` |
| Rain ambience | soundrecorder7 | [Freesound 167034](https://freesound.org/people/soundrecorder7/sounds/167034/) | CC0 1.0 | `167034__soundrecorder7__light-rain.wav` | WAV PCM 16-bit · 44,100 Hz · 2 ch | 4,643,726 | 26.320 | `33429154b0bed03045b911bb3fbd2408f3c38e5d0e13105c7736a44e9657db61` |
| Relay placement | andy12w12w | [Freesound 572903](https://freesound.org/people/andy12w12w/sounds/572903/) | CC0 1.0 | `572903__andy12w12w__ui_sci-fi-sound.wav` | WAV PCM 24-bit · 48,000 Hz · 1 ch | 291,116 | 2.000 | `03c75b7f345911dbeebe737ceb4d91c0d38f9c00e7887860bd303a885d7a6280` |
| Relay retrieval | JoontheFloof | [Freesound 740251](https://freesound.org/people/JoontheFloof/sounds/740251/) | CC0 1.0 | `740251__joonthefloof__relay-1.wav` | WAV PCM 16-bit · 44,100 Hz · 2 ch | 22,096 | 0.125 | `a8250878fa34a273805bbfd859005c3b0c0d46e8d3c45c5eb1dec560107c4ff3` |
| Scan | SamsterBirdies | [Freesound 539957](https://freesound.org/people/SamsterBirdies/sounds/539957/) | CC0 1.0 | `539957__samsterbirdies__sonar-ping.wav` | WAV PCM 16-bit · 44,100 Hz · 1 ch | 309,076 | 3.504 | `0a16cadeaa9b645e35e489113992a11f8a2ca43a4f76bf1f6bea15374b731d4f` |
| Interface click | Jummit | [Freesound 528561](https://freesound.org/people/Jummit/sounds/528561/) | CC0 1.0 | `528561__jummit__soft-ui-button-click.ogg` | OGG Vorbis · 44,100 Hz · 1 ch | 5,124 | 0.236 | `31ab1addf6248123d106bff6ddeba9c8dcbc8e5eb5ff6a15bb8cf41dc107f16c` |
| Forest ambience | Joseph SARDIN | [BigSoundBank 97](https://bigsoundbank.com/countryside-s0097.html) | CC0 | Existing WAV | WAV PCM 16-bit · 48,000 Hz · 2 ch | 21,403,284 | 111.470 | `7672c1f8a38b0c9d1d7d519c94bc5f38c1c723d2617566a25402b116049f3465` |

The eight replacement sound-page snapshots in the clearance package display CC0 1.0. Their snapshot hashes match the package manifest. Rain is supported by the [public license evidence record](evidence/freesound-167034-cc0.md). The lossless and OGG originals stay in the supplied external archive. See [Audio Credits](AUDIO_CREDITS.md) and the [final audio handoff](../SZ-FINAL-AUDIO.md).
