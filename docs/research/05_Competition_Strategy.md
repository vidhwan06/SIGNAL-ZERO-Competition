# SIGNAL ZERO — Competition Positioning and Strategy

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation  
**Prepared:** 12 December 2026 | **Status:** Internal strategy draft; organizer clarifications and final build verification pending  
**Evidence baseline:** Read-only technical audit at commit `7d68209` and initial player experience.

## 1. Positioning and central message

**Tagline:** When the world loses its voice, you become its connection.

SIGNAL ZERO — Beyond the Last Tower is a browser-based 3D humanitarian exploration and network-strategy game. Players operate a drone in a fictional disaster-affected mountainous region, discover isolated sites, and restore a communication path to base using limited relays and battery. The main gameplay challenge is building a functioning network, not simply reaching a destination.

Our competition pitch should connect the real-world problem to the player's actions: disrupted communications isolate communities; players experience the trade-offs of restoring a network; AURA supports decisions without removing player agency. The intended outcome is awareness of communication resilience, not validated real-world rescue effectiveness.

## 2. Internal competition priorities

These priorities are team recommendations, not official judging criteria or scoring weights.

| Priority | Area | Evidence to prepare | Owner |
|---|---|---|---|
| Critical | Stable playable game | Complete mission, restart and failure recovery on the intended demo build | Development team; research/testing verification |
| Critical | Competition compliance | Eligible Intel Windows devices, confirmed AI rules and submission format | Research lead with whole team |
| Critical | Meaningful AI contribution | Demonstrable AURA behavior and verified learned-model integration if completed | Development team |
| High | Intel technology | Actual local inference, device details and measured results if available | Development team; research lead documents evidence |
| High | Social purpose | Credible disaster connectivity case study and SDG 9/11 mapping | Research lead |
| High | Originality | Comparative mechanics and a clear demonstration of network strategy | Research lead |
| High | Presentation and demo | Concise narrative, legible screenshots, rehearsed demonstration and backup video | Research lead with whole team |
| High | Visual polish | Readable HUD, smooth navigation, clear feedback and stable rendering | Development team |

The poster emphasizes on-device AI, privacy/security, battery efficiency and performance. OpenVINO and specific hardware acceleration or AI metrics are not explicitly mandatory in the supplied poster. Confirm exact requirements with the organizers; do not treat our recommended implementation choices as official rules.

## 3. Presentation narrative

1. **Problem:** A disaster can disrupt essential communications and isolate communities. Use one verified case study and cite its source.
2. **Solution:** Introduce the game, player role and communication-restoration objective.
3. **Gameplay:** Explain scanning, terrain-aware relay placement, network reachability and finite resources.
4. **Intelligence:** Show AURA's recommendation and explanation. Distinguish deterministic guidance from learned computer vision.
5. **Intel:** Show local model inference and reproducible measurements only if verified on the final build; otherwise present the work accurately as research or incomplete integration.
6. **Originality:** Contrast the emphasis on building communication paths with related drone rescue and disaster education games.
7. **Impact:** Explain intended learning outcomes, SDG alignment, limitations and next steps.

Avoid opening with a long technology-stack list. Let the player experience establish why the technology matters.

## 4. Proposed four-minute live demonstration

This is a rehearsal plan, not the organizer's prescribed duration. The timings total 240 seconds and should be revised when official limits are known.

| Time | Action | Expected visible evidence |
|---|---|---|
| 0:00–0:20 | Introduce the disaster and game objective | Briefing/title; clear humanitarian purpose |
| 0:20–0:50 | Launch drone and orient the player | Flight, terrain, battery and relay HUD |
| 0:50–1:20 | Locate and scan one site | Discovery counter changes; scan is simulated, not actual RF detection |
| 1:20–2:00 | Show AURA guidance | Recommended position, rationale and estimated cost |
| 2:00–2:40 | Deploy relay and demonstrate connectivity | Link lines and connected-site counter; use a rehearsed feasible route |
| 2:40–3:40 | Present AI/Intel evidence if verified | Live inference or recorded reproducible results, hardware and limitations |
| 3:40–4:00 | Conclude | Educational purpose, SDG alignment and take-away |

A single relay may not be sufficient from the chosen position. Rehearse the complete route on the final build and adjust the sequence. If time permits, show an unsuccessful placement or terrain obstruction and explain why. Keep a full mission-completion recording as supplementary evidence. If live learned inference is unavailable, replace that segment with honest explanation of deterministic AURA and the actual research pipeline; confirm whether this satisfies competition rules.

## 5. Evidence to request from the development team

| Evidence | Minimum information |
|---|---|
| Final build | Git commit/tag, launch steps, supported browser and known limitations |
| Gameplay | Screenshots of mission briefing, discovery, AURA, relay network and mission outcome; short recording of a complete run |
| ML model | Model architecture, class definitions, dataset provenance and split sizes, training setup, checkpoint identity and held-out evaluation metrics |
| OpenVINO | Actual model conversion/inference path, runtime version, device selected, CPU/GPU/NPU identification and output verification |
| Performance | Hardware and software versions, input shape, batch size, warm-up and measured iterations, latency statistics and units; comparable baseline for any speedup claim |
| Originality and licensing | Source and license of third-party models, libraries, assets, AI-generated content and attribution requirements |
| Testing | Executed test commands, results, final build identifier and gameplay bug status |

At commit `7d68209`, the technical audit supports deterministic AURA guidance, synthetic dataset tooling and offline training scripts, plus a standalone OpenVINO smoke script. It does not verify detector training results, live ML inference or detector acceleration. A commit title alone is not sufficient evidence. The relay-policy feasibility report is useful as an exploratory negative result, not a successful trained-model evaluation.

## 6. Claim guardrails and fallback plan

- Do not claim the world's first game of its kind, actual RF detection, real disaster recognition or real rescue effectiveness.
- Do not claim proven educational improvement, privacy guarantees, battery savings, NPU usage or speedup without appropriate measurements and evidence. Simulated drone battery is not laptop energy efficiency.
- Describe AURA as rule-based decision support until a learned component is verified. Specify whether a vision model runs inside the playable game, in a separate local process or offline only.
- If the live demo fails, use a local recording of the verified final build and explain the issue. Confirm whether recorded fallback demonstrations are permitted.
- If AI/Intel integration is incomplete, report exactly what is working and what is experimental; escalate any potential eligibility issue to the team and organizers before submission.
- Keep a local presentation, playable build or launch instructions, and video backup on an eligible device; test offline only if supported and required. Never imply an offline capability that was not tested.

## 7. Proposed preparation schedule (IST)

| Date | Research/testing deliverables | Development coordination |
|---|---|---|
| 12 Dec | Requirements, research, competitor analysis, originality and strategy; start report and slide outline | Confirm platform compliance and AI requirements; share static QA concerns |
| 13 Dec | Draft report, slides, speaker notes, Q&A and test cases | Request feature updates and verified results; rehearse current build |
| 14 Dec | Update technical documentation, run final gameplay QA, finalize PPT and record demo when build is stable | Agree final build identifier, collect ML/Intel evidence, resolve critical bugs; aim for evening internal handoff |
| 15 Dec | Check all required files, access permissions and submission confirmation before 12 PM | Verify submitted build/version and retain confirmation |
| 16–17 Dec | If shortlisted, rehearse and prepare final demonstration | Confirm Intel office logistics and device requirements |

The submission deadline is 15 December 2026 at 12 PM per supplied event material. Finalists are announced on 16 December (7 PM in the supplied announcement); finale is 17 December at Intel office. The schedule is an internal target and depends on teammate progress and organizer confirmation.

## 8. Readiness gates and ownership

- [ ] Organizer confirms CPU eligibility, AI/Intel rules, allowed tools and deliverable requirements.
- [ ] Every teammate confirms development/testing platform compliance; intended final demo device verified.
- [ ] Development team provides final commit and evidence of implemented features.
- [ ] Research lead re-audits changes since `7d68209` and updates technical claims.
- [ ] Test Relay Site 04 transit behavior, undiscovered-state visibility, AURA guidance and mission success/failure on final build; send findings to developers instead of editing game code.
- [ ] Verify dataset and live inference if shown; collect measured results or label them unavailable.
- [ ] Complete slides, speaker notes, source attribution and rehearsal.
- [ ] Record backup demo, confirm file/URL access and submit on time.

Research contributions are limited to documentation and testing reports on the `research` branch under `docs/research/`. Source code, dependencies, assets and configuration remain owned by the development team. A separate integration or merge requires team agreement.

## 9. Sources and related documents

- Supplied Game for Good 2026 event poster and text announcement; registration: https://forms.gle/B2FeUPsQvNJdqwiUA
- `01_Competition_Requirements.md` — confirmed rules, compliance and pending questions.
- `02_Social_Impact_Research.md` — case studies, SDG mapping and research references.
- `03_Competitor_Analysis.md` — preliminary comparative review and source links.
- `04_Originality_Analysis.md` — differentiation, claim boundaries and references.
- Supplied OpenCode read-only technical report at `7d68209`, especially sections 3–7.

**Scope:** This is an internal strategy and rehearsal plan. It does not certify competition eligibility, technical performance or originality. Update it when official rules and final implementation evidence are available.
