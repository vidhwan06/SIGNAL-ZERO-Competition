import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Vector3 } from 'three'
import { deployRelay, getAvailableBattery, getMission, liveRelayPlacementReason, MISSION, restartMission, retrieveRelay, scanVillage, startMission, terrainHeight, tickMission, validateRelayPlacement, type MissionState } from '../mission'
import { getIntelligence } from '../intelligence'
import type { AuraScanState } from '../aura-inference'
import { Hud } from './Hud'
import { ScanPanel } from './ScanPanel'
import { TacticalMinimap } from './TacticalMinimap'
import { cardinalHeading, headingFromYaw, missionTime, placementAltitudeReadout, placementReadout, scanPresentation, terrainContours, visibleNetwork, worldToMap } from './tactical'
import { HILLSIDE_RELAY } from '../test/missionRoutes'

const position = { x: -5, y: terrainHeight(-5, 4) + 2, z: 4 }
const ridgeTerrain = (x: number) => x >= 20 && x <= 22 ? 15 : Math.abs(x - 5) <= 2 ? 5 : 0
const ridgePosition = (x: number) => ({ x, y: ridgeTerrain(x) + 2, z: 4 })
beforeEach(restartMission)

describe('flight presentation', () => {
  it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI * 5])('matches the actual forward-vector rotation for yaw %s', yaw => {
    const forward = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), yaw)
    const expected = (Math.atan2(forward.x, -forward.z) * 180 / Math.PI + 360) % 360
    expect(headingFromYaw(yaw)).toBeCloseTo(expected)
  })
  it('wraps cardinal headings and formats elapsed time', () => {
    expect(cardinalHeading(359)).toBe('N')
    expect(cardinalHeading(90)).toBe('E')
    expect(missionTime(125.9)).toBe('02:05')
    expect(missionTime(0)).toBe('00:00')
  })
})

describe('tactical map', () => {
  it('uses one north-up, uniformly scaled coordinate system', () => {
    expect(worldToMap({ x: 0, z: 0 })).toEqual({ x: 90, y: 90 })
    expect(worldToMap({ x: -MISSION.bounds, z: -MISSION.bounds })).toEqual({ x: 12, y: 12 })
    expect(worldToMap({ x: MISSION.bounds, z: MISSION.bounds })).toEqual({ x: 168, y: 168 })
    expect(worldToMap({ x: 20, z: 0 }).x - 90).toBeCloseTo(worldToMap({ x: 0, z: 20 }).y - 90)
  })
  it('does not reveal hidden settlement identities, positions or links', () => {
    startMission(terrainHeight)
    const mission = getMission()
    const graph = visibleNetwork(mission)
    expect(graph.nodes.map(n => n.id)).toEqual(['base'])
    expect(graph.links).toEqual([])
    const html = renderToStaticMarkup(createElement(TacticalMinimap, { mission, position, heading: 0 }))
    mission.villages.forEach(v => { expect(html).not.toContain(v.name); expect(html).not.toContain(v.id) })
  })
  it('shows only authoritative, visible links with real endpoints', () => {
    const mission: MissionState = { ...getMission(), villages: getMission().villages.map((v, i) => ({ ...v, discovered: i === 0 })), relays: [{ id: 'relay-1', position }], links: [{ from: 'base', to: 'relay-1' }, { from: 'relay-1', to: 'kelagur' }, { from: 'relay-1', to: 'ridge-outpost' }], reachable: ['base', 'relay-1'] }
    const graph = visibleNetwork(mission)
    expect(graph.nodes.map(n => n.id)).toEqual(['base', 'relay-1', 'kelagur'])
    expect(graph.links).toEqual(mission.links.slice(0, 2))
    expect(graph.nodes.find(n => n.id === 'relay-1')?.connected).toBe(true)
  })
  it('labels a clamped drone marker as outside the deployment zone', () => {
    const html = renderToStaticMarkup(createElement(TacticalMinimap, { mission: getMission(), position: { ...position, x: MISSION.bounds + 61 }, heading: 270 }))
    expect(html).toContain('OUTSIDE DEPLOYMENT ZONE')
    expect(html).toContain('edge indicator')
    expect(html).toContain('rotate(270)')
  })
  it('generates deterministic, finite contours from world terrain', () => {
    const paths = terrainContours()
    expect(paths.join('')).not.toMatch(/NaN|Infinity/)
    expect(paths.some(p => p.length > 0)).toBe(true)
    expect(terrainContours()).toEqual(paths)
  })
})

describe('relay read-only presentation', () => {
  it('does not round an illegal altitude into the displayed deployment range', () => {
    expect(placementAltitudeReadout(24.01)).toBe('>24.0')
    expect(placementAltitudeReadout(24)).toBe('24.0')
    expect(placementAltitudeReadout(1.09)).toBe('<1.1')
    expect(placementAltitudeReadout(1.1)).toBe('1.1')
  })

  it('uses the exact deploy threshold even between battery publications', () => {
    startMission(terrainHeight)
    tickMission((MISSION.battery - MISSION.deployCost - .003) / MISSION.drainPerSecond, 0, false)
    const published = getMission()
    expect(liveRelayPlacementReason(position)).toBeNull()
    tickMission(.09, 0, false)
    expect(getMission()).toBe(published)
    expect(published.battery).toBeGreaterThan(MISSION.deployCost)
    expect(placementReadout({ ...published, battery: getAvailableBattery() }, position)).toMatchObject({
      reason: 'INSUFFICIENT BATTERY', uplink: null,
    })
    expect(deployRelay(position, terrainHeight)).toMatchObject({ ok: false, reason: liveRelayPlacementReason(position) })
  })

  it('clears the preview on invalid movement or a placed relay and rebuilds it after recovery and restart', () => {
    startMission(terrainHeight)
    const high = { ...position, y: position.y + MISSION.maxDeploymentHeight + 1 }
    for (const at of [position, high, position, high]) {
      const preview = placementReadout(getMission(), at)
      expect(preview.reason).toBe(liveRelayPlacementReason(at))
      expect(Boolean(preview.uplink)).toBe(at === position)
      if (at === high) expect(deployRelay(at, terrainHeight).ok).toBe(false)
    }
    expect(deployRelay(position, terrainHeight).ok).toBe(true)
    expect(placementReadout(getMission(), position)).toMatchObject({ reason: 'TOO CLOSE TO ANOTHER RELAY', uplink: null })
    expect(retrieveRelay(position).ok).toBe(true)
    expect(placementReadout(getMission(), position).uplink).not.toBeNull()
    restartMission()
    expect(placementReadout(getMission(), position)).toMatchObject({ reason: 'MISSION NOT ACTIVE', uplink: null })
    startMission(terrainHeight)
    expect(placementReadout(getMission(), position).reason).toBeNull()
  })
  it('returns exactly the existing validator rejection', () => {
    expect(placementReadout(getMission(), position).reason).toBe(validateRelayPlacement(getMission(), position, terrainHeight))
    startMission(terrainHeight)
    const high = { ...position, y: position.y + 40 }
    expect(placementReadout(getMission(), high).reason).toBe('INVALID DEPLOYMENT HEIGHT')
    expect(placementReadout({ ...getMission(), relayInventory: 0 }, position).reason).toBe('NO RELAYS REMAIN')
    expect(placementReadout({ ...getMission(), battery: 1 }, position).reason).toBe('INSUFFICIENT BATTERY')
  })
  it('uses actual network reachability without changing inventory or discovery', () => {
    startMission(terrainHeight)
    const mission = getMission(), before = JSON.stringify(mission)
    const readout = placementReadout(mission, position)
    expect(readout.reason).toBeNull()
    expect(readout.connected).toBe(true)
    expect(readout.addedSettlements).toBe(0) // Hidden settlements are not advertised.
    expect(JSON.stringify(getMission())).toBe(before)
  })
  it('distinguishes an in-range ridge obstruction from distance and a clear elevated placement', () => {
    startMission(ridgeTerrain)
    expect(placementReadout(getMission(), ridgePosition(19))).toMatchObject({ connected: false, uplink: { id: 'base', status: 'blocked' } })
    expect(placementReadout(getMission(), ridgePosition(20))).toMatchObject({ connected: true, uplink: { id: 'base', status: 'clear' } })
    expect(placementReadout(getMission(), ridgePosition(60))).toMatchObject({ connected: false, uplink: { id: 'base', status: 'out of range' } })
    expect(getMission().relayInventory).toBe(MISSION.relayCount)
  })
  it('clears map and deployment presentation after authoritative restart', () => {
    startMission(terrainHeight)
    restartMission()
    expect(visibleNetwork(getMission()).nodes).toHaveLength(1)
    expect(placementReadout(getMission(), position).reason).toBe('MISSION NOT ACTIVE')
    expect(getMission().relayInventory).toBe(MISSION.relayCount)
  })
})

describe('AURA Vision presentation', () => {
  it.each([
    ['Ready', 'Ready to scan'], ['Scanning', 'Processing captured frame'],
    ['Results available', 'Structures detected'], ['No structures detected', 'No structures detected'],
    ['Unavailable', 'Service unavailable'], ['Error', 'Inference error'],
  ] as const)('renders actual lifecycle state %s', (status, label) => {
    const html = renderToStaticMarkup(createElement(ScanPanel, { state: { status }, expanded: false, onToggle: () => {} }))
    expect(html).toContain(label)
    expect(html.includes('hud-scan-track')).toBe(status === 'Scanning')
  })
  it('explains local-only Vision on a hosted build without requesting localhost inference', () => {
    const html = renderToStaticMarkup(createElement(ScanPanel, { state: { status: 'Unavailable' }, expanded: false, onToggle: () => {}, localVision: false }))
    expect(html).toContain('HOSTED')
    expect(html).toContain('Optional · not enabled here')
    expect(html).not.toContain('local demonstration')
    expect(html).not.toContain('Local inference offline')
    expect(html).not.toContain('hud-tone--warning')
  })
  it('distinguishes service unavailability from inference failure', () => {
    expect(scanPresentation({ status: 'Error', message: 'Inference service unavailable' }).label).toBe('Service unavailable')
    expect(scanPresentation({ status: 'Error', message: 'Failed to fetch' }).tone).toBe('warning')
    expect(scanPresentation({ status: 'Error', message: 'Malformed inference response' }).tone).toBe('critical')
  })
  it('keeps image dimensions, detection boxes, confidence and CPU timing intact', () => {
    const state: AuraScanState = { status: 'Results available', imageUrl: 'blob:captured-frame', result: { width: 1280, height: 720, detections: [{ class_name: 'building', confidence: .875, bbox_xyxy: [100, 80, 300, 240] }], inference_latency_ms: 19.25, processing_latency_ms: 22, execution_devices: ['CPU'] } }
    const html = renderToStaticMarkup(createElement(ScanPanel, { state, expanded: true, onToggle: () => {} }))
    expect(html).toContain('aspect-ratio:1280 / 720')
    expect(html).toContain('viewBox="0 0 1280 720"')
    expect(html).toContain('x="100" y="80" width="200" height="160"')
    expect(html).toContain('87.5%')
    expect(html).toContain('19.25 ms inference · CPU')
    expect(html).toContain('blob:captured-frame')
    expect(html).toContain('left third of the captured frame')
  })
})

describe('HUD state mapping', () => {
  function renderRelayHud(drone = position) {
    const mission = getMission()
    return renderToStaticMarkup(createElement(Hud, { mission, position: drone, telemetry: { speed: 0, yaw: 0, boost: false }, intelligence: getIntelligence(mission, drone), auraState: { status: 'Ready' }, feedback: '', snapshotExpanded: false, onSnapshotToggle: () => {}, onRestart: () => {} }))
  }

  it('shows the clear uplink and minimap preview from launch while search stays the objective', () => {
    startMission(terrainHeight)
    const html = renderRelayHud()
    expect(html).toContain('aria-label="Relay deployment validation"')
    expect(html).toContain('Placement valid · base reachable')
    expect(html).toContain('Base: 0 / 48 m · clear.')
    expect(html).toContain('Proposed uplink · clear')
    expect(html).toContain('No new settlement restored here.')
    expect(html).toContain('Fly to the scan marker')
    expect(html).not.toContain('aria-label="AURA gameplay intelligence"')
    expect(html).not.toContain('hud-active"><kbd>R</kbd> Deploy')
  })

  it('updates obstruction, range and invalid placement feedback before discovery', () => {
    startMission(ridgeTerrain)
    const blocked = renderRelayHud(ridgePosition(19))
    expect(blocked).toContain('Placement valid · isolated from base')
    expect(blocked).toContain('Base: 24 / 48 m · terrain blocked.')
    expect(blocked).toContain('Proposed uplink · blocked')
    expect(renderRelayHud(ridgePosition(60))).toContain('Base: 65 / 48 m · out of range.')
    const invalid = renderRelayHud({ ...ridgePosition(19), y: 30 })
    expect(invalid).toContain('invalid deployment height')
    expect(invalid).not.toContain('Proposed uplink')
  })

  it('shows how many discovered settlements could be restored at the proposed site', () => {
    startMission(terrainHeight)
    scanVillage(MISSION.villages[1].position, terrainHeight)
    const [x, z] = HILLSIDE_RELAY
    expect(renderRelayHud({ x, z, y: terrainHeight(x, z) + 2 })).toContain('Restores 1 discovered.')
  })

  it('renders without React presentation warnings', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const mission = getMission()
      renderToStaticMarkup(createElement(Hud, { mission, position, telemetry: { speed: 0, yaw: 0, boost: false }, intelligence: getIntelligence(mission, position), auraState: { status: 'Ready' }, feedback: '', snapshotExpanded: false, onSnapshotToggle: () => {}, onRestart: () => {} }))
      expect(errors).not.toHaveBeenCalled()
    } finally { errors.mockRestore() }
  })
  it('renders telemetry, corrected controls, real counts and separate intelligence labels', () => {
    const mission = { ...getMission(), battery: 74, elapsed: 125 }
    const html = renderToStaticMarkup(createElement(Hud, { mission, position, telemetry: { speed: 8.4, yaw: -Math.PI / 2, boost: false }, intelligence: getIntelligence(mission, position), auraState: { status: 'Ready' }, feedback: '', snapshotExpanded: false, onSnapshotToggle: () => {}, onRestart: () => {} }))
    expect(html).toContain('090°')
    expect(html).toContain('74<small>%')
    expect(html).toContain('2.0<small>m')
    expect(html).toContain('02:05')
    expect(html).not.toContain('Relay deployment validation')
    expect(html).toContain('AURA Vision')
    expect(html).toContain('<kbd>F</kbd> Scan')
    expect(html).toContain('<kbd>R</kbd> Deploy')
    expect(html).not.toContain('dBm')
    mission.villages.forEach(v => expect(html).not.toContain(v.name))
  })
  it('uses flight speed only while active and shows low battery explicitly', () => {
    const mission = { ...getMission(), status: 'active' as const, battery: 9 }
    const html = renderToStaticMarkup(createElement(Hud, { mission, position, telemetry: { speed: 8.4, yaw: 0, boost: true }, intelligence: getIntelligence(mission, position), auraState: { status: 'Unavailable' }, feedback: 'RELAY DEPLOYED', snapshotExpanded: false, onSnapshotToggle: () => {}, onRestart: () => {} }))
    expect(html).toContain('8.4<small>m/s')
    expect(html).toContain('↑ Boost')
    expect(html).toContain('⚠ Critical battery')
    expect(html).toContain('hud-critical')
    expect(html).toContain('RELAY DEPLOYED')
  })
})
