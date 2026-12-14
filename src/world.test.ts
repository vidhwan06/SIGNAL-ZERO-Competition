import { beforeEach, describe, expect, it } from 'vitest'
import { createObservation, explorationGuidance } from './intelligence'
import { getMission, launchPosition, MISSION, restartMission, startMission, terrainHeight, validateRelayPlacement } from './mission'
import { worldToMap } from './ui/tactical'
import { TERRAIN_SIZE, withinFlightBounds, WORLD } from './world'

beforeEach(() => { restartMission(); startMission(terrainHeight) })

describe('expanded flight and mission geography', () => {
  it('uses a 356 m radio and flight square with a two-metre terrain apron on every side', () => {
    const { bounds, terrainHalfSize } = WORLD
    expect(bounds * 2).toBe(356)
    expect(TERRAIN_SIZE / 2 - bounds).toBe(2)
    expect(terrainHalfSize).toBe(TERRAIN_SIZE / 2)
    for (const [x, z] of [[bounds, bounds], [-bounds, bounds], [bounds, -bounds], [-bounds, -bounds]]) {
      expect(withinFlightBounds(x, z)).toBe(true)
      expect(validateRelayPlacement(getMission(), { x, z, y: terrainHeight(x, z) + 2 }, terrainHeight)).toBeNull()
      const outside = x + Math.sign(x) * .01
      expect(withinFlightBounds(outside, z)).toBe(false)
      expect(validateRelayPlacement(getMission(), { x: outside, z, y: terrainHeight(outside, z) + 2 }, terrainHeight)).toBe('OUTSIDE DEPLOYMENT ZONE')
    }
    expect(worldToMap({ x: -bounds, z: -bounds })).toEqual({ x: 12, y: 12 })
    expect(worldToMap({ x: bounds, z: bounds })).toEqual({ x: 168, y: 168 })
  })

  it('separates settlement scans from launch and from one another without extending the scan or radio range', () => {
    const launch = launchPosition()
    expect(launch.y).toBe(terrainHeight(launch.x, launch.z) + 2)
    for (const [i, { position }] of MISSION.villages.entries()) {
      expect(position.y).toBe(terrainHeight(position.x, position.z))
      expect(Math.hypot(position.x - launch.x, position.z - launch.z)).toBeGreaterThan(MISSION.relayRange)
      for (const other of MISSION.villages.slice(i + 1)) {
        expect(Math.hypot(position.x - other.position.x, position.z - other.position.z)).toBeGreaterThan(2 * MISSION.scanRange)
      }
    }
  })

  it('guides a lost drone at the edge back to a dispatch sector without disclosing settlements', () => {
    const position = { x: 151, z: -143, y: terrainHeight(151, -143) + 2 }
    const observation = createObservation(getMission(), position)
    const waypoint = explorationGuidance(observation)
    expect(waypoint).toEqual(explorationGuidance(createObservation(getMission(), launchPosition())))
    expect(waypoint?.label).toBe('Northwest hillside')
    expect(waypoint?.radius).toBe(5)
    expect(observation.disconnectedVillages).toEqual([])
  })
})
