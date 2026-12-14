import { beforeEach, describe, expect, it } from 'vitest'
import { calculateNetwork, deployRelay, failMission, flightDrainRate, getMission, MISSION, restartMission, scanVillage, startMission, terrainHeight, tickMission, togglePause, hasLineOfSight } from './mission'
import { advanceFlightClock } from './drone/flight'
import { deriveDebrief } from './ui/screen-controller'

import { EXPANDED_MISSION_ROUTES } from './test/missionRoutes'

const flat = () => 0
const groundPos = (x: number, z: number, terrain = flat) => ({ x, y: terrain(x, z) + 2, z })
const { x: eastX, z: eastZ } = MISSION.villages[0].position
beforeEach(() => restartMission())

describe('mission lifecycle and resources', () => {
  it('starts explicitly, pauses/resumes and ignores terminal mutations', () => {
    startMission(flat); expect(getMission().status).toBe('active')
    togglePause(); tickMission(1, 10, true); expect(getMission().status).toBe('paused'); expect(getMission().battery).toBe(100)
    togglePause(); expect(getMission().status).toBe('active'); failMission('test'); const before = getMission()
    togglePause(); tickMission(1, 10, true); startMission(flat); expect(getMission()).toEqual(before)
  })
  it('restarts all authoritative mission state', () => {
    startMission(flat); deployRelay(groundPos(-5, 4), flat); scanVillage(groundPos(eastX, eastZ), flat)
    restartMission(); expect(getMission()).toMatchObject({ status: 'ready', elapsed: 0, battery: 100, relayInventory: 5, relays: [], scans: 0 })
    expect(getMission().villages.every(v => !v.discovered && !v.connected)).toBe(true)
  })
  it('charges elapsed-time and boost drain, clamps battery and fails once depleted', () => {
    startMission(flat); tickMission(.1, 0, false); const idle = getMission().battery
    tickMission(.1, 0, true); expect(getMission().battery).toBeLessThan(idle)
    for (let i = 0; i < 20000 && getMission().status === 'active'; i++) tickMission(.1, 100, true)
    expect(getMission().battery).toBe(0); expect(getMission().status).toBe('failed')
  })
  it('charges scans and deployments only on accepted transactions', () => {
    startMission(flat); const battery = getMission().battery
    expect(deployRelay({ x: 500, y: 2, z: 500 }, flat).ok).toBe(false); expect(getMission().battery).toBe(battery); expect(getMission().relayInventory).toBe(5)
    expect(deployRelay(groundPos(-5, 4), flat).ok).toBe(true); expect(getMission().relayInventory).toBe(4); expect(getMission().battery).toBe(battery - MISSION.deployCost)
  })
  it('charges the same flight time, distance and boost at different render cadences', () => {
    function operation(framesPerSecond: number) {
      restartMission(); startMission(flat)
      let remainder = 0
      for (const [seconds, speed, boost] of [[6, 0, false], [14, 10, false], [3, 18.5, true]] as const) {
        for (let i = 0; i < seconds * framesPerSecond; i++) {
          remainder = advanceFlightClock(remainder, 1 / framesPerSecond, dt => { tickMission(dt, speed, boost); return true })
        }
      }
      togglePause()
      return getMission()
    }
    const thirty = operation(30), highRefresh = operation(165)
    expect(thirty.battery).toBe(highRefresh.battery)
    expect(thirty.elapsed).toBeCloseTo(23)
    expect(thirty.battery).toBeCloseTo(100 - 6 * flightDrainRate(0, false) - 14 * flightDrainRate(10, false) - 3 * flightDrainRate(18.5, true))
  })
  it('accounts for partial flight before validating an action or freezing the debrief', () => {
    startMission(flat)
    const rate = flightDrainRate(0, false)
    tickMission((100 - MISSION.scanCost + .001) / rate, 0, false)
    expect(getMission().battery).toBeCloseTo(MISSION.scanCost - .001)
    expect(scanVillage(groundPos(eastX, eastZ), flat).reason).toContain('INSUFFICIENT BATTERY')
    tickMission(.05, 0, false)
    failMission('test')
    expect(deriveDebrief(getMission())).toMatchObject({ outcome: 'failed', scans: 0, grade: null, score: null })
    expect(getMission().battery).toBeCloseTo(MISSION.scanCost - .001 - rate * .05)

    restartMission(); startMission(flat)
    tickMission((100 - MISSION.deployCost - .001) / rate, 0, false)
    tickMission(.05, 0, false)
    expect(getMission().battery).toBeGreaterThan(MISSION.deployCost) // The UI still holds its last published sample.
    expect(deployRelay(groundPos(0, 0), flat)).toMatchObject({ ok: false, reason: 'INSUFFICIENT BATTERY' })
    expect(getMission().relayInventory).toBe(MISSION.relayCount)
    togglePause()
    expect(getMission().battery).toBeCloseTo(MISSION.deployCost + .001 - rate * .05)
  })
  it('stops the clock at depletion even when the requested step overruns the remaining charge', () => {
    startMission(flat)
    const rate = flightDrainRate(10, true)
    tickMission(1000, 10, true)
    expect(getMission()).toMatchObject({ status: 'failed', battery: 0, failureReason: 'Drone battery depleted' })
    expect(getMission().elapsed).toBeCloseTo(100 / rate)
    expect(deriveDebrief(getMission()).score).toBeNull()
  })
})

describe('distress and relay placement', () => {
  it('detects only in range and keeps discovery without duplication', () => {
    startMission(flat)
    scanVillage({ x: eastX + MISSION.scanRange + 1, y: 2, z: eastZ }, flat); expect(getMission().villages[0].discovered).toBe(false)
    expect(scanVillage(groundPos(eastX, eastZ), flat).found).toBe('KELAGUR VILLAGE')
    expect(scanVillage(groundPos(eastX, eastZ), flat).found).toBeNull(); expect(getMission().villages[0].discovered).toBe(true)
  })
  it('rejects excessive height and duplicate relay placement without spending inventory', () => {
    startMission(flat); const position = groundPos(-5, 4)
    expect(deployRelay({ ...position, y: 30 }, flat).ok).toBe(false)
    expect(deployRelay(position, flat).ok).toBe(true); expect(deployRelay(position, flat).ok).toBe(false); expect(getMission().relayInventory).toBe(4)
  })
})

describe('deterministic terrain-aware connectivity', () => {
  it('accepts a direct village link when range and LOS permit', () => {
    const result = calculateNetwork([], flat, [{ id: 'nearby', position: { x: 21, y: 0, z: -31 } }])
    expect(result.reachable).toContain('nearby')
    expect(calculateNetwork([], flat).reachable).toEqual(['base'])
  })
  it('rejects out-of-range links and terrain-blocked LOS', () => {
    const isolated = calculateNetwork([{ id: 'relay-1', position: { x: 80, y: 0, z: 80 } }], flat)
    expect(isolated.reachable).not.toContain('relay-1')
    expect(hasLineOfSight({ x: -10, y: 2, z: 0 }, { x: 10, y: 2, z: 0 }, (x) => Math.abs(x) < 2 ? 10 : 0)).toBe(false)
  })
  it('supports multi-hop relay paths but not disconnected clusters', () => {
    const linked = calculateNetwork([{ id: 'relay-1', position: { x: 20, y: 0, z: 4 } }, { id: 'relay-2', position: { x: 40, y: 0, z: 4 } }], flat)
    expect(linked.reachable).toContain('relay-2')
    const disconnected = calculateNetwork([{ id: 'relay-1', position: { x: 70, y: 0, z: 70 } }, { id: 'relay-2', position: { x: 76, y: 0, z: 76 } }], flat)
    expect(disconnected.reachable).not.toContain('relay-1'); expect(disconnected.reachable).not.toContain('relay-2')
  })
  it('handles cycles, keeps villages terminal, and returns deterministic output', () => {
    const relays = [{ id: 'relay-1', position: { x: 10, y: 0, z: 4 } }, { id: 'relay-2', position: { x: 15, y: 0, z: 10 } }, { id: 'relay-3', position: { x: 8, y: 0, z: 12 } }]
    const first = calculateNetwork(relays, flat), second = calculateNetwork(relays, flat)
    expect(first).toEqual(second); expect(first.links.some(l => MISSION.villages.some(v => v.id === l.from) && MISSION.villages.some(v => v.id === l.to))).toBe(false)
    expect(first.reachable.length).toBeLessThan(20)
  })
  it('checks the configured terrain topology against the actual height function', () => {
    // Candidate relay sites are fixed scenario coordinates, not an optimiser.
    const candidates = EXPANDED_MISSION_ROUTES[0].sites.map(([x, z], i) => ({ id: `relay-${i + 1}`, position: { x, y: terrainHeight(x, z), z } }))
    const network = calculateNetwork(candidates, terrainHeight)
    expect(network.reachable).toContain('kelagur'); expect(network.reachable).toContain('relay-site-04'); expect(network.reachable).toContain('ridge-outpost')
  })
})

it('completes the mission through real transitions and fails on battery depletion', () => {
  startMission(flat)
  for (const [x, z] of EXPANDED_MISSION_ROUTES[0].sites) expect(deployRelay(groundPos(x, z), flat).ok).toBe(true)
  for (const village of MISSION.villages) scanVillage(groundPos(village.position.x, village.position.z), flat)
  expect(getMission().status).toBe('completed')
  restartMission(); startMission(flat)
  for (let i = 0; i < 20000 && getMission().status === 'active'; i++) tickMission(.1, 100, true)
  expect(getMission().status).toBe('failed')
})
