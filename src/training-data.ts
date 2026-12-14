import { calculateNetwork, MISSION, nextRelayId, terrainHeight, validateRelayPlacement, type MissionState, type Vec3 } from './mission'
import { estimateRelayBattery, recommendRelays } from './intelligence'

export type TrainingSplit = 'train' | 'validation' | 'test'
export type RelayTrainingExample = {
  scenarioId: string
  split: TrainingSplit
  observation: {
    battery: number
    relayInventory: number
    dronePosition: Vec3
    connectedVillageCount: number
    disconnectedVillageCount: number
    relayCount: number
    reachableRelayCount: number
  }
  candidate: {
    x: number; y: number; z: number; travelBattery: number; deploymentBattery: number
    existingScore: number; newlyConnectedKnownVillageCount: number; feasible: boolean
  }
  outcome: {
    newlyConnectedKnownVillages: number
    relaysConsumed: number
    estimatedBatteryConsumed: number
    knownObjectivesComplete: boolean
    remainingRelays: number
    remainingBattery: number
    extensionOpportunities: number
    utility: number
  }
}

export type PilotResult = { examples: RelayTrainingExample[]; validScenarios: number; rejectedScenarios: number; heuristicDisagreements: number; scenarioCount: number }

const terrainFor = (index: number) => index % 3 === 0 ? terrainHeight : index % 3 === 1 ? (_x: number, _z: number) => 0 : (x: number, z: number) => Math.abs(x) < 8 && Math.abs(z) < MISSION.bounds ? 13 : 0
const seeded = (seed: number) => { let value = seed >>> 0; return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 0x100000000 } }
const splitFor = (index: number): TrainingSplit => index % 10 === 0 ? 'test' : index % 10 === 1 || index % 10 === 2 ? 'validation' : 'train'

function scenarioState(index: number, random: () => number, terrain: (x: number, z: number) => number): { state: MissionState; drone: Vec3 } {
  const discoveredCount = 1 + Math.floor(random() * MISSION.villages.length)
  const discovered = new Set(MISSION.villages.map((_, i) => i).sort(() => random() - 0.5).slice(0, discoveredCount))
  // Sparse, deterministic networks vary topology without inserting hidden village data into observations.
  const relays: MissionState['relays'] = []
  const relayCount = Math.floor(random() * 3)
  const sites = [{ x: 8, z: -13.5 }, { x: -19.5, z: -7.5 }, { x: 0, z: 21.5 }, { x: 25, z: 8 }, { x: -30, z: 16 }]
  for (let i = 0; i < relayCount; i++) {
    const site = sites[(index + i * 2) % sites.length]
    const position = { x: site.x, y: terrain(site.x, site.z), z: site.z }
    if (!validateRelayPlacement({ status: 'active', relayInventory: 5, relays, battery: 100 } as MissionState, { ...position, y: position.y + 2 }, terrain)) relays.push({ id: `relay-${i + 1}`, position })
  }
  const network = calculateNetwork(relays, terrain)
  const villages = MISSION.villages.map((v, i) => ({ ...v, position: { ...v.position }, discovered: discovered.has(i), connected: discovered.has(i) && network.reachable.includes(v.id) }))
  const battery = 16 + Math.floor(random() * 85)
  const state: MissionState = { status: 'active', elapsed: 0, battery, relayInventory: 1 + Math.floor(random() * 5), relays, villages, links: network.links, reachable: network.reachable, failureReason: null, scans: discoveredCount, rejectedDeployments: 0, totalDeployments: relays.length, scanHistory: [] }
  const x = MISSION.base.position.x + Math.round(random() * 20 - 10)
  const z = MISSION.base.position.z + Math.round(random() * 20 - 10)
  return { state, drone: { x, y: terrain(x, z) + 2, z } }
}

function rollout(initial: MissionState, first: Vec3, drone: Vec3, terrain: (x: number, z: number) => number, depth: number) {
  let state = initial
  let batterySpent = 0
  let relaysConsumed = 0
  const initialConnected = new Set(state.villages.filter(v => v.discovered && v.connected).map(v => v.id))
  let position = drone
  for (let step = 0; step < depth; step++) {
    const choice = step === 0 ? { position: first } : recommendRelays(state, position, terrain)[0]
    if (!choice || state.relayInventory <= 0) break
    const cost = estimateRelayBattery(position, [choice.position], terrain).total
    if (cost > state.battery) break
    const ground = { x: choice.position.x, y: terrain(choice.position.x, choice.position.z), z: choice.position.z }
    if (validateRelayPlacement(state, { ...ground, y: ground.y + 1.1 }, terrain)) break
    const relays = [...state.relays, { id: nextRelayId(state), position: ground }]
    const network = calculateNetwork(relays, terrain)
    const villages = state.villages.map(v => ({ ...v, connected: v.discovered && network.reachable.includes(v.id) }))
    state = { ...state, totalDeployments: state.totalDeployments + 1, relays, relayInventory: state.relayInventory - 1, battery: state.battery - cost, links: network.links, reachable: network.reachable, villages }
    batterySpent += cost; relaysConsumed++; position = choice.position
  }
  const newlyConnected = state.villages.filter(v => v.discovered && v.connected && !initialConnected.has(v.id)).length
  const disconnected = state.villages.filter(v => v.discovered && !v.connected)
  const opportunities = disconnected.length ? recommendRelays(state, position, terrain).length : 0
  const complete = state.villages.filter(v => v.discovered).every(v => v.connected)
  return { newlyConnectedKnownVillages: newlyConnected, relaysConsumed, estimatedBatteryConsumed: batterySpent, knownObjectivesComplete: complete, remainingRelays: state.relayInventory, remainingBattery: state.battery, extensionOpportunities: opportunities, utility: newlyConnected * 1000 + (complete ? 500 : 0) + opportunities * 10 - relaysConsumed * 10 - batterySpent }
}

export function generatePilot(seed = 20261211, scenarioCount = 100, lookahead = 3): PilotResult {
  const random = seeded(seed), examples: RelayTrainingExample[] = []
  let validScenarios = 0, rejectedScenarios = 0, heuristicDisagreements = 0
  for (let index = 0; index < scenarioCount; index++) {
    const terrain = terrainFor(index), { state, drone } = scenarioState(index, random, terrain)
    const recommendations = recommendRelays(state, drone, terrain)
    if (!recommendations.length) { rejectedScenarios++; continue }
    validScenarios++
    const outcomes = recommendations.map(c => rollout(state, c.position, drone, terrain, lookahead))
    const bestOutcome = outcomes.reduce((best, outcome, i) => outcome.utility > outcomes[best].utility ? i : best, 0)
    if (bestOutcome !== 0) heuristicDisagreements++
    const connectedVillageCount = state.villages.filter(v => v.discovered && v.connected).length
    for (let i = 0; i < recommendations.length; i++) {
      const candidate = recommendations[i], outcome = outcomes[i]
      examples.push({ scenarioId: `sz02c2-${seed}-${String(index).padStart(3, '0')}`, split: splitFor(index),
        observation: { battery: state.battery, relayInventory: state.relayInventory, dronePosition: { ...drone }, connectedVillageCount, disconnectedVillageCount: state.villages.filter(v => v.discovered && !v.connected).length, relayCount: state.relays.length, reachableRelayCount: state.relays.filter(r => state.reachable.includes(r.id)).length },
        candidate: { x: candidate.position.x, y: candidate.position.y, z: candidate.position.z, travelBattery: candidate.estimatedBattery.travel, deploymentBattery: candidate.estimatedBattery.deployment, existingScore: candidate.score, newlyConnectedKnownVillageCount: candidate.targetVillageIds.length, feasible: candidate.feasible }, outcome })
    }
  }
  return { examples, validScenarios, rejectedScenarios, heuristicDisagreements, scenarioCount }
}
