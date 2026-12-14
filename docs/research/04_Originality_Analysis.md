# SIGNAL ZERO — Originality and Unique Selling Points

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation  
**Prepared:** 12 December 2026 | **Status:** Preliminary originality assessment  
**Implementation baseline:** Read-only technical report at commit `7d68209`; final build verification pending.

## 1. Originality statement

SIGNAL ZERO — Beyond the Last Tower is a browser-based 3D humanitarian drone game in which players restore communications to isolated communities in a fictional mountainous region. Its proposed differentiation is the combination of drone exploration, terrain-aware communication networks, constrained relay placement and explainable decision support. Communication restoration is the mission success condition, not merely a narrative setting.

Drone rescue, reconnecting communities, disaster education and resource management are established game concepts. The originality argument therefore rests on how these mechanics are combined and implemented, not on a claim that each mechanic is unprecedented.

## 2. Comparison with related games

| Related game | Published emphasis | SIGNAL ZERO positioning |
|---|---|---|
| Rescue Drone Simulator: Second Chance [1] | Emergency drone operations, phone signal tracking and delivery of medical kits | Build a connected relay network back to base as the central objective. |
| Harmattan: Rapid Response [2] | Drone response operations, equipment selection and route planning | Emphasize the placement and connectivity of ground relays under terrain and resource constraints. |
| Death Stranding [3] | Reconnecting isolated communities in a post-collapse world | Make local communication-network topology a drone-based tactical puzzle. |
| Stop Disasters! [4] | Disaster risk reduction through community planning and preparedness | Focus on the post-disaster communication recovery stage through interactive flight and relay deployment. |

The comparison is based on published descriptions, not hands-on testing or an exhaustive market or intellectual-property search. Features not described in competitor materials cannot be assumed absent. See `03_Competitor_Analysis.md` for the broader comparison.

## 3. Ranked unique selling points

| Rank | Selling point | Evidence at baseline | Suggested demonstration |
|---|---|---|---|
| 1 | Communication restoration as the win condition | `src/mission.ts`: all three sites must be discovered and connected to base | Show connection count changing after a relay is placed. |
| 2 | Terrain-aware network puzzle | `src/mission.ts`: range, sampled terrain line of sight and graph reachability | Compare an obstructed or ineffective link with a successful link. |
| 3 | Explainable AURA guidance | `src/intelligence.ts`, `src/App.tsx`: deterministic candidate search, ranking, explanations and cost estimates | Display a recommendation, then show the player choosing and deploying a relay. |
| 4 | Meaningful resource trade-offs | `src/mission.ts`: finite battery, relay inventory and action costs | Show a scan or relay deployment consuming resources and influencing choices. |
| 5 | Synthetic vision research | `src/vision-dataset.ts`, `src/vision-export.ts`, `ai/training/`: dataset tooling and offline training/evaluation scripts | Show validated sample images and labels only after checking the actual export. |
| 6 | Intel on-device AI research | `ai/benchmarks/openvino_smoke.py`: standalone untrained MLP smoke benchmark script | Promote to a final selling point only after verifying actual model inference and target-device measurements. |

Rankings are proposed competition priorities, not measured user preferences or official judging weights. Source implementation is not equivalent to successful runtime validation.

## 4. How the mechanics reinforce the social purpose

- Discovering isolated sites introduces the problem of locating communities when communications are disrupted. The present scan is a simulated proximity check, not a real RF detector.
- Relay deployment illustrates the need for a continuous communication path, rather than simply flying to a destination.
- Terrain occlusion shows why geography matters for connectivity. The simplified line-of-sight model is not an engineering-grade radio propagation model.
- Battery and inventory constraints encourage resource-aware planning, while AURA gives advice without taking control away from the player.
- Success is defined by restoring the simulated network, connecting the player's choices directly to the humanitarian theme.

The intended outcome is awareness and learning. Real-world rescue effectiveness, improved knowledge retention and actual disaster-response performance have not been demonstrated.

## 5. Technical originality and research integrity

At the audited commit, live AURA is a deterministic search and ranking system, not a trained machine-learning model. Its recommendation may miss placements that only become beneficial after a later relay. A separate relay-policy pilot records 30 valid scenarios out of 100 attempted, one heuristic-versus-rollout top-choice disagreement and no meaningful gains. This supports reporting an exploratory negative result, not claiming a trained or superior relay-placement model.

AURA Vision contains a synthetic building-detection capture/export pipeline and YOLO11n training and evaluation scripts. No trained checkpoint, recorded detector evaluation metrics or live vision inference were verified in the audited commit. The separate OpenVINO smoke script is not evidence of an accelerated detector or game integration.

Before the final submission, update this section with the exact final commit, actual trained-model evaluation results, inference integration evidence, target hardware, benchmark methodology and known limitations, as available.

## 6. Claims for presentation and judging

**Supported as a description of the audited implementation:**

- A 3D drone exploration game centered on restoring a simulated communication network.
- Terrain-aware relay connectivity and limited resources create a strategic decision-making challenge.
- Rule-based AURA provides explainable placement recommendations while the player remains in control.
- Synthetic computer vision and Intel OpenVINO research are being explored separately from the current playable guidance system.

**Avoid until independently verified:**

- World's first or only drone rescue / communication restoration game.
- Autonomous AI drone, real distress signal detection or real-world rescue capability.
- Trained detector accuracy, live ML inference, Intel NPU usage or OpenVINO speedup.
- Optimal relay placement, realistic radio propagation or proven educational outcomes.
- Originality of all third-party assets or models without checking provenance and licenses.

## 7. Judge-ready pitch

SIGNAL ZERO turns disaster connectivity into a playable challenge. Rather than simply reaching an isolated site, players must discover communities and construct a functioning communication path back to base. Terrain, finite battery and a limited number of relays create meaningful trade-offs, while AURA explains potential placement decisions. Our game combines exploration and network strategy to raise awareness of communication resilience.

**Proposed tagline:** Restore the signal. Reconnect the world.

**Likely judge question:** How is this different from other drone rescue games?

**Answer:** Drone rescue is an established genre. Our focus is the network itself: the mission succeeds when isolated sites are connected to base through a terrain-aware communication graph. Players must consider where relays belong and how to conserve resources, with AURA offering explainable recommendations. This specific combination is our differentiation; we do not claim that all individual mechanics are new.

## 8. Final originality validation checklist

- [ ] Verify each advertised feature against the final playable build and commit.
- [ ] Capture a successful network restoration sequence and an example of ineffective placement.
- [ ] Recheck Relay Site 04 and undiscovered-site handling flagged in the static audit.
- [ ] Verify AURA behavior, explanations and limitations.
- [ ] Confirm actual AI and OpenVINO results before adding performance or accuracy claims.
- [ ] Check provenance and license compliance for game assets, libraries, pretrained weights and third-party code; document acknowledgments.
- [ ] Confirm organizer rules concerning AI tools, pretrained models and originality.
- [ ] Avoid absolute novelty claims; retain competitor references in the final presentation.

## 9. References

Public descriptions checked on 12 December 2026:

1. Rescue Drone Simulator: Second Chance — developer listing, Steam: https://store.steampowered.com/app/4498520/Rescue_Drone_Simulator_Second_Chance/
2. Harmattan: Rapid Response — developer page and devlogs: https://nordaxizstudios.itch.io/harmattan-rapid-response and https://nordaxizstudios.itch.io/harmattan-rapid-response/devlog
3. Death Stranding Director's Cut — publisher's beginner guide: https://deathstrandingpc.505games.com/en/death-stranding-directors-cut-beginners-guide/
4. UNDRR — Stop Disasters teacher resources: https://www.undrr.org/children-and-youth/stop-disasters-game/for-teachers
5. Internal evidence — supplied OpenCode read-only technical report at `7d68209`, particularly sections 1, 3–5 and 7. Repository paths above are reported by that audit, not independently inspected for this document.

**Scope:** This document provides a preliminary competition positioning assessment, not a legal originality opinion or final technical validation report.
