# SZ-02C.2 gameplay AI training-data feasibility

## Architecture

`src/training-data.ts` builds deterministic scenario snapshots and evaluates candidates without calling mission store mutations. Candidate enumeration/ranking is delegated to `recommendRelays`; placement validation, terrain height, range, and line-of-sight connectivity reuse `validateRelayPlacement` and `calculateNetwork` from `src/mission.ts`. Each rollout copies state and spends travel/deployment battery, then follows up to two more baseline-ranked placements (three relays total including the evaluated candidate).

The harness currently uses the mission's existing fixed village set and three deterministic terrain families (configured terrain, flat terrain, and a ridge). Scenarios vary seeded discovery subsets, initial relay sites/count, battery, inventory, and drone position. Candidate list size is bounded by the intelligence system's existing top-five limit.

## Example fields

- `observation`: only aggregate counts/resources and drone position; undiscovered village IDs, names, and coordinates are omitted.
- `candidate`: placement coordinates/elevation, travel and deployment cost, feasibility, count of newly connected *known* villages, and the existing deterministic score.
- `outcome`: known villages connected during the bounded rollout, relays and battery spent/remaining, completion of the currently known objectives, and next-step known-target candidate count (`extensionOpportunities`).
- `scenarioId` and `split`: all candidates from a scenario stay together. Split is deterministic by scenario index: 70% train, 20% validation, 10% test.

`knownObjectivesComplete` intentionally means all villages discovered in the scenario are connected, not authoritative whole-mission completion: whether hidden villages remain is unavailable to the player. Rollouts do not scan or infer hidden villages.

## Generate the pilot

From the repository root, run:

```powershell
npm run feasibility
```

It uses seed `20261211`, creates 100 scenarios with three-relay maximum lookahead, and writes `data/sz-02c2-pilot.json` plus `data/sz-02c2-report.json`. No Python packages or model training are involved. To change seed/size/depth, call `generatePilot(seed, scenarioCount, lookahead)` from `src/training-data.ts` and adjust the invocation in `scripts/generate-training-data.ts`.

## Pilot results (seed 20261211)

- 100 scenarios attempted: 30 valid, 70 rejected because the state had no candidates for a discovered disconnected village.
- 150 candidate examples (five maximum per valid scenario).
- Example split: 100 train, 30 validation, 20 test. Scenario split remains grouped; candidates from one scenario never cross splits.
- Outcome distribution by candidate: 115 connected 1 known village and completed known objectives; 20 connected 2 and completed; 15 connected 1 and did not complete known objectives.
- The baseline top candidate differed from the simulated-utility winner in 1/30 valid scenarios (3.3%). That difference was only about 0.04 estimated battery units; connected-village count, completion, and relay count were unchanged. Meaningful differences under the report's criteria (at least one more connected known village, completion change, fewer relays, or at least 0.5 battery saved) were 0/30 (0%).
- Dataset generation: 108 ms in the recorded run (machine/environment dependent).

This is weak evidence for a learned model objective, not a benefit signal. Most label variation is small travel-cost tie-breaking between placements with the same mission outcome. **Do not proceed to model training from this pilot.** Reconsider the objective/horizon and scenario design first—for example, richer player-observable states and an independently specified, gameplay-relevant reward—then rerun a small pilot and assess label diversity before scaling.

## Limitations

- Lookahead is at most three placements and later actions greedily use the same heuristic; it is not optimal planning or a full game simulation.
- Travel cost uses the existing intelligence approximation (3D straight-line distance times movement drain). It does not model the drone path, elapsed-time drain, scanning, boost, failure dynamics, or action execution.
- The mission has only three fixed villages and one fixed placement grid. The generated scenarios are variations of those same authored coordinates, not 100 independent maps.
- The utility weights (1000 per known village, 500 for known-objective completion, 10 per extension opportunity, minus resource use) are pilot comparison weights, not a validated player-value function. The main disagreement statistic is also reported directly from outcome components to avoid claiming value from tiny utility/tie-break changes.
- Test/validation partitions are scenario-grouped but small and derived from deterministic scenarios; they are not enough to establish generalization.
- `calculateNetwork` includes authored village nodes internally, as the authoritative mission code does. Since villages are terminal nodes and labels/features only count discovered villages, hidden nodes cannot serve as relay paths or appear in serialized examples. This assumes the current graph rules remain terminal for villages.
