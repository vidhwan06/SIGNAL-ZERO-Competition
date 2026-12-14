# SIGNAL ZERO — Competitor and Related Game Analysis

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation
**Prepared:** 12 December 2026 | **Status:** Preliminary desk research
**Implementation baseline:** Read-only OpenCode report at commit `7d68209` and initial player experience.

## 1. Purpose and methodology

This review compares SIGNAL ZERO — Beyond the Last Tower against related drone rescue, disaster education and community-reconnection games. Sources are developer listings, publisher descriptions and institutional publications, accessed on 12 December 2026. The comparison is based on advertised mechanics, not hands-on competitor testing. A feature not described by a source must not be treated as proven absent. The selection is illustrative, not an exhaustive originality or intellectual-property search.

## 2. Direct comparators

### 2.1 Rescue Drone Simulator: Second Chance [1]

- Developer: The Farm 51; publisher: Anraga Studios.
- Status: Full release planned for Q1 2027 according to its Steam listing.
- Advertised mechanics: drone-based emergency operations, phone-signal tracking, medical-kit delivery, equipment customization and flight management.
- Overlap: humanitarian rescue, drone piloting, signal tracking and resource constraints.
- SIGNAL ZERO emphasis: reconnecting discovered settlements to a base using player-deployed communication relays rather than emphasizing a broad range of emergency operations. The listed mechanics are promotional descriptions, not independently tested features.

### 2.2 Harmattan: Rapid Response [2]

- Developer: Nordaxiz Studios; browser-based game in development.
- Advertised mechanics: search and rescue, medical delivery, flight planning, sensor selection, weather, battery constraints and autopilot.
- Overlap: browser-based 3D drone operations, relief missions and resource management.
- SIGNAL ZERO emphasis: a connectivity objective driven by terrain-aware relay placement and explainable placement guidance rather than a broader drone operations management experience.

### 2.3 Drone Victim Search [3]

- Developer listing: Rodolink; a Cologne Game Lab serious-games class project, listed as released for Windows.
- Advertised mechanics: aerial reconnaissance, victim and hazard scanning, thermal camera use and rescue planning.
- Overlap: humanitarian drone reconnaissance and scanning objectives.
- SIGNAL ZERO emphasis: discovering isolated sites and rebuilding their communication links; current proximity scanning should not be described as actual thermal, RF or ML victim detection.

### 2.4 Savior Drone: Last Flight [4]

- Developers listed: brunojunqueiira, Erico_Bianchini and Moblik; released indie game.
- Advertised mechanics: ground and drone exploration in a flooded city, locating survivors, moving debris and delivering supplies under time pressure.
- Overlap: non-combat humanitarian exploration and drone-assisted rescue.
- SIGNAL ZERO emphasis: a mountainous communication-restoration mission in which network connectivity and relay inventory determine success.

## 3. Adjacent comparators

### 3.1 Death Stranding [5]

- Publisher material describes traversal, deliveries and the connection of facilities to the fictional Chiral Network.
- Overlap: rebuilding connections among isolated communities.
- SIGNAL ZERO emphasis: player-operated aerial exploration and explicit range- and terrain-constrained relay networks. The existence of this comparator means community reconnection alone is not a unique claim.

### 3.2 Stop Disasters! [6]

- Educational simulation from the United Nations Office for Disaster Risk Reduction (UNDRR).
- Players make community planning decisions to reduce the impacts of hazards.
- Overlap: learning about disaster resilience through consequential gameplay decisions.
- SIGNAL ZERO emphasis: post-disaster communication recovery rather than pre-disaster community planning. Educational effectiveness remains an intended outcome until evaluated.

## 4. Comparison matrix

| Game | Advertised central activity | Relevant overlap | SIGNAL ZERO's proposed distinction |
|---|---|---|---|
| Rescue Drone Simulator: Second Chance | Emergency drone missions | Drone flight and signal tracking | Settlement-to-base connectivity as the win condition |
| Harmattan: Rapid Response | Drone operations management | Browser flight, relief and battery | Strategic relay network construction |
| Drone Victim Search | Victim and hazard reconnaissance | Humanitarian drone scanning | Communication infrastructure recovery |
| Savior Drone: Last Flight | Flood survival and rescue | Drone scouting and humanitarian objectives | Terrain-constrained communication links |
| Death Stranding | Deliveries and community reconnection | Connecting isolated communities | Explicit drone relay-placement mechanics |
| Stop Disasters! | Disaster preparedness planning | Disaster education and resource decisions | Post-disaster communication recovery |

## 5. Evidence-backed SIGNAL ZERO baseline

The repository audit at `7d68209` identifies a single mission with three isolated sites, a finite battery and five relays. The player discovers sites using proximity scanning, then deploys relays to create a reachable path to base. Links use a distance threshold and sampled terrain line of sight. AURA evaluates candidate placements and offers advisory recommendations, using deterministic rules. The user has reported playing the current game successfully; no complete formal QA has yet been recorded.

The separate AURA Vision pipeline contains synthetic building-image generation and offline training/evaluation tooling. Live ML inference, trained-model accuracy and OpenVINO performance were not substantiated by the baseline audit. These may become additional differentiators only after final-build verification.

Relevant implementation paths: `src/mission.ts`, `src/intelligence.ts`, `src/App.tsx`, `src/vision-dataset.ts`, `src/vision-export.ts`, `ai/README.md`, `docs/SZ-02C.2.md`–`docs/SZ-02C.5.md`.

## 6. Competition implications

- Lead with a visible before-and-after communication network rather than generic drone footage.
- Demonstrate how terrain and finite resources affect relay placement, followed by AURA's reasoning and a successful connection.
- Describe the distinctive combination of mechanics without claiming a world-first or absence of similar features in all other games.
- Distinguish an educational simulation from a real emergency-response system. Do not claim proven social outcomes without evaluation.
- Verify final AI and Intel/OpenVINO demonstrations and performance claims before including them in the presentation.
- Preserve asset, code, dataset and model provenance; review licenses and organizer rules separately. This review does not establish legal clearance or prove independent authorship.

## 7. Suggested slide / judge answer

SIGNAL ZERO combines humanitarian drone exploration with a strategic communication-network restoration mission. The player must locate isolated communities and build a connected relay network under terrain, battery and equipment constraints. AURA offers explainable placement advice while leaving decisions with the player. Our comparative review found related rescue and reconnection games, so we emphasize this particular gameplay combination rather than claiming to be the first drone-rescue game.

## 8. References

1. The Farm 51 / Anraga Studios. [Rescue Drone Simulator: Second Chance — Steam listing](https://store.steampowered.com/app/4498520/Rescue_Drone_Simulator_Second_Chance/).
2. Nordaxiz Studios. [Harmattan: Rapid Response — developer listing](https://nordaxizstudios.itch.io/harmattan-rapid-response).
3. Rodolink. [Drone Victim Search — developer listing](https://rodolink.itch.io/drone-victim-search).
4. brunojunqueiira, Erico_Bianchini and Moblik. [Savior Drone: Last Flight — developer listing](https://brunojunqueiira.itch.io/savior-drone).
5. Sony Interactive Entertainment. [Death Stranding gameplay breakdown, 12 September 2019](https://blog.playstation.com/2019/09/12/death-stranding-new-tgs-gameplay-video/).
6. United Nations Office for Disaster Risk Reduction. [Teaching resilience with the Stop Disasters game: a teacher's guide](https://www.undrr.org/publication/documents-and-publications/teaching-resilience-stop-disasters-game-teachers-guide).

All online sources accessed 12 December 2026. Recheck competitor status and SIGNAL ZERO's implementation before submission.
