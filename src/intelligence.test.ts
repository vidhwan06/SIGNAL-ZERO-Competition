import { beforeEach, describe, expect, it } from 'vitest'
import { calculateNetwork, deployRelay, getMission, restartMission, startMission, scanVillage, MISSION, terrainHeight, validateRelayPlacement, type MissionState, type Vec3 } from './mission'
import { createObservation, getIntelligence, recommendRelays } from './intelligence'

const startKnown = () => {
  startMission(terrainHeight)
  const v = MISSION.villages[0]
  scanVillage({ ...v.position, y: terrainHeight(v.position.x, v.position.z) + 2 }, terrainHeight)
}
const east = MISSION.villages[0].position
const drone: Vec3 = { x: -5, y: terrainHeight(-5, 4) + 2, z: 4 }
beforeEach(restartMission)

describe('gameplay intelligence', () => {
  it('returns deterministic feasible candidates using authoritative range and LOS', () => {
    startKnown()
    const a = recommendRelays(getMission(), drone), b = recommendRelays(getMission(), drone)
    expect(a.length).toBeGreaterThan(0); expect(a).toEqual(b); expect(a[0].position).toHaveProperty('x')
    expect(a[0].estimatedBattery.deployment).toBe(MISSION.deployCost * (a[0].futurePositions.length + 1))
    for (const candidate of a) expect(validateRelayPlacement(getMission(), candidate.position, terrainHeight)).toBeNull()
  })
  it('filters locations that cannot reach the existing network and honors inventory/battery', () => {
    startKnown()
    const state = getMission()
    const exhausted = { ...state, relayInventory: 0 }
    expect(recommendRelays(exhausted, drone)).toEqual([])
    expect(recommendRelays({ ...state, battery: 0 }, drone)).toEqual([])
    const isolated: MissionState = { ...state, relays: [{ id: 'relay-1', position: { x: 80, y: terrainHeight(80,80), z: 80 } }], relayInventory: 4 }
    expect(recommendRelays(isolated, drone).every(r => r.position.x !== 80 || r.position.z !== 80)).toBe(true)
  })
  it('keeps hidden village identities and coordinates out of observation and objectives', () => {
    startMission(terrainHeight)
    const result = getIntelligence(getMission(), drone)
    expect(result.observation.disconnectedVillages).toEqual([])
    expect(JSON.stringify(result)).not.toContain('kelagur')
  })
  it('prioritizes discovered disconnected villages and supports multi-hop network opportunities', () => {
    startKnown()
    const result = getIntelligence(getMission(), drone)
    expect(result.objective).toBeTruthy()
    expect(result.recommendations.some(r => r.targetVillageIds.length > 0)).toBe(true)
    // A relay attached to the reachable base network may then link onward to the village.
    expect(result.recommendations.some(r => {
      const relays = [r.position, ...r.futurePositions].map((p, i) => ({ id: `relay-${i + 1}`, position: { ...p, y: terrainHeight(p.x, p.z) } }))
      return calculateNetwork(relays, terrainHeight).reachable.includes('kelagur')
    })).toBe(true)
  })
  it('rejects candidates whose terrain blocks every reachable link', () => {
    const ridge = (x: number) => Math.abs(x - 30) < 12 ? 100 : 0
    startMission(ridge)
    scanVillage({ ...east, y: 2 }, ridge)
    const candidates = recommendRelays(getMission(), drone, ridge)
    expect(candidates).toEqual([])
  })
  it('uses an explicitly supplied custom terrain for candidate placement and network LOS', () => {
    // A conical ridge blocks the direct path, while its summit is a valid relay
    // site with unobstructed links down the slopes to both endpoints.
    const customTerrain = (x: number, z: number) => Math.max(0, 15 - Math.hypot(x - 29, z + 17) * 0.5)
    startMission(customTerrain)
    scanVillage({ ...east, y: 2 }, customTerrain)
    expect(getMission().villages[0].discovered).toBe(true)
    expect(getMission().villages[0].connected).toBe(false)
    const candidates = recommendRelays(getMission(), drone, customTerrain)
    expect(candidates.length).toBeGreaterThan(0)
    expect(candidates.every(c => c.position.y === customTerrain(c.position.x, c.position.z) + 1.1)).toBe(true)
  })
  it('refreshes recommendations when authoritative mission resources change', () => {
    startKnown()
    const before = recommendRelays(getMission(), drone)
    deployRelay(before[0].position, terrainHeight)
    const after = recommendRelays(getMission(), drone)
    expect(after).not.toEqual(before)
    expect(after.every(c => validateRelayPlacement(getMission(), c.position, terrainHeight) === null)).toBe(true)
  })
  it('offers no actions after completion or failure', () => {
    const state = getMission()
    expect(getIntelligence({ ...state, status: 'completed' }, drone).advisories).toEqual([])
    expect(getIntelligence({ ...state, status: 'failed' }, drone).recommendations).toEqual([])
  })
  it('serializes only currently discovered facts', () => {
    const observation = createObservation(getMission(), drone)
    expect(JSON.stringify(observation)).not.toContain('KELAGUR VILLAGE')
  })
})
