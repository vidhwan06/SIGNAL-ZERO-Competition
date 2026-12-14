import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { calculateNetwork, calculateNodeNetwork, deployRelay, failMission, FLIGHT, getMission, MISSION, restartMission, retrieveRelay, scanVillage, SEARCH_HISTORY_LIMIT, startMission, terrainHeight as h, tickMission, togglePause, validateRelayPlacement, type MissionState, type Vec3 } from './mission'
import { createObservation, estimateRelayBattery, explorationGuidance, getIntelligence, recommendRelays } from './intelligence'
import { AuraScanGate, visionInvestigationAdvice, type AuraScanState } from './aura-inference'
import { screenKeyAction } from './ui/screen-input'
import { deriveDebrief, ScreenController } from './ui/screen-controller'
import { TacticalMinimap } from './ui/TacticalMinimap'
import { ControlsPanel } from './ui/ScreenPrimitives'
import { MissionResults } from './ui/MissionResults'
import { Hud } from './ui/Hud'

import { EXPANDED_MISSION_ROUTES, HILLSIDE_RELAY } from './test/missionRoutes'

const { position: hillside, name: hillsideName } = MISSION.villages[1]
const flat = () => 0
const drone = (x: number, z: number): Vec3 => ({ x, y: h(x, z) + 2, z })
const origin = drone(-5, 4)
const knownState = (): MissionState => ({ ...getMission(), villages: getMission().villages.map(v => ({ ...v, discovered: true, connected: getMission().reachable.includes(v.id) })) })
beforeEach(restartMission)

describe('node kinds and information isolation', () => {
  it.each(['relay-site-04', 'relay-1', 'ordinary-settlement'])('never forwards through settlement %s', id => {
    const network = calculateNodeNetwork([
      { id: 'launch', kind: 'base', position: { x: 0, y: 2.4, z: 0 } },
      { id, kind: 'settlement', position: { x: 40, y: 2.4, z: 0 } },
      { id: 'unprefixed-mast', kind: 'relay', position: { x: 80, y: 2.4, z: 0 } },
    ], flat)
    expect(network.reachable).toEqual(['launch', id])
    expect(network.links).toContainEqual({ from: id, to: 'unprefixed-mast' })
  })
  it('forwards through real relays regardless of their identifiers', () => {
    const network = calculateNodeNetwork([
      { id: 'launch', kind: 'base', position: { x: 0, y: 2.4, z: 0 } },
      { id: 'not-a-prefix', kind: 'relay', position: { x: 40, y: 2.4, z: 0 } },
      { id: 'terminal', kind: 'settlement', position: { x: 80, y: 2.4, z: 0 } },
    ], flat)
    expect(network.reachable).toContain('terminal')
  })
  it('corrects the actual relay-site-04 forwarding counterexample', () => {
    const baselineTerrain = (x: number, z: number) => Math.sin(x * .12) * 3.2 + Math.cos(z * .1) * 2.7 + Math.sin((x + z) * .075) * 2.1 + Math.sin(x * .035) * 5.5 + Math.cos(z * .035) * 3.5
    const legacyVillages = MISSION.villages.map((v, i) => ({ id: v.id, position: { x: [21, -34, 5][i], y: 0, z: [-31, -19, 39][i] } }))
    const network = calculateNetwork([{ id: 'mast', position: { x: 12, y: baselineTerrain(12, -12), z: -12 } }], baselineTerrain, legacyVillages)
    expect(network.reachable).toContain('relay-site-04')
    expect(network.reachable).not.toContain('mast')
    expect(network.reachable).not.toContain('kelagur')
  })
  it('observation includes deployed identities but not hidden prefix-shaped settlement identities', () => {
    startMission(h)
    const mission = { ...getMission(), relays: [{ id: 'beacon', position: origin }], reachable: ['base', 'beacon', 'relay-site-04', 'relay-999'] }
    expect(createObservation(mission, origin).reachableNodeIds).toEqual(['base', 'beacon'])
  })
  it('hidden settlement identifiers and positions cannot affect guidance, scores, observation or terrain queries', () => {
    startMission(h)
    const mission = { ...getMission(), villages: getMission().villages.map((v, i) => ({ ...v, discovered: i === 0 })) }
    const changed = { ...mission, villages: mission.villages.map(v => v.discovered ? v : { ...v, id: 'relay-secret', name: 'HIDDEN', position: { x: 88.25, y: 999, z: 88.75 }, connected: true }), reachable: ['base', 'relay-secret'] }
    const terrainA = vi.fn(h), terrainB = vi.fn(h)
    const a = recommendRelays(mission, origin, terrainA), b = recommendRelays(changed, origin, terrainB)
    expect(a).toEqual(b)
    expect(terrainA.mock.calls).toEqual(terrainB.mock.calls)
    expect(createObservation(mission, origin)).toEqual(createObservation(changed, origin))
    expect(getIntelligence(mission, origin)).toEqual(getIntelligence(changed, origin))
  })
})

describe('robust ranking, bounded lookahead and battery', () => {
  it('uses actual baseline duration, movement and deployment rates plus a safety allowance', () => {
    const estimate = estimateRelayBattery({ x: 0, y: 2, z: 0 }, [{ x: 80, y: 2, z: 0 }], flat)
    expect(estimate.duration).toBe(80 / FLIGHT.sidewaysSpeed + 2)
    expect(estimate.travel).toBeCloseTo(estimate.duration * MISSION.drainPerSecond + 80 * MISSION.movementDrain)
    expect(estimate.total).toBe(estimate.travel + MISSION.deployCost + estimate.safety)
    expect(estimate.safety).toBeGreaterThan(0)
  })
  it('includes vertical movement and sampled terrain rather than only horizontal endpoint distance', () => {
    const from = { x: -20, y: 2, z: 0 }, to = { x: 20, y: 2, z: 0 }
    const ridge = (x: number) => Math.max(0, 15 - Math.abs(x))
    expect(estimateRelayBattery(from, [to], ridge).total).toBeGreaterThan(estimateRelayBattery(from, [to], flat).total)
    expect(estimateRelayBattery(from, [{ ...from, y: 20 }], flat).duration).toBeCloseTo(18 / FLIGHT.verticalSpeed + 2)
  })
  it('does not label a route affordable when only the deployment cost is covered', () => {
    startMission(h)
    const battery = MISSION.deployCost + .1
    const result = getIntelligence({ ...knownState(), battery }, origin)
    expect(result.recommendations.length).toBeGreaterThan(0)
    expect(result.recommendations.every(c => !c.feasible && c.estimatedBattery.total > battery)).toBe(true)
    expect(result.objective).toBeNull()
    expect(result.advisories.join(' ')).toContain('exceed')
  })
  it('does not overpromise on low battery even when distance-only movement would fit', () => {
    const estimate = estimateRelayBattery({ x: 0, y: 2, z: 0 }, [{ x: 8, y: 2, z: 0 }], flat)
    const battery = 8 * MISSION.movementDrain + MISSION.deployCost + MISSION.drainPerSecond / 2
    expect(estimate.total).toBeGreaterThan(battery)
    expect(8 / FLIGHT.sidewaysSpeed * (MISSION.drainPerSecond + FLIGHT.sidewaysSpeed * MISSION.movementDrain) + MISSION.deployCost).toBeGreaterThan(battery)
  })
  it('caps route terrain sampling even when the drone has flown far outside the playable region', () => {
    const terrain = vi.fn(flat)
    const estimate = estimateRelayBattery({ x: 1e9, y: 2, z: 1e9 }, [{ x: 0, y: 2, z: 0 }], terrain)
    expect(Number.isFinite(estimate.total)).toBe(true)
    expect(terrain.mock.calls.length).toBeLessThanOrEqual(128)
  })
  it('refines coarse sites and explains actual tested margins and placement tolerance', () => {
    startMission(h)
    const mission = knownState(), candidates = recommendRelays(mission, origin)
    expect(candidates.some(c => c.position.x % 12 !== 0 || c.position.z % 12 !== 0)).toBe(true)
    expect(candidates[0].robustness.tolerancePasses).toBeGreaterThanOrEqual(6)
    for (const c of candidates) {
      expect(c.robustness.clearance).toBeGreaterThanOrEqual(0)
      expect(c.robustness.range).toBeGreaterThanOrEqual(0)
      expect(c.robustness.toleranceTests).toBe(8)
      expect(c.explanations.join(' ')).toContain(`${c.robustness.clearance.toFixed(2)} m`)
      expect(c.warnings.join(' ')).toContain('not guaranteed')
      const rs = [...mission.relays, ...[c.position, ...c.futurePositions].map((p, i) => ({ id: `candidate-${i}`, position: { ...p, y: h(p.x, p.z) } }))]
      const network = calculateNetwork(rs, h)
      expect(c.targetVillageIds.every(id => network.reachable.includes(id))).toBe(true)
    }
  })
  it('returns a useful intermediate only as part of a verified affordable two-placement known-objective plan', () => {
    startMission(flat)
    const mission = { ...getMission(), villages: [{ id: 'known-far', name: 'KNOWN FAR', position: { x: 85, y: 0, z: 85 }, discovered: true, connected: false }] }
    const candidates = recommendRelays(mission, { x: -5, y: 2, z: 4 }, flat)
    expect(candidates.length).toBeGreaterThan(0)
    for (const c of candidates) {
      expect(c.futurePositions).toHaveLength(1)
      const first = { id: 'first', position: { ...c.position, y: 0 } }
      expect(calculateNetwork([first], flat, mission.villages).reachable).toContain('first')
      expect(calculateNetwork([first], flat, mission.villages).reachable).not.toContain('known-far')
      const second = { id: 'second', position: { ...c.futurePositions[0], y: 0 } }
      expect(calculateNetwork([first, second], flat, mission.villages).reachable).toContain('known-far')
      expect(validateRelayPlacement({ ...mission, relays: [first], relayInventory: 4 }, c.futurePositions[0], flat)).toBeNull()
      expect(c.estimatedBattery.deployment).toBe(2 * MISSION.deployCost)
      expect(c.feasible).toBe(true)
    }
    expect(recommendRelays({ ...mission, relayInventory: 1 }, origin, flat)).toEqual([])
    expect(recommendRelays({ ...mission, battery: 2 * MISSION.deployCost - .1 }, origin, flat)).toEqual([])
  })
  it('zero inventory offers retrieval and accurate known unlinked names plus exploration, without failing or deploying', () => {
    startMission(h)
    const mission = { ...getMission(), relayInventory: 0, villages: getMission().villages.map((v, i) => ({ ...v, discovered: i === 0 })) }
    const result = getIntelligence(mission, origin)
    expect(result.recommendations).toEqual([])
    expect(result.objective).toBeNull()
    expect(result.advisories.join(' ')).toMatch(/G to retrieve/)
    expect(result.advisories.join(' ')).toContain('KELAGUR VILLAGE')
    expect(result.advisories.join(' ')).toContain('underexplored')
    expect(JSON.stringify(result)).not.toMatch(/relay-site-04|ridge-outpost|RELAY SITE 04/)
    expect(mission.status).toBe('active')
  })
})

describe('physical retrieval transactions', () => {
  it.each([1.1, 24])('allows retrieval at the legal altitude boundary %s', y => {
    startMission(flat); deployRelay({ x: 0, y: 2, z: 0 }, flat)
    expect(retrieveRelay({ x: 0, y, z: 0 }).ok).toBe(true)
  })
  it('legally retrieves at 5 m horizontal range without refund and prevents duplicate retrieval', () => {
    startMission(h); deployRelay(drone(8, -8), h)
    const before = getMission(), position = drone(13, -8)
    expect(retrieveRelay(position).ok).toBe(true)
    expect(getMission().battery).toBe(before.battery)
    expect(getMission().relayInventory).toBe(5)
    expect(getMission().relays).toEqual([])
    const after = getMission()
    expect(retrieveRelay(position).ok).toBe(false)
    expect(getMission()).toBe(after)
  })
  it.each([
    ['range', () => drone(13.01, -8)],
    ['high', () => ({ ...drone(8, -8), y: h(8, -8) + 24.01 })],
    ['low', () => ({ ...drone(8, -8), y: h(8, -8) + 1 })],
    ['nonfinite', () => ({ x: NaN, y: 2, z: -8 })],
  ] as const)('rejects invalid %s retrieval without mission mutation', (_name, position) => {
    startMission(h); deployRelay(drone(8, -8), h)
    const before = getMission()
    expect(retrieveRelay(position()).ok).toBe(false)
    expect(getMission()).toBe(before)
  })
  it('chooses nearest relay with deterministic ID tie-breaking', () => {
    startMission(flat)
    deployRelay({ x: 0, y: 2, z: 0 }, flat); deployRelay({ x: 10, y: 2, z: 0 }, flat)
    expect(retrieveRelay({ x: 5, y: 2, z: 0 }).ok).toBe(true)
    expect(getMission().relays.map(r => r.id)).toEqual(['relay-2'])
    expect(retrieveRelay({ x: 9, y: 2, z: 0 }).ok).toBe(true)
    expect(getMission().relayInventory).toBe(5)
  })
  it('requires explicit confirmation before disconnecting, then recomputes links while retaining discovery', () => {
    startMission(h); deployRelay(drone(...HILLSIDE_RELAY), h); scanVillage(drone(hillside.x, hillside.z), h)
    expect(getMission().villages[1].connected).toBe(true)
    const before = getMission()
    const warning = retrieveRelay(drone(...HILLSIDE_RELAY))
    expect(warning.ok).toBe(false); expect(warning.reason).toContain(hillsideName)
    expect(warning.reason).toContain('press G again'); expect(getMission()).toBe(before)
    expect(retrieveRelay(drone(...HILLSIDE_RELAY)).ok).toBe(true)
    expect(getMission().villages[1]).toMatchObject({ discovered: true, connected: false })
    expect(getMission().links).toEqual(calculateNetwork([], h).links)
    expect(getMission().reachable).not.toContain('relay-1')
    expect(getMission().battery).toBe(before.battery)
  })
  it('keyboard auto-repeat, focus and screens cannot confirm consequential retrieval', () => {
    expect(screenKeyAction('g', 'gameplay', false, false, false)).toBe('retrieve')
    expect(screenKeyAction('g', 'gameplay', true, false, false)).toBeNull()
    expect(screenKeyAction('g', 'gameplay', false, false, true)).toBeNull()
    expect(screenKeyAction('g', 'gameplay', false, true, false)).toBeNull()
    for (const screen of ['menu', 'briefing', 'pause', 'results'] as const) expect(screenKeyAction('g', screen, false, false, false)).toBeNull()
  })
  it('pause clears confirmation, blocks retrieval and requires a fresh warning after resume', () => {
    startMission(h); deployRelay(drone(...HILLSIDE_RELAY), h); scanVillage(drone(hillside.x, hillside.z), h)
    retrieveRelay(drone(...HILLSIDE_RELAY)); togglePause()
    const paused = getMission()
    expect(retrieveRelay(drone(...HILLSIDE_RELAY)).ok).toBe(false); expect(getMission()).toBe(paused)
    togglePause(); expect(retrieveRelay(drone(...HILLSIDE_RELAY)).ok).toBe(false)
    expect(getMission().relays).toHaveLength(1)
  })
  it.each(['ready', 'failed', 'completed'] as const)('rejects retrieval during %s', status => {
    if (status !== 'ready') {
      startMission(flat); deployRelay({ x: 0, y: 2, z: 0 }, flat)
      if (status === 'failed') failMission('test')
      else {
        for (const [x, z] of EXPANDED_MISSION_ROUTES[0].sites) deployRelay({ x, y: 2, z }, flat)
        for (const village of MISSION.villages) scanVillage({ ...village.position, y: 2 }, flat)
      }
    }
    const before = getMission(); expect(before.status).toBe(status)
    expect(retrieveRelay({ x: 0, y: 2, z: 0 }).ok).toBe(false); expect(getMission()).toBe(before)
  })
  it('conserves inventory through repeated reuse and uses unique IDs after retrieving a middle relay', () => {
    startMission(h)
    for (const [x, z] of [[8, -8], [0, 12], [-19.5, -7.5]]) deployRelay(drone(x, z), h)
    expect(retrieveRelay(drone(0, 12)).ok).toBe(true)
    expect(deployRelay(drone(0, 12), h).ok).toBe(true)
    expect(getMission().relays.map(r => r.id)).toEqual(['relay-1', 'relay-3', 'relay-4'])
    for (let i = 0; i < 10; i++) {
      expect(retrieveRelay(drone(0, 12)).ok).toBe(true)
      expect(deployRelay(drone(0, 12), h).ok).toBe(true)
      expect(getMission().relayInventory + getMission().relays.length).toBe(5)
    }
    expect(getMission().totalDeployments).toBe(14)
    expect(getMission().battery).toBe(100 - 14 * MISSION.deployCost)
    const report = deriveDebrief(getMission())
    expect(report.relays).toBe(3)
    expect(renderToStaticMarkup(createElement(MissionResults, { debrief: report, onReplay: () => {}, onMenu: () => {} }))).toContain('Relays currently deployed')
  })
  it('an invalid attempt invalidates a pending confirmation without changing mission state', () => {
    startMission(h); deployRelay(drone(...HILLSIDE_RELAY), h); scanVillage(drone(hillside.x, hillside.z), h)
    retrieveRelay(drone(...HILLSIDE_RELAY)); retrieveRelay(drone(50, 50))
    expect(retrieveRelay(drone(...HILLSIDE_RELAY)).ok).toBe(false)
  })
  it('confirmation expires rather than unexpectedly authorizing a much later retrieval', () => {
    startMission(h); deployRelay(drone(...HILLSIDE_RELAY), h); scanVillage(drone(hillside.x, hillside.z), h)
    retrieveRelay(drone(...HILLSIDE_RELAY))
    for (let i = 0; i < 61; i++) tickMission(.1, 0, false)
    const before = getMission()
    expect(retrieveRelay(drone(...HILLSIDE_RELAY)).ok).toBe(false)
    expect(getMission()).toBe(before)
  })
  it('success classification requires discovered as well as connected authoritative settlements', () => {
    expect(deriveDebrief({ ...getMission(), status: 'completed', villages: getMission().villages.map(v => ({ ...v, connected: true })) }).outcome).toBe('incomplete')
  })
})

describe('accepted scan history and approximate exploration', () => {
  it('records only accepted real scan centers, including negative scans, and keeps the configured cost/radius', () => {
    scanVillage(origin, h); expect(getMission().scanHistory).toEqual([])
    startMission(h)
    const negative = drone(70, -70), before = getMission().battery
    expect(scanVillage(negative, h).reason).toContain('Scan recorded')
    expect(getMission().scanHistory).toEqual([{ x: 70, z: -70 }])
    expect(getMission().battery).toBe(before - MISSION.scanCost)
    scanVillage(drone(21, -31), h)
    expect(getMission().scanHistory).toHaveLength(2)
    togglePause(); scanVillage(origin, h); expect(getMission().scanHistory).toHaveLength(2)
    expect(MISSION.scanRange).toBe(22)
  })
  it('avoids searched circles, stays in bounds and changes advice after scanning the recommended sector', () => {
    startMission(h)
    const first = explorationGuidance(createObservation(getMission(), origin))!
    expect(first).toBeTruthy()
    expect(first.explanation).toContain('not a confirmed objective')
    scanVillage(first.position, h)
    const next = explorationGuidance(createObservation(getMission(), first.position))!
    expect(next.position).not.toEqual(first.position)
    expect(Math.hypot(next.position.x - first.position.x, next.position.z - first.position.z)).toBeGreaterThanOrEqual(MISSION.scanRange * .8)
    expect(Math.abs(next.position.x)).toBeLessThanOrEqual(MISSION.bounds)
    expect(Math.abs(next.position.z)).toBeLessThanOrEqual(MISSION.bounds)
  })
  it('history memory is bounded even when the player repeatedly scans and no targets are found', () => {
    startMission(h)
    for (let i = 0; i < SEARCH_HISTORY_LIMIT + 20; i++) scanVillage(drone(80, -80), h)
    expect(getMission().scanHistory.length).toBeLessThanOrEqual(SEARCH_HISTORY_LIMIT)
    expect(getMission().scanHistory.length).toBe(Math.min(SEARCH_HISTORY_LIMIT, getMission().scans))
    expect(getMission().scans).toBe(Math.floor(100 / MISSION.scanCost))
  })
  it('guidance depends on accepted scan coverage, not hidden objective positions', () => {
    startMission(h)
    const mission = getMission(), observation = createObservation(mission, origin)
    const altered = { ...mission, villages: mission.villages.map(v => ({ ...v, id: 'secret', position: { x: -88, y: 0, z: 88 } })) }
    expect(explorationGuidance(createObservation(altered, origin))).toEqual(explorationGuidance(observation))
    const html = renderToStaticMarkup(createElement(TacticalMinimap, { mission, position: origin, heading: 0, exploration: explorationGuidance(observation) }))
    expect(html).toContain('Search sector (approx.)')
    for (const v of mission.villages) expect(html).not.toContain(v.id)
  })
  it('restart, replay and return to menu isolate scan history and pending retrieval', () => {
    const flow = new ScreenController(() => {})
    const stop = flow.connect()
    try {
      flow.launch(); scanVillage(drone(80, -80), h); deployRelay(drone(...HILLSIDE_RELAY), h); scanVillage(drone(hillside.x, hillside.z), h); retrieveRelay(drone(...HILLSIDE_RELAY))
      flow.launch()
      expect(getMission()).toMatchObject({ scanHistory: [], scans: 0, totalDeployments: 0, relays: [], relayInventory: 5 })
      deployRelay(drone(...HILLSIDE_RELAY), h); scanVillage(drone(hillside.x, hillside.z), h)
      expect(retrieveRelay(drone(...HILLSIDE_RELAY)).ok).toBe(false)
      failMission('test'); flow.launch(); expect(getMission().scanHistory).toEqual([])
      scanVillage(origin, h); flow.returnToMenu(); expect(getMission().scanHistory).toEqual([])
      restartMission(); expect(getMission().scanHistory).toEqual([])
    } finally { stop() }
  })
  it('HUD and controls expose G without presenting battery estimates as guarantees', () => {
    startMission(h)
    const mission = knownState()
    const html = renderToStaticMarkup(createElement(Hud, { mission, position: origin, telemetry: { speed: 0, yaw: 0, boost: false }, intelligence: getIntelligence(mission, origin), auraState: { status: 'Unavailable' }, feedback: '', snapshotExpanded: false, onSnapshotToggle: () => {}, onRestart: () => {} }))
    expect(html).toContain('<kbd>G</kbd> Retrieve')
    expect(html).toContain('Estimated affordable guidance')
    expect(html).toContain('not guaranteed feasibility')
    expect(renderToStaticMarkup(createElement(ControlsPanel))).toContain('<kbd>G</kbd>')
  })
})

describe('optional Vision integration', () => {
  it('preserves the world, inventory, radio, range and speed contracts during battery tuning', () => {
    expect(MISSION).toMatchObject({ relayCount: 5, battery: 100, relayRange: 48, scanRange: 22, maxDeploymentHeight: 24, duplicateDistance: 5, antennaHeight: 2.4, clearance: 1.2, losSamples: 16, bounds: 178 })
    expect(FLIGHT).toEqual({ sidewaysSpeed: 8, verticalSpeed: 7, forwardSpeed: 10, boostMultiplier: 1.85 })
  })
  it('offers frame-only investigation advice only for returned structure detections', () => {
    const result = { width: 640, height: 480, detections: [{ class_name: 'building', confidence: .8, bbox_xyxy: [10, 20, 30, 40] as [number, number, number, number] }], inference_latency_ms: 10, processing_latency_ms: 11, execution_devices: ['CPU'] }
    const advice = visionInvestigationAdvice({ status: 'Results available', result })!
    expect(advice).toContain('captured frame')
    expect(advice).toContain('use F nearby')
    expect(advice).toContain('left third')
    expect(advice).not.toMatch(/X \d|Z \d|kelagur|relay-site/)
    expect(visionInvestigationAdvice({ status: 'Unavailable' })).toBeNull()
    expect(visionInvestigationAdvice({ status: 'Results available', result: { ...result, detections: [] } })).toBeNull()
    expect(visionInvestigationAdvice({ status: 'Results available', result: { ...result, detections: [{ ...result.detections[0], class_name: 'tree' }] } })).toBeNull()
    expect(visionInvestigationAdvice({ status: 'Scanning', result })).toBeNull()
    const stronger: typeof result.detections[number] = { class_name: 'building', confidence: .9, bbox_xyxy: [510, 90, 590, 180] }
    expect(visionInvestigationAdvice({ status: 'Results available', result: { ...result, detections: [...result.detections, stronger] } })).toContain('right third')
  })
  it('actual mission completion, discovery and deterministic advice work while every Vision request fails', async () => {
    startMission(h)
    const gate = new AuraScanGate(), states: AuraScanState[] = []
    for (const [x, z] of EXPANDED_MISSION_ROUTES[0].sites) expect(deployRelay(drone(x, z), h).ok).toBe(true)
    for (const village of MISSION.villages) {
      const position = drone(village.position.x, village.position.z)
      expect(scanVillage(position, h).found).toBe(village.name)
      const before = getMission()
      expect(await gate.run(async () => new Blob(['frame']), async () => { throw new Error('Inference service unavailable') }, state => states.push(state))).toBe(false)
      expect(getMission()).toBe(before)
      expect(getIntelligence(getMission(), position).recommendations).toEqual([])
    }
    expect(states.filter(s => s.status === 'Error')).toHaveLength(3)
    expect(states.some(s => s.result)).toBe(false)
    expect(getMission().status).toBe('completed')
    expect(deriveDebrief(getMission())).toMatchObject({ outcome: 'successful', connected: 3, discovered: 3, relays: 4, scans: 3, battery: 100 - 4 * MISSION.deployCost - 3 * MISSION.scanCost })
  })
  it('zero inventory alone never fails an actual mission and retrieval restores deployment capability', () => {
    startMission(h)
    for (const [x, z] of [[0, 0], [6, 0], [12, 0], [18, 0], [24, 0]]) deployRelay(drone(x, z), h)
    expect(getMission().relayInventory).toBe(0); expect(getMission().status).toBe('active')
    expect(getIntelligence(getMission(), origin).recommendations).toEqual([])
    expect(retrieveRelay(drone(24, 0)).ok).toBe(true)
    expect(deployRelay(drone(8, -8), h).ok).toBe(true)
    expect(getMission().status).toBe('active')
  })
})
