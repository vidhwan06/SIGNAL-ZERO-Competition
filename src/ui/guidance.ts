import { calculateNetwork, getMissionTerrain, MISSION, nextRelayId, RETRIEVAL_RANGE, validateRelayPlacement, type MissionState, type Vec3 } from '../mission'
import { createObservation, estimateRelayBattery, type IntelligenceResult, type MissionObservation, type RelayRecommendation } from '../intelligence'
import { placementReadout } from './tactical'

export type Waypoint = { kind: 'search' | 'relay' | 'retrieve'; position: Vec3; radius: number; label: string }
export type MissionGuidance = ReturnType<typeof deriveGuidance>
export const horizontalDistance = (a: Pick<Vec3, 'x' | 'z'>, b: Pick<Vec3, 'x' | 'z'>) => Math.hypot(a.x - b.x, a.z - b.z)
const finite = (p: Vec3) => [p.x, p.y, p.z].every(Number.isFinite)

/** Position and fractional battery changes don't invalidate a plan; topology/discovery/search changes do. */
export function guidanceRevision(o: MissionObservation) {
  return JSON.stringify([o.status, o.relayInventory, o.connectedVillageIds, o.disconnectedVillages, o.relays, o.reachableNodeIds, o.scanHistory, o.unknownCount])
}

function currentCandidate(mission: MissionState, position: Vec3, intelligence: IntelligenceResult) {
  const terrain = getMissionTerrain(), known = mission.villages.filter(v => v.discovered)
  for (const candidate of intelligence.recommendations) {
    const positions = [candidate.position, ...candidate.futurePositions]
    if (positions.length > mission.relayInventory || !candidate.targetVillageIds.length || candidate.targetVillageIds.some(id => !known.some(v => v.id === id && !v.connected))) continue
    const cost = estimateRelayBattery(position, positions, terrain)
    if (cost.total > mission.battery) continue
    let simulated = mission, valid = true
    for (const p of positions) {
      if (!finite(p) || validateRelayPlacement(simulated, p, terrain)) { valid = false; break }
      simulated = { ...simulated, relayInventory: simulated.relayInventory - 1, battery: simulated.battery - MISSION.deployCost,
        totalDeployments: simulated.totalDeployments + 1, relays: [...simulated.relays, { id: nextRelayId(simulated), position: { ...p, y: terrain(p.x, p.z) } }] }
    }
    if (!valid) continue
    const network = calculateNetwork(simulated.relays, terrain, known)
    const firstId = nextRelayId(mission)
    const firstNetwork = calculateNetwork(simulated.relays.slice(0, mission.relays.length + 1), terrain, known)
    if (!firstNetwork.reachable.includes(firstId) || !candidate.targetVillageIds.every(id => network.reachable.includes(id))) continue
    return { ...candidate, feasible: true, estimatedBattery: cost } satisfies RelayRecommendation
  }
  return null
}

/** Read-only and player-safe: no hidden positions enter previews, recovery selection or navigation. */
export function deriveGuidance(mission: MissionState, position: Vec3, intelligence: IntelligenceResult | null) {
  const terrain = getMissionTerrain(), observation = createObservation(mission, position)
  const fresh = !!intelligence && guidanceRevision(observation) === guidanceRevision(intelligence.observation)
  const placement = placementReadout(mission, position, terrain)
  const candidate = fresh ? currentCandidate(mission, position, intelligence) : null
  const exploration = fresh && intelligence.exploration && finite(intelligence.exploration.position) && Math.abs(intelligence.exploration.position.x) <= MISSION.bounds && Math.abs(intelligence.exploration.position.z) <= MISSION.bounds ? intelligence.exploration : null
  const disconnected = observation.disconnectedVillages.length
  const known = mission.villages.filter(v => v.discovered)
  const ordered = mission.relays.map(relay => {
    const without = calculateNetwork(mission.relays.filter(r => r.id !== relay.id), terrain, known)
    return { relay, distance: horizontalDistance(position, relay.position), spare: known.filter(v => v.connected).every(v => without.reachable.includes(v.id)) }
  }).sort((a, b) => a.distance - b.distance || a.relay.id.localeCompare(b.relay.id))
  // Match the actual nearest-relay retrieval rule, not just the preferred recovery target.
  const nearby = ordered[0]?.distance <= RETRIEVAL_RANGE ? ordered[0] : null
  const recovery = ordered.find(r => r.spare) ?? ordered[0] ?? null
  const altitude = position.y - terrain(position.x, position.z)
  const retrievalAllowed = mission.status === 'active' && finite(position) && altitude >= 1.1 && altitude <= MISSION.maxDeploymentHeight && mission.relayInventory < MISSION.relayCount && !!nearby
  const reached = !!candidate && horizontalDistance(position, candidate.position) <= 2
  // A nearby first step is not necessarily a valid two-step plan. Reverify from the drone itself.
  const intermediateAtDrone = reached && !!candidate?.futurePositions.length && !placement.reason && placement.connected && !!intelligence && !!currentCandidate(mission, position, { ...intelligence, recommendations: [{ ...candidate, position }] })
  let waypoint: Waypoint | null = null
  let id = 'waiting', text = 'Updating AURA guidance…', detail = 'Discovering a settlement does not necessarily restore its communication.'
  if (mission.status !== 'active') {
    id = mission.status
    text = mission.status === 'completed' ? 'All three settlements connected to base.' : mission.status === 'failed' ? mission.failureReason ?? 'Mission ended.' : mission.status === 'paused' ? 'Resume to continue the mission.' : 'Launch the operation to begin.'
  } else if (mission.relayInventory === 0) {
    id = 'recover'
    if (recovery) waypoint = { kind: 'retrieve', position: recovery.relay.position, radius: RETRIEVAL_RANGE, label: 'Recover relay' }
    text = retrievalAllowed ? 'Press G to retrieve the nearest relay.' : nearby && altitude > MISSION.maxDeploymentHeight ? 'Hold Ctrl to descend before retrieving a relay.' : nearby && altitude < 1.1 ? 'Hold Space to rise before retrieving a relay.' : 'No relays left. Fly to a deployed relay to recover it.'
    detail = nearby ? nearby.spare ? 'No connected, discovered settlement depends on this relay. Retrieval refunds no battery.' : 'This may disconnect a settlement. Read the warning; release G and press G again to confirm.' : 'Prefer a relay not serving a discovered settlement. Retrieval refunds no battery.'
  } else if (disconnected && mission.battery < MISSION.deployCost) {
    id = 'battery'; text = 'Battery too low to deploy another relay.'; detail = 'Discovery is retained, but disconnected settlements still need a path to base.'
  } else if (candidate) {
    waypoint = { kind: 'relay', position: candidate.position, radius: 5, label: 'AURA relay zone' }
    id = 'relay-travel'; text = 'Find a clear uplink in the relay zone.'
    detail = 'Settlement discovered; communication is blocked. Try raised ground and check the uplink before deploying.'
    if (!placement.reason && placement.connected && (placement.addedSettlements > 0 || intermediateAtDrone)) {
      id = 'deploy'; text = 'Press R to deploy the relay at the drone.'
      detail = placement.addedSettlements ? `Network preview: restores ${placement.addedSettlements} discovered settlement(s).` : 'Intermediate relay: base reachable; another placement is needed to reach the settlement.'
    } else if (reached) {
      id = 'align'
      text = altitude > MISSION.maxDeploymentHeight ? 'Hold Ctrl to descend to a valid deployment altitude.' : altitude < 1.1 ? 'Hold Space to rise to a valid deployment altitude.' : placement.reason === 'TOO CLOSE TO ANOTHER RELAY' ? 'Move at least 5 m away from the deployed relay.' : placement.reason === 'OUTSIDE DEPLOYMENT ZONE' ? 'Fly back inside the deployment zone.' : !placement.connected ? 'Adjust position: this relay has no clear path to base.' : 'Adjust position: no settlement would be restored from here.'
      detail = 'Recommended zone reached. Proximity alone does not guarantee connectivity; check the live network preview.'
    }
  } else if (disconnected && !placement.reason && placement.addedSettlements > 0 && placement.connected) {
    id = 'deploy'; text = 'Press R to restore settlement communication here.'; detail = `Network preview: restores ${placement.addedSettlements} discovered settlement(s).`
  } else if (exploration && mission.battery >= MISSION.scanCost) {
    waypoint = { kind: 'search', position: exploration.position, radius: exploration.radius, label: exploration.label }
    const atSearch = horizontalDistance(position, exploration.position) <= waypoint.radius
    id = atSearch ? 'scan' : 'explore'
    text = atSearch ? 'Press F to scan here.' : `Fly to the scan marker · ${exploration.label}.`
    const needsHelp = !known.length && (mission.scans > 0 || mission.elapsed >= 30)
    detail = atSearch ? 'Hold position and scan. Distress scans work at your current altitude, even when roofs are out of view.'
      : needsHelp ? 'Fly toward the arrow until the marker says Scan here. Scan from there even if roofs are out of view.'
      : `${exploration.hint}${disconnected ? ' A known settlement still needs a relay path.' : ''}`
  } else if (disconnected) {
    id = 'reposition'; text = retrievalAllowed && nearby?.spare ? 'Press G to recover this relay and try another placement.' : 'A settlement is still disconnected. Reposition or recover a relay.'
    detail = 'No affordable verified relay plan is available. Terrain can block links even within communication range.'
    if (recovery) waypoint = { kind: 'retrieve', position: recovery.relay.position, radius: RETRIEVAL_RANGE, label: 'Recover relay' }
  } else if (observation.unknownCount && mission.battery < MISSION.scanCost) {
    id = 'battery'; text = 'Battery too low for another distress scan.'; detail = 'Flight remains available while battery lasts.'
  } else if (observation.unknownCount && fresh) {
    id = 'search'; text = 'Explore beyond previous scan areas, then press F to scan.'; detail = 'Scan coverage is approximate; it is not proof that a sector is empty.'
  }
  const recoveryHint = nearby ? retrievalAllowed ? `G retrieves the nearest relay within ${RETRIEVAL_RANGE} m.${nearby.spare ? ' It is not needed by any connected, discovered settlement.' : ' A disconnection requires confirmation.'} No battery refund.` : `Nearby relay: retrieve at 1.1–${MISSION.maxDeploymentHeight} m above ground with inventory space.` : ordered.some(r => !mission.reachable.includes(r.relay.id)) ? `An isolated relay has no path to base. Fly within ${RETRIEVAL_RANGE} m at deployment altitude and press G to recover it.` : ''
  const reserveRelayIds = ordered.filter(r => r.spare).map(r => r.relay.id)
  return { id, text, detail, waypoint, candidate, exploration, placement, previewPosition: position, reached, recoveryHint, retrievalAllowed, fresh, reserveRelayIds }
}
