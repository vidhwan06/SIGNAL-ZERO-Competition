import { calculateNodeNetwork, getMissionTerrain, MISSION, networkNodes, nextRelayId, terrainHeight, validateRelayPlacement, type MissionState, type Vec3 } from '../mission'
import type { AuraScanState } from '../aura-inference'

/** Presentation telemetry only. Yaw is the flight controller's existing Y rotation. */
export type DroneTelemetry = { speed: number; yaw: number; boost: boolean }
export const headingFromYaw = (yaw: number) => ((-yaw * 180 / Math.PI) % 360 + 360) % 360
export const cardinalHeading = (heading: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8]
export const missionTime = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** Keep a rounded altitude from appearing exactly on a deployment boundary it crossed. */
export function placementAltitudeReadout(altitude: number) {
  const rounded = Math.max(0, altitude).toFixed(1)
  if (altitude > MISSION.maxDeploymentHeight && Number(rounded) === MISSION.maxDeploymentHeight) return `>${rounded}`
  if (altitude < 1.1 && Number(rounded) === 1.1) return `<${rounded}`
  return rounded
}

/** North is -Z, east is +X. One uniform scale for every node and link. */
export function worldToMap(position: Pick<Vec3, 'x' | 'z'>, size = 180, inset = 12) {
  const scale = (size - inset * 2) / (MISSION.bounds * 2)
  return { x: size / 2 + position.x * scale, y: size / 2 + position.z * scale }
}

export function visibleNetwork(mission: MissionState) {
  const nodes = [
    { id: 'base', position: MISSION.base.position, kind: 'base' as const, connected: true, name: 'Base station' },
    ...mission.relays.map(r => ({ ...r, kind: 'relay' as const, connected: mission.reachable.includes(r.id), name: r.id })),
    ...mission.villages.filter(v => v.discovered).map(v => ({ ...v, kind: 'settlement' as const })),
  ]
  const ids = new Set(nodes.map(n => n.id))
  return { nodes, links: mission.links.filter(l => ids.has(l.from) && ids.has(l.to)) }
}

/** Calls the existing validator and network rules; never deploys or changes mission state. */
export function placementReadout(mission: MissionState, position: Vec3, terrain = getMissionTerrain()) {
  const reason = validateRelayPlacement(mission, position, terrain)
  if (reason) return { reason, connected: false, addedSettlements: 0, obstructed: 0, inRange: 0, uplink: null }
  const ground = { x: position.x, y: terrain(position.x, position.z), z: position.z }
  const id = nextRelayId(mission)
  const nodes = networkNodes([...mission.relays, { id, position: ground }], terrain, mission.villages.filter(v => v.discovered))
  const network = calculateNodeNetwork(nodes, terrain)
  const direct = new Set(network.links.flatMap(link => link.from === id ? [link.to] : link.to === id ? [link.from] : []))
  const antenna = { ...ground, y: ground.y + MISSION.antennaHeight }
  const known = nodes.filter(node => node.id !== id).map(node => {
    const { x, y, z } = node.position
    const distance = Math.hypot(x - antenna.x, y - antenna.y, z - antenna.z)
    const rank = direct.has(node.id) ? 0 : distance <= MISSION.relayRange ? 1 : 2
    return { node, distance, rank }
  })
  const backbone = known.filter(({ node }) => node.kind === 'base' || (node.kind === 'relay' && mission.reachable.includes(node.id)))
    .sort((a, b) => a.rank - b.rank || a.distance - b.distance)[0]
  return {
    reason: null,
    connected: network.reachable.includes(id),
    addedSettlements: mission.villages.filter(v => v.discovered && !v.connected && network.reachable.includes(v.id)).length,
    obstructed: known.filter(p => p.rank === 1).length,
    inRange: known.filter(p => p.rank < 2).length,
    uplink: { id: backbone.node.id, position: backbone.node.position, distance: backbone.distance, status: (['clear', 'blocked', 'out of range'] as const)[backbone.rank] },
  }
}

export function scanPresentation(state: AuraScanState) {
  if (state.status === 'Error' && /unavailable|failed to fetch|networkerror/i.test(state.message ?? '')) return { label: 'Service unavailable', tone: 'warning' }
  switch (state.status) {
    case 'Unavailable': return { label: 'Service unavailable', tone: 'warning' }
    case 'Ready': return { label: 'Ready to scan', tone: 'neutral' }
    case 'Scanning': return { label: 'Processing captured frame', tone: 'active' }
    case 'Results available': return { label: 'Structures detected', tone: 'active' }
    case 'No structures detected': return { label: 'No structures detected', tone: 'neutral' }
    case 'Error': return { label: 'Inference error', tone: 'critical' }
  }
}

/** Small, static marching-squares contour mesh sampled from the actual game terrain. */
export function terrainContours() {
  const paths: string[] = [], cells = Math.ceil(MISSION.bounds * 2 / 6.4), step = MISSION.bounds * 2 / cells
  for (let level = -12; level <= 24; level += 4) {
    const segments: string[] = []
    for (let row = 0; row < cells; row++) for (let col = 0; col < cells; col++) {
      const x = -MISSION.bounds + col * step, z = -MISSION.bounds + row * step
      const corners = [{ x, z }, { x: x + step, z }, { x: x + step, z: z + step }, { x, z: z + step }]
      const crossings: Array<{ x: number; y: number }> = []
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % 4], ha = terrainHeight(a.x, a.z), hb = terrainHeight(b.x, b.z)
        if ((ha < level) === (hb < level)) return
        const t = (level - ha) / (hb - ha)
        crossings.push(worldToMap({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }))
      })
      for (let i = 0; i + 1 < crossings.length; i += 2) segments.push(`M${crossings[i].x.toFixed(1)},${crossings[i].y.toFixed(1)}L${crossings[i + 1].x.toFixed(1)},${crossings[i + 1].y.toFixed(1)}`)
    }
    paths.push(segments.join(''))
  }
  return paths
}
