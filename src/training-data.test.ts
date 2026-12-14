import { beforeEach, describe, expect, it } from 'vitest'
import { getMission, MISSION, restartMission } from './mission'
import { generatePilot } from './training-data'

beforeEach(() => restartMission())

describe('isolated gameplay training pilot', () => {
  it('does not mutate live mission state', () => {
    const before = getMission()
    generatePilot(41, 8, 2)
    expect(getMission()).toBe(before)
  })

  it('is reproducible for a seed and scenario split', () => {
    const first = generatePilot(1234, 12, 2)
    expect(generatePilot(1234, 12, 2)).toEqual(first)
    const byScenario = new Map<string, Set<string>>()
    for (const example of first.examples) byScenario.set(example.scenarioId, new Set([...(byScenario.get(example.scenarioId) ?? []), example.split]))
    expect(byScenario.size).toBeGreaterThan(0)
    expect([...byScenario.values()].every(splits => splits.size === 1)).toBe(true)
  })

  it('emits finite valid features and player-safe labels without hidden village identities', () => {
    const result = generatePilot(99, 10, 2)
    expect(result.validScenarios).toBeGreaterThan(0)
    for (const example of result.examples) {
      const vector: number[] = [example.observation.battery, example.observation.relayInventory, example.observation.dronePosition.x, example.observation.dronePosition.y, example.observation.dronePosition.z, example.candidate.x, example.candidate.y, example.candidate.z, example.candidate.travelBattery, example.candidate.deploymentBattery, example.candidate.existingScore, example.outcome.utility]
      expect(vector.every(Number.isFinite)).toBe(true)
      expect(example.outcome.newlyConnectedKnownVillages).toBeGreaterThanOrEqual(0)
      expect(example.outcome.relaysConsumed).toBeLessThanOrEqual(3)
    }
    const serialized = JSON.stringify(result.examples)
    for (const hiddenId of ['kelagur', 'relay-site-04', 'ridge-outpost', 'KELAGUR VILLAGE', 'RELAY SITE 04', 'RIDGE OUTPOST']) expect(serialized).not.toContain(hiddenId)
  })

  it('uses only candidate coordinates and ranking features exposed by the baseline intelligence', () => {
    const result = generatePilot(20261211, 100, 1)
    const example = result.examples[0]
    expect(example).toBeDefined()
    expect(example.candidate).toMatchObject({ feasible: true, deploymentBattery: MISSION.deployCost })
    expect(example.observation).not.toHaveProperty('villages')
    expect(example.candidate).not.toHaveProperty('targetVillageIds')
  })
})
