import { useSyncExternalStore } from 'react'
import { terrainHeight, withinFlightBounds, WORLD } from './world'

export { terrainHeight } from './world'

export type Vec3 = { x: number; y: number; z: number }
export type MissionStatus = 'ready' | 'active' | 'paused' | 'completed' | 'failed'
export type Village = { id: string; name: string; position: Vec3; discovered: boolean; connected: boolean }
export type Relay = { id: string; position: Vec3 }
export type Link = { from: string; to: string }
export type MissionState = {
  status: MissionStatus; elapsed: number; battery: number; relayInventory: number; relays: Relay[]
  villages: Village[]; links: Link[]; reachable: string[]; failureReason: string | null
  scans: number; rejectedDeployments: number; totalDeployments: number
  scanHistory: Pick<Vec3, 'x' | 'z'>[]
}

export const MISSION = {
  base: { id: 'base', position: { x: -5, y: 0, z: 4 } as Vec3 },
  villages: [
    { id: 'kelagur', name: 'KELAGUR VILLAGE', position: { x: 62, y: terrainHeight(62, -38), z: -38 } },
    { id: 'relay-site-04', name: 'RELAY SITE 04', position: { x: -52, y: terrainHeight(-52, -29), z: -29 } },
    { id: 'ridge-outpost', name: 'RIDGE OUTPOST', position: { x: 15, y: terrainHeight(15, 83), z: 83 } },
  ],
  relayCount: 5, battery: 100, scanRange: 22, scanCost: 0.75, deployCost: 1.5,
  relayRange: 48, maxDeploymentHeight: 24, duplicateDistance: 5, antennaHeight: 2.4,
  clearance: 1.2, losSamples: 16, drainPerSecond: 0.04, movementDrain: 0.033, boostDrain: 0.38,
  lowBattery: 25, criticalBattery: 10, bounds: WORLD.bounds,
} as const

export function launchPosition(): Vec3 {
  const { x, z } = MISSION.base.position
  return { x, y: terrainHeight(x, z) + 2, z }
}

// Shared flight configuration; values match the accepted flight controller.
export const FLIGHT = { sidewaysSpeed: 8, verticalSpeed: 7, forwardSpeed: 10, boostMultiplier: 1.85 } as const
export const SEARCH_HISTORY_LIMIT = 128
export const RETRIEVAL_RANGE = 5

const initial = (): MissionState => ({ status: 'ready', elapsed: 0, battery: MISSION.battery, relayInventory: MISSION.relayCount, relays: [],
  villages: MISSION.villages.map(v => ({ ...v, position: { ...v.position }, discovered: false, connected: false })), links: [], reachable: ['base'], failureReason: null, scans: 0, rejectedDeployments: 0, totalDeployments: 0, scanHistory: [] })
let state = initial()
let pendingRetrieval: { id: string; relays: Relay[]; affected: string; expires: number } | null = null
let activeTerrain: Terrain = terrainHeight
let unsentElapsed = 0
let unsentDrain = 0
const listeners = new Set<() => void>()
const publish = (next: MissionState) => { state = next; listeners.forEach(fn => fn()) }
export const getMission = () => state
export const getMissionTerrain = () => activeTerrain
export const subscribeMission = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn) }
export const useMission = () => useSyncExternalStore(subscribeMission, getMission, getMission)

type Terrain = (x: number, z: number) => number
const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export function hasLineOfSight(a: Vec3, b: Vec3, terrain: Terrain) {
  for (let i = 1; i < MISSION.losSamples; i++) {
    const t = i / MISSION.losSamples, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t
    const lineY = a.y + (b.y - a.y) * t
    if (terrain(x, z) + MISSION.clearance > lineY) return false
  }
  return true
}

export type NetworkNode = { id: string; position: Vec3; kind: 'base' | 'relay' | 'settlement' }

/** Identifiers never confer forwarding rights. Settlements are terminal, even relay-site-04. */
export function calculateNodeNetwork(nodes: NetworkNode[], terrain: Terrain) {
  const kinds = new Map(nodes.map(node => [node.id, node.kind]))
  const links: Link[] = []
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (nodes[i].kind === 'settlement' && nodes[j].kind === 'settlement') continue
    if (distance(nodes[i].position, nodes[j].position) <= MISSION.relayRange && hasLineOfSight(nodes[i].position, nodes[j].position, terrain)) links.push({ from: nodes[i].id, to: nodes[j].id })
  }
  const base = nodes.find(n => n.kind === 'base')
  const reachable = new Set(base ? [base.id] : []), queue = base ? [base.id] : []
  while (queue.length) { const current = queue.shift()!; for (const link of links) {
    const next = link.from === current ? link.to : link.to === current ? link.from : null
    if (next && !reachable.has(next)) { reachable.add(next); if (kinds.get(next) === 'base' || kinds.get(next) === 'relay') queue.push(next) }
  } }
  return { links, reachable: [...reachable] }
}

export function networkNodes(relays: Relay[], terrain: Terrain, villages: readonly { id: string; position: Vec3 }[] = MISSION.villages): NetworkNode[] {
  return [
    { id: MISSION.base.id, position: { ...MISSION.base.position, y: terrain(MISSION.base.position.x, MISSION.base.position.z) + MISSION.antennaHeight }, kind: 'base' },
    ...relays.map(r => ({ ...r, position: { ...r.position, y: r.position.y + MISSION.antennaHeight }, kind: 'relay' })),
    ...villages.map(v => ({ id: v.id, position: { ...v.position, y: terrain(v.position.x, v.position.z) + MISSION.antennaHeight }, kind: 'settlement' })),
  ] as NetworkNode[]
}

export function calculateNetwork(relays: Relay[], terrain: Terrain, villages: readonly { id: string; position: Vec3 }[] = MISSION.villages) {
  return calculateNodeNetwork(networkNodes(relays, terrain, villages), terrain)
}

function withNetwork(s: MissionState, terrain: Terrain): MissionState {
  const network = calculateNetwork(s.relays, terrain)
  const connectedIds = new Set(network.links.flatMap(l => [l.from, l.to]).filter(id => network.reachable.includes(id)))
  const villages = s.villages.map(v => ({ ...v, connected: v.discovered && network.reachable.includes(v.id) && connectedIds.has(v.id) }))
  const next = { ...s, links: network.links, reachable: network.reachable, villages }
  return next.status === 'active' && villages.every(v => v.discovered && v.connected) ? { ...next, status: 'completed' } : next
}

export const startMission = (terrain: Terrain) => { if (state.status === 'ready') { activeTerrain = terrain; publish(withNetwork({ ...state, status: 'active' }, terrain)) } }
export const togglePause = () => { pendingRetrieval = null; if (state.status === 'active') publish({ ...settleFlight(), status: 'paused' }); else if (state.status === 'paused') publish({ ...state, status: 'active' }) }

export const flightDrainRate = (speed: number, boost: boolean) => MISSION.drainPerSecond + speed * MISSION.movementDrain + (boost ? MISSION.boostDrain : 0)
const availableBattery = () => Math.max(0, state.battery - unsentDrain)
export const getAvailableBattery = availableBattery
function settleFlight(): MissionState {
  const next = { ...state, elapsed: state.elapsed + unsentElapsed, battery: availableBattery() }
  unsentElapsed = 0
  unsentDrain = 0
  return next
}
function batteryOutcome(next: MissionState): MissionState {
  return next.status === 'active' && next.battery <= 0 ? { ...next, status: 'failed', failureReason: 'Drone battery depleted' } : next
}
export const tickMission = (seconds: number, speed: number, boost: boolean) => {
  if (state.status !== 'active' || !Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(speed) || speed < 0) return
  const rate = flightDrainRate(speed, boost), battery = availableBattery()
  const charge = Math.min(battery, seconds * rate)
  unsentElapsed += charge === battery ? charge / rate : seconds
  unsentDrain = charge === battery ? state.battery : unsentDrain + charge
  if (unsentElapsed >= .1 || charge === battery) publish(batteryOutcome(settleFlight()))
}
export function scanVillage(position: Vec3, terrain: Terrain) {
  if (state.status !== 'active' || ![position.x, position.y, position.z].every(Number.isFinite)) return { found: null as string | null, reason: 'SCAN UNAVAILABLE' }
  if (availableBattery() < MISSION.scanCost) return { found: null as string | null, reason: `INSUFFICIENT BATTERY · A distress scan needs ${MISSION.scanCost}% battery.` }
  const current = settleFlight()
  const scanHistory = [...state.scanHistory, { x: position.x, z: position.z }].slice(-SEARCH_HISTORY_LIMIT)
  const village = state.villages.find(v => !v.discovered && Math.hypot(position.x - v.position.x, position.z - v.position.z) <= MISSION.scanRange)
  const scanned = { ...current, scanHistory, battery: current.battery - MISSION.scanCost, scans: current.scans + 1 }
  if (!village) {
    publish(batteryOutcome(scanned))
    return { found: null, reason: `NO NEW DISTRESS SIGNAL WITHIN ${MISSION.scanRange} m · Scan recorded. Move before scanning again.` }
  }
  const next = withNetwork({ ...scanned, villages: current.villages.map(v => v.id === village.id ? { ...v, discovered: true } : v) }, terrain)
  publish(batteryOutcome(next))
  return { found: village.name, reason: `DISTRESS SIGNAL FOUND · ${village.name}` }
}
export function validateRelayPlacement(s: MissionState, position: Vec3, terrain: Terrain, battery = s.battery): string | null {
  if (s.status !== 'active') return 'MISSION NOT ACTIVE'
  if (s.relayInventory <= 0) return 'NO RELAYS REMAIN'
  if (![position.x, position.y, position.z].every(Number.isFinite)) return 'INVALID DEPLOYMENT POSITION'
  if (!withinFlightBounds(position.x, position.z)) return 'OUTSIDE DEPLOYMENT ZONE'
  const ground = terrain(position.x, position.z)
  if (position.y - ground > MISSION.maxDeploymentHeight || position.y < ground + 1.1) return 'INVALID DEPLOYMENT HEIGHT'
  if (s.relays.some(r => Math.hypot(r.position.x - position.x, r.position.z - position.z) < MISSION.duplicateDistance)) return 'TOO CLOSE TO ANOTHER RELAY'
  if (battery < MISSION.deployCost) return 'INSUFFICIENT BATTERY'
  return null
}
export const liveRelayPlacementReason = (position: Vec3, terrain = activeTerrain) =>
  validateRelayPlacement(state, position, terrain, availableBattery())

export function deployRelay(position: Vec3, terrain: Terrain) {
  const reject = (reason: string) => { if (state.status === 'active') publish({ ...state, rejectedDeployments: state.rejectedDeployments + 1 }); return { ok: false, reason } }
  const invalid = liveRelayPlacementReason(position, terrain)
  if (invalid) return reject(invalid)
  const current = settleFlight()
  const ground = terrain(position.x, position.z)
  const groundPosition = { x: position.x, y: ground, z: position.z }
  const relay = { id: nextRelayId(current), position: groundPosition }
  pendingRetrieval = null
  const next = withNetwork({ ...current, totalDeployments: current.totalDeployments + 1, relays: [...current.relays, relay], relayInventory: current.relayInventory - 1, battery: current.battery - MISSION.deployCost }, terrain)
  publish(batteryOutcome(next))
  return { ok: true, reason: 'RELAY DEPLOYED' }
}
export const failMission = (reason: string) => { if (state.status === 'active') publish({ ...settleFlight(), status: 'failed', failureReason: reason }) }
export const nextRelayId = (s: MissionState) => `relay-${s.totalDeployments + 1}`

/** Confirmation expires after six active seconds; keyboard repeats are rejected at the input boundary. */
export function retrieveRelay(position: Vec3, terrain = activeTerrain) {
  const reject = (reason: string) => { pendingRetrieval = null; return { ok: false, reason } }
  if (state.status !== 'active') return reject('MISSION NOT ACTIVE')
  if (![position.x, position.y, position.z].every(Number.isFinite)) return reject('INVALID RETRIEVAL POSITION')
  const ground = terrain(position.x, position.z)
  if (position.y < ground + 1.1 || position.y - ground > MISSION.maxDeploymentHeight) return reject('INVALID RETRIEVAL HEIGHT')
  const relay = state.relays.map(r => ({ relay: r, distance: Math.hypot(r.position.x - position.x, r.position.z - position.z) }))
    .filter(r => r.distance <= RETRIEVAL_RANGE).sort((a, b) => a.distance - b.distance || (a.relay.id < b.relay.id ? -1 : a.relay.id > b.relay.id ? 1 : 0))[0]?.relay
  if (!relay) return reject('NO RELAY WITHIN 5 m')
  if (state.relayInventory >= MISSION.relayCount) return reject('RELAY INVENTORY FULL')
  const next = withNetwork({ ...state, relays: state.relays.filter(r => r.id !== relay.id), relayInventory: state.relayInventory + 1 }, terrain)
  const disconnected = state.villages.filter(v => v.discovered && v.connected && !next.villages.find(n => n.id === v.id)?.connected)
  const affected = disconnected.map(v => v.id).sort().join('|')
  const elapsed = state.elapsed + unsentElapsed
  if (disconnected.length && (pendingRetrieval?.id !== relay.id || pendingRetrieval.relays !== state.relays || pendingRetrieval.affected !== affected || elapsed > pendingRetrieval.expires)) {
    pendingRetrieval = { id: relay.id, relays: state.relays, affected, expires: elapsed + 6 }
    return { ok: false, reason: `RETRIEVAL WILL DISCONNECT ${disconnected.map(v => v.name).join(', ')} · Release G, then press G again within 6 s to confirm.` }
  }
  pendingRetrieval = null
  const flight = settleFlight()
  publish({ ...next, battery: flight.battery, elapsed: flight.elapsed })
  return { ok: true, reason: `RELAY RETRIEVED · ${disconnected.length ? 'Known network disconnected; discovery retained. ' : ''}No battery refunded.` }
}
export const restartMission = () => { pendingRetrieval = null; unsentElapsed = 0; unsentDrain = 0; activeTerrain = terrainHeight; publish(initial()) }
export const missionSnapshot = (dronePosition: Vec3) => ({ status: state.status, battery: state.battery, relayInventory: state.relayInventory, dronePosition: { ...dronePosition }, villages: state.villages.map(v => ({ ...v, position: { ...v.position } })), relays: state.relays.map(r => ({ ...r, position: { ...r.position } })), validLinks: state.links.map(l => ({ ...l })), elapsed: state.elapsed })
