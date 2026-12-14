import { beforeEach, describe, expect, it } from 'vitest'
import { deployRelay, failMission, getMission, launchPosition, MISSION, restartMission, retrieveRelay, scanVillage, startMission, terrainHeight, tickMission, togglePause } from '../mission'
import { getIntelligence } from '../intelligence'
import { EXPANDED_MISSION_ROUTES } from '../test/missionRoutes'
import { DispatchLog } from './dispatch'
import { deriveGuidance } from './guidance'

const launch = launchPosition()
const at = (x: number, z: number) => ({ x, y: terrainHeight(x, z) + 2, z })
const advance = (seconds: number) => tickMission(seconds, 0, false)

describe('AURA emergency dispatch', () => {
  let log: DispatchLog
  const read = () => log.update(getMission(), launch, null)
  beforeEach(() => {
    restartMission()
    startMission(terrainHeight)
    log = new DispatchLog()
  })

  it('has one launch call, freezes expiry during pause and stops on failure', () => {
    const message = read()
    expect(message).toContain('Operation Lifeline')
    advance(5)
    togglePause()
    advance(99)
    expect(read()).toBe('')
    togglePause()
    expect(read()).toBe(message)
    advance(1.5)
    expect(read()).toBe('')
    failMission('test')
    expect(read()).toBe('')
    restartMission()
    startMission(terrainHeight)
    log = new DispatchLog()
    expect(read()).toBe(message)
  })

  it('uses only the public waypoint for approaches and suppresses repeat visits and misses', () => {
    read()
    advance(8)
    const mission = getMission()
    const marker = deriveGuidance(mission, launch, getIntelligence(mission, launch)).waypoint!
    const near = { ...marker.position, x: marker.position.x + 9 }
    expect(log.update(mission, launch, marker)).toBe('')
    expect(log.update(mission, mission.villages[0].position, null)).toBe('')
    const message = log.update(mission, near, marker)
    expect(message).toContain('hillside search area')
    for (const village of mission.villages) expect(message).not.toContain(village.name)
    expect(scanVillage(launch, terrainHeight).found).toBeNull()
    expect(read()).toBe('')
    advance(10)
    expect(log.update(getMission(), near, marker)).toBe('')
  })

  it('withdraws an approach on departure and preserves the first relay call', () => {
    read()
    const mission = getMission()
    const marker = deriveGuidance(mission, launch, getIntelligence(mission, launch)).waypoint!
    expect(log.update(mission, marker.position, marker)).toContain('hillside')
    expect(log.update(mission, launch, marker)).toBe('')
    expect(log.update(mission, marker.position, marker)).toBe('')
    expect(deployRelay(launch, terrainHeight).ok).toBe(true)
    expect(read()).toContain('online')
  })

  it.each(['slide', 'mast', 'ford'])('reports %s damage only after discovery', damage => {
    const index = ['slide', 'mast', 'ford'].indexOf(damage)
    expect(read()).not.toContain(damage)
    const village = MISSION.villages[index]
    expect(scanVillage(village.position, terrainHeight).found).toBe(village.name)
    expect(read()).toContain(damage)
    advance(7)
    scanVillage(village.position, terrainHeight)
    expect(read()).toBe('')
  })

  it('distinguishes isolated and reachable relays, suppresses rapid updates and ignores rejected placements', () => {
    read()
    expect(deployRelay(at(150, 150), terrainHeight).ok).toBe(true)
    expect(read()).toContain('isolated')
    expect(deployRelay(launch, terrainHeight).ok).toBe(true)
    expect(read()).toBe('')
    advance(7)
    expect(deployRelay(launch, terrainHeight).ok).toBe(false)
    expect(read()).toBe('')
    expect(deployRelay(at(1, 5), terrainHeight).ok).toBe(true)
    expect(read()).toContain('online')
  })

  it('reports confirmed restoration and revokes it on a confirmed disconnection', () => {
    read()
    scanVillage(MISSION.villages[1].position, terrainHeight)
    expect(read()).toContain('mast')
    const sites = EXPANDED_MISSION_ROUTES[0].sites
    for (const [x, z] of sites.slice(0, 3)) expect(deployRelay(at(x, z), terrainHeight).ok).toBe(true)
    expect(read()).toMatch(/RELAY SITE 04 linked.*2 settlements still offline/)
    const relay = at(...sites[2])
    expect(retrieveRelay(relay).ok).toBe(false)
    expect(read()).toContain('linked')
    expect(retrieveRelay(relay).ok).toBe(true)
    expect(read()).toContain('link lost')
    expect(deployRelay(relay, terrainHeight).ok).toBe(true)
    expect(read()).toContain('RELAY SITE 04 linked')
  })

  it('reports scan and restoration together for a pre-existing link', () => {
    read()
    for (const [x, z] of EXPANDED_MISSION_ROUTES[0].sites) deployRelay(at(x, z), terrainHeight)
    scanVillage(MISSION.villages[2].position, terrainHeight)
    expect(read()).toMatch(/ford.*Base can now respond/)
    for (const village of MISSION.villages.slice(0, 2)) scanVillage(village.position, terrainHeight)
    expect(getMission().status).toBe('completed')
    expect(read()).toBe('')
  })

  it('announces low battery once using the mission threshold', () => {
    read()
    advance((MISSION.battery - MISSION.lowBattery) / MISSION.drainPerSecond - 1)
    expect(read()).not.toContain('Low battery')
    advance(2)
    expect(read()).toMatch(/Low battery.*3 settlements still offline/)
    advance(8)
    expect(read()).toBe('')
    advance((MISSION.lowBattery - MISSION.criticalBattery) / MISSION.drainPerSecond)
    expect(read()).toContain('Critical battery')
    advance(8)
    expect(read()).toBe('')
  })

  it('gives one reminder per stall and rearms only after real progress', () => {
    read()
    advance(44)
    expect(read()).toBe('')
    advance(2)
    expect(read()).toContain('report blocked routes')
    advance(50)
    expect(read()).toBe('')
    scanVillage(MISSION.villages[0].position, terrainHeight)
    expect(read()).toContain('landslide')
    advance(46)
    expect(read()).toContain('3 settlements still offline')
  })

  it('reports exhausted inventory with actionable recovery and never reports rejected deployments', () => {
    read()
    const sites = [[150, 150], [-150, 150], [-150, -150], [150, -150], [140, 140]] as const
    for (const [x, z] of sites) expect(deployRelay(at(x, z), terrainHeight).ok).toBe(true)
    expect(read()).toMatch(/No spare relays.*Recover an isolated unit/)
    advance(8)
    expect(deployRelay(launch, terrainHeight).ok).toBe(false)
    expect(read()).toBe('')
    expect(retrieveRelay(at(150, 150)).ok).toBe(true)
    expect(read()).toBe('')
    expect(deployRelay(at(150, 150), terrainHeight).ok).toBe(true)
    expect(read()).toContain('No spare relays')
  })
})
