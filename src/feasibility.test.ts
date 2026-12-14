import { beforeEach, describe, expect, it } from 'vitest'
import { calculateNetwork, deployRelay, getMission, launchPosition, MISSION, restartMission, retrieveRelay, scanVillage, startMission, terrainHeight as h, tickMission, validateRelayPlacement, type Vec3 } from './mission'
import { deriveDebrief } from './ui/screen-controller'
import { createObservation, explorationGuidance, getIntelligence, recommendRelays } from './intelligence'
import { APPROACH_SCANS, EXPANDED_MISSION_ROUTES as layouts } from './test/missionRoutes'
import { deriveGuidance } from './ui/guidance'

const ground = (x: number, z: number) => ({ x, y: h(x, z), z })
const drone = (x: number, z: number) => ({ x, y: h(x, z) + 2, z })
const connected = (sites: readonly (readonly number[])[]) => {
  const relays = sites.map(([x, z], i) => ({ id: `arbitrary-mast-${i}`, position: ground(x, z) }))
  for (let i = 0; i < relays.length; i++) {
    const state = { ...getMission(), status: 'active' as const, relays: relays.slice(0, i), relayInventory: MISSION.relayCount - i, battery: 100 }
    if (validateRelayPlacement(state, drone(sites[i][0], sites[i][1]), h)) return false
  }
  const net = calculateNetwork(relays, h)
  return MISSION.villages.every(v => net.reachable.includes(v.id))
}
function fly(from: Vec3, to: Vec3, speed = 8, boost = false) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .25))
  let previous = from
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, point = drone(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)
    const duration = Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z) / speed
    const ticks = Math.max(1, Math.ceil(duration / .04))
    for (let j = 0; j < ticks; j++) tickMission(duration / ticks, speed, boost)
    previous = point
  }
  tickMission(.1, 0, false)
  return to
}
beforeEach(restartMission)

function flyOperation(sites: readonly (readonly [number, number])[], detour = false) {
  startMission(h)
  let position = launchPosition()
  if (detour) {
    position = fly(position, drone(-5, -7), 18.5, true)
    expect(scanVillage(position, h).found).toBeNull()
    expect(deployRelay(position, h).ok).toBe(true)
  }
  const placements = [sites.slice(0, 2), sites.slice(2, 3), sites.slice(3)]
  for (const [i, scan] of APPROACH_SCANS.entries()) {
    for (const [x, z] of placements[i]) {
      position = fly(position, drone(x, z), 10)
      expect(deployRelay(position, h).ok).toBe(true)
    }
    position = fly(position, drone(...scan), 10)
    expect(scanVillage(position, h).found).toBe(MISSION.villages[i].name)
  }
  return deriveDebrief(getMission())
}

describe('authoritative real-terrain feasibility (not global optimality or a human playtest)', () => {
  it.each(layouts)('$name layout completes with legal deployment, discovery, charged travel and authoritative results', ({ name, sites }) => {
    expect(connected(sites)).toBe(true)
    const report = flyOperation(sites), mission = getMission()
    expect(mission.status).toBe('completed')
    expect(mission.villages.every(v => v.discovered && v.connected)).toBe(true)
    expect(mission.relayInventory + mission.relays.length).toBe(MISSION.relayCount)
    expect(report).toMatchObject({ outcome: 'successful', connected: 3, discovered: 3, scans: 3, relays: sites.length, battery: mission.battery, elapsed: mission.elapsed })
    console.log('SZ03B2_FEASIBILITY', JSON.stringify({ name, sites, ...report }))
  })

  it('completes an efficient route and grades a recoverable detour and spare placement lower', () => {
    const efficient = flyOperation(layouts[0].sites)
    expect(efficient).toMatchObject({ outcome: 'successful', relays: 4, scans: 3 })
    expect(efficient.battery).toBeGreaterThan(70)
    restartMission()
    const detour = flyOperation(layouts[0].sites, true)
    expect(detour).toMatchObject({ outcome: 'successful', relays: 5, scans: 4 })
    expect(detour.battery).toBeGreaterThan(0)
    expect(detour.battery).toBeLessThan(efficient.battery)
    expect(detour.score).toBeLessThan(efficient.score!)
    console.log('SZ02B_OPERATIONS', JSON.stringify({ efficient, detour }))
  })

  it('supports a successful radio scan at the edge of every marked area and at 17 m AGL', () => {
    startMission(h)
    let position = launchPosition()
    for (let i = 0; i < MISSION.villages.length; i++) {
      const area = explorationGuidance(createObservation(getMission(), position))!
      const target = MISSION.villages.find(v => Math.hypot(v.position.x - area.position.x, v.position.z - area.position.z) < MISSION.scanRange)!
      const distance = Math.hypot(target.position.x - area.position.x, target.position.z - area.position.z)
      expect(distance).toBeGreaterThan(14)
      const x = area.position.x + (area.position.x - target.position.x) * area.radius / distance
      const z = area.position.z + (area.position.z - target.position.z) * area.radius / distance
      position = { x, z, y: h(x, z) + 17 }
      expect(scanVillage(position, h).found).toBeTruthy()
    }
    expect(explorationGuidance(createObservation(getMission(), position))).toBeNull()
    expect(getMission().scans).toBe(3)
  })

  it('completes a slow guided flight with a missed scan in every sector and deliberate decision pauses', () => {
    startMission(h)
    let position = launchPosition()
    const stops = [
      { miss: [-12, -9], beforeFlight: 60, inspecting: 28, afterDiscovery: 14 },
      { miss: [23, -23], beforeFlight: 12, inspecting: 8, afterDiscovery: 7 },
      { miss: [-6, 48], beforeFlight: 12, inspecting: 9, afterDiscovery: 5 },
    ] as const
    const discoveries = []
    for (const stop of stops) {
      tickMission(stop.beforeFlight, 0, false)
      const area = explorationGuidance(createObservation(getMission(), position))!
      position = fly(position, drone(...stop.miss), 6)
      tickMission(stop.inspecting, 0, false)
      expect(scanVillage(position, h).found).toBeNull()
      const guide = explorationGuidance(createObservation(getMission(), position))!
      expect(guide.label).toBe(area.label)
      position = fly(position, drone(guide.position.x, guide.position.z), 6)
      const g = deriveGuidance(getMission(), position, getIntelligence(getMission(), position))
      expect(g.id).toBe('scan')
      const scan = scanVillage(position, h)
      expect(scan.found).toBeTruthy()
      discoveries.push({ name: scan.found, elapsed: getMission().elapsed, battery: getMission().battery })
      tickMission(stop.afterDiscovery, 0, false)
      while (getMission().status === 'active' && getMission().villages.some(v => v.discovered && !v.connected)) {
        const next = recommendRelays(getMission(), position).find(candidate => candidate.feasible)
        expect(next).toBeDefined()
        position = fly(position, drone(next!.position.x, next!.position.z), 6)
        tickMission(3, 0, false)
        expect(deployRelay(position, h).ok).toBe(true)
      }
    }
    const report = deriveDebrief(getMission())
    expect(report).toMatchObject({ outcome: 'successful', scans: 6, connected: 3, relays: 4 })
    expect(report.elapsed).toBeGreaterThan(175)
    expect(report.battery).toBeGreaterThan(30)
    console.log('SZ02B1_BEGINNER_SIMULATION', JSON.stringify({ stops, discoveries, report }))
  })

  it('recovers an isolated mast without refunding deployment charge', () => {
    startMission(h)
    const position = fly(launchPosition(), drone(-70, -42), 7)
    expect(deployRelay(position, h).ok).toBe(true)
    const before = getMission()
    expect(before.reachable).not.toContain(before.relays[0].id)
    expect(retrieveRelay(position).ok).toBe(true)
    expect(getMission()).toMatchObject({ relayInventory: 5, relays: [], battery: before.battery, totalDeployments: 1 })
    console.log('SZ02B1_RECOVERY', JSON.stringify(deriveDebrief(getMission())))
  })

  it('allows several minutes of normal flight with scans and still depletes after sustained waste', () => {
    startMission(h)
    for (let leg = 0; leg < 6; leg++) {
      tickMission(38, 10, false)
      scanVillage(launchPosition(), h)
    }
    expect(getMission().elapsed).toBeCloseTo(228)
    expect(getMission().battery).toBeGreaterThan(10)
    for (let leg = 0; leg < 12 && getMission().status === 'active'; leg++) tickMission(4, 18.5, true)
    expect(getMission()).toMatchObject({ status: 'failed', battery: 0, failureReason: 'Drone battery depleted' })
    console.log('SZ02B1_DEPLETION', JSON.stringify(deriveDebrief(getMission())))
  })

  it.each(layouts.slice(0, 2))('$name tolerates independent integer-grid placement perturbations', ({ name, sites }) => {
    const measurements = []
    for (const radius of [1, 2]) {
      let pass = 0, total = 0
      for (let relay = 0; relay < sites.length; relay++) for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
        const altered = sites.map(([x, z], i) => i === relay ? [x + dx, z + dz] : [x, z])
        total++; if (connected(altered)) pass++
      }
      expect(pass / total).toBeGreaterThan(.75)
      measurements.push({ radius, pass, total })
    }
    console.log('SZ03B2_PERTURBATIONS', JSON.stringify({ name, measurements }))
  })

  it('selected route perturbations also complete through deployment and discovery transactions', () => {
    for (const offset of [-.5, .5, 1]) {
      restartMission(); startMission(h)
      for (const [x, z] of layouts[0].sites) expect(deployRelay(drone(x + offset, z - offset), h).ok).toBe(true)
      for (const village of MISSION.villages) expect(scanVillage(drone(village.position.x, village.position.z), h).found).toBe(village.name)
      expect(getMission().status).toBe('completed')
      expect(deriveDebrief(getMission())).toMatchObject({ outcome: 'successful', relays: 4, connected: 3, scans: 3 })
    }
  })

  it('does not preserve the audit greedy layout that relied on unintended settlement forwarding', () => {
    expect(connected([[12, -24], [0, 36]])).toBe(false)
  })

  it.each([[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]])('AURA-guided actual mission stays recoverable for discovery order %s/%s/%s', (a, b, c) => {
    startMission(h)
    let position = launchPosition()
    for (const index of [a, b, c]) {
      const village = MISSION.villages[index]
      position = fly(position, drone(village.position.x, village.position.z))
      expect(scanVillage(position, h).found).toBe(village.name)
      for (let action = 0; action < MISSION.relayCount && getMission().status === 'active'; action++) {
        const next = recommendRelays(getMission(), position).find(c => c.feasible)
        if (!next) break
        position = fly(position, drone(next.position.x, next.position.z))
        expect(deployRelay(position, h).ok).toBe(true)
      }
    }
    expect(getMission().status).toBe('completed')
    expect(getMission().battery).toBeGreaterThan(0)
    console.log('SZ03B2_GUIDED_ROUTE', JSON.stringify({ order: [a, b, c], ...deriveDebrief(getMission()) }))
  })

  it('measures bounded recommendation times for representative production states', () => {
    startMission(h)
    const initial = getMission()
    const known = { ...initial, villages: initial.villages.map(v => ({ ...v, discovered: true, connected: initial.reachable.includes(v.id) })) }
    const relays = [[0, 0], [6, 0], [12, 0], [18, 0]].map(([x, z], i) => ({ id: `relay-${i + 1}`, position: ground(x, z) }))
    const network = calculateNetwork(relays, h)
    const states = [
      { name: 'unsearched', state: initial, terrain: h },
      { name: 'one known', state: { ...known, villages: known.villages.map((v, i) => ({ ...v, discovered: i === 0, connected: false })) }, terrain: h },
      { name: 'all known', state: known, terrain: h },
      { name: '2.1 percent', state: { ...known, battery: 2.1 }, terrain: h },
      { name: 'zero inventory', state: { ...known, relayInventory: 0 }, terrain: h },
      { name: 'four existing relays', state: { ...known, ...network, relays, relayInventory: 1, totalDeployments: 4, villages: known.villages.map(v => ({ ...v, connected: network.reachable.includes(v.id) })) }, terrain: h },
      { name: 'two-step fallback (synthetic known objective)', state: { ...initial, villages: [{ id: 'known-far', name: 'KNOWN FAR', position: { x: 85, y: 0, z: 85 }, discovered: true, connected: false }] }, terrain: () => 0 },
    ]
    for (const { name, state, terrain } of states) {
      restartMission(); startMission(terrain)
      getIntelligence(state, drone(-5, 4)) // warmup
      const times: number[] = []
      for (let i = 0; i < 20; i++) {
        const start = performance.now(); const result = getIntelligence(state, drone(-5, 4)); times.push(performance.now() - start)
        expect(result.recommendations.length).toBeLessThanOrEqual(5)
      }
      times.sort((a, b) => a - b)
      const top = recommendRelays(state, drone(-5, 4), terrain)[0]
      console.log('SZ03B2_TIMING', JSON.stringify({ name, runs: times.length, medianMs: (times[9] + times[10]) / 2, p95Ms: times[18], maxMs: times[19], top }))
    }
  })
})
