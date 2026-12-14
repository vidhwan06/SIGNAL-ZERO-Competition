import { calculateNetwork, calculateNodeNetwork, FLIGHT, getMissionTerrain, MISSION, networkNodes, nextRelayId, validateRelayPlacement, type MissionState, type Relay, type Vec3 } from './mission'
import { withinFlightBounds } from './world'

/** Serializable player-safe facts. No identifier prefix is a node type. */
export type MissionObservation = {
  status: MissionState['status']; battery: number; relayInventory: number; dronePosition: Vec3
  connectedVillageIds: string[]; disconnectedVillages: { id: string; name: string; position: Vec3 }[]
  relays: Relay[]; reachableNodeIds: string[]; scanHistory: MissionState['scanHistory']; unknownCount: number
}
export type RelayRecommendation = {
  position: Vec3; score: number; feasible: boolean; targetVillageIds: string[]; futurePositions: Vec3[]
  estimatedBattery: { travel: number; deployment: number; scanning: number; safety: number; duration: number; total: number }
  robustness: { clearance: number; range: number; tolerancePasses: number; toleranceTests: number; radius: number }
  explanations: string[]; warnings: string[]
}
export type SearchGuidance = { position: Vec3; radius: number; label: string; hint: string; approximateUnsearchedFraction: number; explanation: string; sweep: boolean }
export type IntelligenceResult = { observation: MissionObservation; recommendations: RelayRecommendation[]; objective: string | null; advisories: string[]; exploration?: SearchGuidance | null }

export function createObservation(mission: MissionState, dronePosition: Vec3): MissionObservation {
  const known = mission.villages.filter(v => v.discovered)
  const visibleIds = new Set([MISSION.base.id, ...mission.relays.map(r => r.id), ...known.map(v => v.id)])
  return {
    status: mission.status, battery: mission.battery, relayInventory: mission.relayInventory,
    dronePosition: { ...dronePosition }, connectedVillageIds: known.filter(v => v.connected).map(v => v.id),
    disconnectedVillages: known.filter(v => !v.connected).map(v => ({ id: v.id, name: v.name, position: { ...v.position } })),
    relays: mission.relays.map(r => ({ id: r.id, position: { ...r.position } })),
    reachableNodeIds: mission.reachable.filter(id => visibleIds.has(id)),
    scanHistory: mission.scanHistory.map(p => ({ ...p })), unknownCount: mission.villages.length - known.length,
  }
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const horizontal = (a: Pick<Vec3, 'x' | 'z'>, b: Pick<Vec3, 'x' | 'z'>) => Math.hypot(a.x - b.x, a.z - b.z)

/** Ground-following, unboosted route estimate, not a flight-path guarantee. */
export function estimateRelayBattery(from: Vec3, positions: Vec3[], terrain = getMissionTerrain()) {
  let length = 0, duration = 0, previous = from
  for (const to of positions) {
    const cap = withinFlightBounds(previous.x, previous.z) ? Math.ceil(Math.SQRT2 * MISSION.bounds) : 128
    const count = Math.min(cap, Math.max(1, Math.ceil(horizontal(previous, to) / 2))), start = previous
    for (let i = 1; i <= count; i++) {
      const t = i / count, x = start.x + (to.x - start.x) * t, z = start.z + (to.z - start.z) * t
      const point = i === count ? to : { x, z, y: Math.max(terrain(x, z) + 2, start.y + (to.y - start.y) * t) }
      length += distance(previous, point)
      duration += horizontal(previous, point) / FLIGHT.sidewaysSpeed + Math.abs(previous.y - point.y) / FLIGHT.verticalSpeed
      previous = point
    }
  }
  duration += positions.length * 2 // acceleration, alignment and deployment hover allowance
  const travel = duration * MISSION.drainPerSecond + length * MISSION.movementDrain
  const deployment = positions.length * MISSION.deployCost, scanning = 0
  const safety = Math.max(.35 * positions.length, travel * .25)
  return { travel, deployment, scanning, safety, duration, total: travel + deployment + scanning + safety }
}

// Dispatch reports give a rough last-known area and a terrain clue. These are authored independently
// of the discovery coordinates so the advisory never needs to read an undiscovered village position.
const distressSectors = [
  { resolvedBy: 'kelagur', x: 48, z: -29, label: 'Northeast valley', hint: 'Follow the gravel road toward the bend.', dx: 1, dz: -.65 },
  { resolvedBy: 'relay-site-04', x: -40, z: -19, label: 'Northwest hillside', hint: 'Follow the hillside track northwest of base.', dx: -1, dz: -1 },
  { resolvedBy: 'ridge-outpost', x: 7, z: 69, label: 'Southern ridge', hint: 'Follow the track across the valley toward the ridge.', dx: .55, dz: 1 },
] as const
const sectorRadius = 30
const scanArrivalRadius = 5

/** Prioritize a dispatch area from public clues and accepted scan coverage. */
export function explorationGuidance(observation: MissionObservation, terrain = getMissionTerrain()): SearchGuidance | null {
  if (!observation.unknownCount || observation.status !== 'active') return null
  const known = new Set([...observation.connectedVillageIds, ...observation.disconnectedVillages.map(v => v.id)])
  const anchor = observation.scanHistory[observation.scanHistory.length - 1] ?? MISSION.base.position
  const unresolved = distressSectors.filter(s => !known.has(s.resolvedBy)).sort((a, b) => horizontal(a, anchor) - horizontal(b, anchor))
  for (const sector of unresolved) {
    // Any scan that misses outside the marked approach leaves that approach available.
    const swept = observation.scanHistory.some(scan => horizontal(scan, sector) <= scanArrivalRadius)
    const samples = []
    for (let x = -24; x <= 24; x += 8) for (let z = -24; z <= 24; z += 8) {
      if (Math.hypot(x, z) > sectorRadius) continue
      samples.push({ x: sector.x + x, z: sector.z + z })
    }
    const unsearched = samples.filter(p => observation.scanHistory.every(scan => horizontal(scan, p) > MISSION.scanRange))
    if (!unsearched.length) continue
    const priority = (p: Pick<Vec3, 'x' | 'z'>) => (p.x - sector.x) * sector.dx + (p.z - sector.z) * sector.dz - horizontal(anchor, p) * .35
    const center = swept ? unsearched.sort((a, b) => priority(b) - priority(a))[0] : sector
    return {
      position: { x: center.x, y: terrain(center.x, center.z) + 2, z: center.z },
      radius: scanArrivalRadius,
      label: sector.label,
      hint: sector.hint,
      approximateUnsearchedFraction: unsearched.length / samples.length,
      explanation: `Search the underexplored ${sector.label.toLowerCase()} sector. ${sector.hint} The marked area is approximate, not a confirmed objective.`,
      sweep: swept,
    }
  }
  return null
}

/** Widest verified base paths, never forwarding through terminal nodes. Margins belong to that path. */
function pathMargins(relays: Relay[], targets: string[], known: MissionObservation['disconnectedVillages'], terrain: (x: number, z: number) => number) {
  const nodes = networkNodes(relays, terrain, known), network = calculateNodeNetwork(nodes, terrain)
  const byId = new Map(nodes.map(n => [n.id, n]))
  const edges = network.links.map(link => {
    const a = byId.get(link.from)!.position, b = byId.get(link.to)!.position
    let clearance = Infinity
    for (let i = 1; i < MISSION.losSamples; i++) {
      const t = i / MISSION.losSamples
      clearance = Math.min(clearance, a.y + (b.y - a.y) * t - terrain(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) - MISSION.clearance)
    }
    return { ...link, clearance, range: MISSION.relayRange - distance(a, b) }
  })
  const paths = new Map<string, { clearance: number; range: number; quality: number }>([[MISSION.base.id, { clearance: Infinity, range: Infinity, quality: Infinity }]])
  for (let pass = 0; pass < nodes.length; pass++) for (const edge of edges) for (const [from, to] of [[edge.from, edge.to], [edge.to, edge.from]]) {
    const prior = paths.get(from)
    if (!prior || byId.get(from)!.kind === 'settlement') continue
    const clearance = Math.min(prior.clearance, edge.clearance)
    const range = Math.min(prior.range, edge.range), quality = Math.min(clearance, range / 10)
    if (quality > (paths.get(to)?.quality ?? -Infinity)) paths.set(to, { clearance, range, quality })
  }
  return { clearance: Math.min(...targets.map(id => paths.get(id)?.clearance ?? 0)), range: Math.min(...targets.map(id => paths.get(id)?.range ?? 0)) }
}

/** Sample the radio envelope around reachable masts, then refine up to eight seed sites. */
export function recommendRelays(mission: MissionState, dronePosition: Vec3, terrain = getMissionTerrain()): RelayRecommendation[] {
  if (mission.status !== 'active' || mission.relayInventory <= 0 || mission.battery < MISSION.deployCost) return []
  const observation = createObservation(mission, dronePosition), known = observation.disconnectedVillages
  if (!known.length) return []
  const before = new Set(calculateNetwork(mission.relays, terrain, known).reachable), id = nextRelayId(mission)
  const masts = networkNodes(mission.relays, terrain, []).filter(node => before.has(node.id)).map(node => node.position)
  const coarse: Vec3[] = [], seen = new Set<string>()
  const at = (x: number, z: number) => ({ x, y: terrain(x, z) + 1.1, z })
  const relay = (position: Vec3, relayId = id): Relay => ({ id: relayId, position: { ...position, y: terrain(position.x, position.z) } })
  const all: RelayRecommendation[] = [], frontier: { position: Vec3; progress: number }[] = []
  const build = (position: Vec3, futurePositions: Vec3[], targetVillageIds: string[]): RelayRecommendation => {
    const positions = [position, ...futurePositions], rs = [...mission.relays, ...positions.map((p, i) => relay(p, i ? `${id}-next` : id))]
    const margins = pathMargins(rs, targetVillageIds, known, terrain)
    const estimatedBattery = estimateRelayBattery(dronePosition, positions, terrain)
    const feasible = estimatedBattery.total <= mission.battery
    return { position, futurePositions, targetVillageIds, estimatedBattery, feasible,
      score: targetVillageIds.length * 1000 + Math.min(margins.clearance, 2) * 30 + Math.min(margins.range, 20) - estimatedBattery.total,
      robustness: { ...margins, tolerancePasses: 0, toleranceTests: 0, radius: 2 },
      explanations: [], warnings: [] } satisfies RelayRecommendation
  }
  const evaluate = (position: Vec3) => {
    const key = `${position.x},${position.z}`
    if (seen.has(key)) return
    seen.add(key)
    if (!masts.some(mast => horizontal(position, mast) <= MISSION.relayRange)) return
    if (validateRelayPlacement(mission, position, terrain)) return
    const network = calculateNetwork([...mission.relays, relay(position)], terrain, known)
    if (!network.reachable.includes(id)) return
    const targets = known.filter(v => network.reachable.includes(v.id) && !before.has(v.id))
    frontier.push({ position, progress: Math.min(...known.map(v => horizontal(v.position, position))) })
    if (targets.length) all.push(build(position, [], targets.map(v => v.id)))
  }
  const step = 12, extent = Math.floor(MISSION.bounds / step) * step
  for (let x = -extent; x <= extent; x += step) for (let z = -extent; z <= extent; z += step) {
    const p = at(x, z)
    if (known.some(v => horizontal(p, v.position) <= MISSION.relayRange)) coarse.push(p)
    evaluate(p)
  }
  const compare = (a: RelayRecommendation, b: RelayRecommendation) => Number(b.feasible) - Number(a.feasible) || b.score - a.score || a.position.x - b.position.x || a.position.z - b.position.z
  const seeds = all.sort(compare).slice(0, 8).map(c => c.position)
  if (!seeds.length) seeds.push(...frontier.sort((a, b) => a.progress - b.progress || a.position.x - b.position.x || a.position.z - b.position.z).slice(0, 8).map(f => f.position))
  for (const seed of seeds) for (let dx = -4; dx <= 4; dx += 2) for (let dz = -4; dz <= 4; dz += 2) evaluate(at(seed.x + dx, seed.z + dz))

  // Known-objective lookahead only when one-step guidance fails. Each returned intermediate has a verified second site.
  if (!all.length && mission.relayInventory >= 2 && mission.battery >= MISSION.deployCost * 2) {
    const firsts = frontier.sort((a, b) => a.progress - b.progress || a.position.x - b.position.x || a.position.z - b.position.z).slice(0, 8)
    for (const first of firsts) {
      const temporary = { ...mission, relays: [...mission.relays, relay(first.position)], relayInventory: mission.relayInventory - 1, battery: mission.battery - MISSION.deployCost }
      for (const second of coarse) {
        if (horizontal(first.position, second) > MISSION.relayRange) continue
        if (validateRelayPlacement(temporary, second, terrain)) continue
        const network = calculateNetwork([...temporary.relays, relay(second, `${id}-next`)], terrain, known)
        const targets = known.filter(v => !before.has(v.id) && network.reachable.includes(v.id))
        if (targets.length) all.push(build(first.position, [second], targets.map(v => v.id)))
      }
    }
  }
  const finalists = all.sort(compare).slice(0, 16)
  for (const candidate of finalists) {
    for (const [dx, dz] of [[-2, -2], [-2, 0], [-2, 2], [0, -2], [0, 2], [2, -2], [2, 0], [2, 2]]) {
      const p = at(candidate.position.x + dx, candidate.position.z + dz)
      const network = calculateNetwork([...mission.relays, relay(p), ...candidate.futurePositions.map(f => relay(f, `${id}-next`))], terrain, known)
      candidate.robustness.toleranceTests++
      if (!validateRelayPlacement(mission, p, terrain) && network.reachable.includes(id) && candidate.targetVillageIds.every(target => network.reachable.includes(target))) candidate.robustness.tolerancePasses++
    }
    candidate.score += candidate.robustness.tolerancePasses * 40
    const names = candidate.targetVillageIds.map(target => known.find(v => v.id === target)!.name).join(', ')
    candidate.explanations = [
      candidate.futurePositions.length ? `Intermediate relay: verified two-placement plan toward ${names}; ${candidate.futurePositions.length + 1} relays required.` : `Connects ${candidate.targetVillageIds.length} discovered settlement(s): ${names}.`,
      `Verified path margins: terrain ${candidate.robustness.clearance.toFixed(2)} m; range ${candidate.robustness.range.toFixed(1)} m. ${candidate.robustness.tolerancePasses}/8 first-placement offsets (±2 m axes) pass.`,
    ]
    candidate.warnings = ['Battery is an unboosted route estimate with safety allowance, not guaranteed feasibility.']
    if (!candidate.feasible) candidate.warnings.push('Estimated route and actions exceed current battery.')
    if (candidate.futurePositions.length) candidate.warnings.push('Fly and deploy each relay manually; recompute guidance after the first placement.')
  }
  // Robustness dominates small travel differences; target count and affordability still take precedence.
  return finalists.sort((a, b) => Number(b.feasible) - Number(a.feasible) || b.targetVillageIds.length - a.targetVillageIds.length || b.robustness.tolerancePasses - a.robustness.tolerancePasses || compare(a, b)).slice(0, 5)
}

export function getIntelligence(mission: MissionState, dronePosition: Vec3): IntelligenceResult {
  const observation = createObservation(mission, dronePosition)
  if (mission.status === 'completed' || mission.status === 'failed') return { observation, recommendations: [], objective: null, advisories: [] }
  if (mission.status === 'paused') return { observation, recommendations: [], objective: null, advisories: ['Mission paused; resume to receive live relay guidance.'] }
  if (mission.status === 'ready') return { observation, recommendations: [], objective: null, advisories: ['Start the mission and scan a village to request relay guidance.'] }
  const recommendations = recommendRelays(mission, dronePosition), exploration = explorationGuidance(observation)
  const target = recommendations.find(candidate => candidate.feasible)
  const objective = target ? `${target.futurePositions.length ? 'Intermediate relay toward' : 'Relay toward'} ${target.targetVillageIds.map(id => observation.disconnectedVillages.find(v => v.id === id)!.name).join(', ')}` : null
  const advisories: string[] = []
  if (target) advisories.push(...target.explanations)
  if (mission.relayInventory <= 0) advisories.push(`No relays remain. Fly within 5 m of a deployed relay and press G to retrieve; no battery refund.${observation.disconnectedVillages.length ? ` Known unlinked: ${observation.disconnectedVillages.map(v => v.name).join(', ')}.` : ''}`)
  if (!target && mission.battery < MISSION.deployCost && observation.disconnectedVillages.length) advisories.push('Battery is insufficient for relay deployment.')
  if (!target && mission.relayInventory > 0 && mission.battery >= MISSION.deployCost && observation.disconnectedVillages.length) advisories.push(recommendations.length ? 'Candidate route estimates exceed available battery.' : 'No verified relay plan found in the bounded search; try another vantage or retrieve a relay.')
  if (exploration) advisories.push(exploration.explanation)
  return { observation, recommendations, objective, advisories: [...new Set(advisories)], exploration }
}
