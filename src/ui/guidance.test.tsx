import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PerspectiveCamera } from 'three'
import { calculateNetwork, deployRelay, getMission, MISSION, restartMission, retrieveRelay, scanVillage, startMission, terrainHeight, tickMission, type MissionState, type Vec3 } from '../mission'
import { createObservation, getIntelligence, type IntelligenceResult } from '../intelligence'
import { resolveRuntime } from '../runtime'
import { deriveGuidance, horizontalDistance } from './guidance'
import { advanceOnboarding, beginOnboarding, ONBOARDING_KEY, onboardingLesson, saveOnboarding, shouldOfferOnboarding } from './onboarding'
import { OnboardingPanel } from './OnboardingPanel'
import { ScanPanel } from './ScanPanel'
import { TacticalMinimap } from './TacticalMinimap'
import { PauseMenu } from './PauseMenu'
import { Hud } from './Hud'
import { projectWaypoint, viewportAnchor } from './navigation'
import { ScreenController } from './screen-controller'

import { HILLSIDE_RELAY } from '../test/missionRoutes'

const hillside = MISSION.villages[1].position
const at = (x: number, z: number, altitude = 2): Vec3 => ({ x, z, y: terrainHeight(x, z) + altitude })
const origin = at(-5, 4), noop = () => {}
const guidanceFor = (s = getMission(), p = origin) => deriveGuidance(s, p, getIntelligence(s, p))
function discover() { scanVillage(at(hillside.x, hillside.z), terrainHeight); return getMission() }
const emptyIntel = (s: MissionState, p = origin): IntelligenceResult => ({ observation: createObservation(s, p), recommendations: [], objective: null, advisories: [] })
beforeEach(() => { restartMission(); startMission(terrainHeight) })

describe('contextual mission objectives and navigation', () => {
  it('uses the actual exploration recommendation, never an unknown settlement', () => {
    const s = getMission(), intel = getIntelligence(s, origin), g = deriveGuidance(s, origin, intel)
    expect(g.id).toBe('explore'); expect(g.waypoint?.kind).toBe('search')
    expect(g.waypoint?.position).toEqual(intel.exploration?.position)
    for (const v of s.villages) expect(g.waypoint?.position).not.toEqual(at(v.position.x, v.position.z))
  })
  it('asks for a scan only on arrival and when scanning is available', () => {
    const s = getMission(), intel = getIntelligence(s, origin), p = intel.exploration!.position
    expect(deriveGuidance(s, p, intel).id).toBe('scan')
    expect(deriveGuidance(s, p, intel).text).toBe('Press F to scan here.')
    const low = { ...s, battery: MISSION.scanCost - .1 }
    expect(deriveGuidance(low, p, getIntelligence(low, p)).text).not.toContain('Press F')
  })
  it('explains discovery without connectivity, and uses a real relay recommendation', () => {
    const s = discover(), intel = getIntelligence(s, origin), g = deriveGuidance(s, origin, intel)
    expect(s.villages.filter(v => v.discovered && !v.connected)).toHaveLength(1)
    expect(g.candidate).not.toBeNull(); expect(g.detail).toContain('communication is blocked')
    expect(g.waypoint?.position).toEqual(intel.recommendations.find(r => r.position.x === g.candidate!.position.x && r.position.z === g.candidate!.position.z)?.position)
    expect(g.waypoint?.kind).toBe('relay')
  })
  it('permits a verified deployment at the drone and reports real restored connectivity', () => {
    const s = discover(), intel = getIntelligence(s, origin), recommended = guidanceFor(s).candidate!.position
    const p = at(recommended.x, recommended.z), g = deriveGuidance(s, p, intel)
    expect(g.id).toBe('deploy'); expect(g.reached).toBe(true)
    expect(g.placement.reason).toBeNull(); expect(g.placement.connected).toBe(true)
    expect(g.placement.addedSettlements).toBeGreaterThan(0)
    expect(deployRelay(p, terrainHeight).ok).toBe(true)
    expect(getMission().villages.filter(v => v.connected)).toHaveLength(g.placement.addedSettlements)
    expect(guidanceFor(getMission(), p).text).toContain('scan marker')
  })
  it('teaches descent instead of invalid deployment when the marker is reached too high', () => {
    const s = discover(), intel = getIntelligence(s, origin), target = guidanceFor(s).candidate!.position
    const g = deriveGuidance(s, at(target.x, target.z, 30), intel)
    expect(g.reached).toBe(true); expect(g.id).toBe('align')
    expect(g.text).toContain('Ctrl'); expect(g.text).not.toContain('Press R')
    expect(g.placement.reason).toBe('INVALID DEPLOYMENT HEIGHT')
  })
  it('teaches ascent rather than deployment below minimum height', () => {
    const s = discover(), intel = getIntelligence(s, origin), target = guidanceFor(s).candidate!.position
    const g = deriveGuidance(s, at(target.x, target.z, .5), intel)
    expect(g.text).toContain('Space'); expect(g.text).not.toContain('Press R')
  })
  it('does not guarantee a link from proximity to a recommendation', () => {
    const s = discover(), intel = getIntelligence(s, origin), target = guidanceFor(s).candidate!.position
    // Sweep the edge of the displayed zone; the real preview always governs deployment.
    for (let angle = 0; angle < Math.PI * 2; angle += .4) {
      const p = at(target.x + Math.cos(angle) * 1.9, target.z + Math.sin(angle) * 1.9)
      const g = deriveGuidance(s, p, intel)
      if (g.id === 'deploy') { expect(g.placement.reason).toBeNull(); expect(g.placement.connected).toBe(true) }
      if (!g.placement.connected) expect(g.text).not.toContain('Press R')
      if (!g.candidate?.futurePositions.length && !g.placement.addedSettlements) expect(g.text).not.toContain('Press R')
    }
  })
  it('supports a strategic valid position away from the recommended zone', () => {
    const s = discover(), p = at(...HILLSIDE_RELAY), g = deriveGuidance(s, p, emptyIntel(s, p))
    expect(g.placement.addedSettlements).toBeGreaterThan(0); expect(g.id).toBe('deploy')
  })
  it('explains a verified intermediate relay without claiming immediate settlement connectivity', () => {
    restartMission(); startMission(() => 0)
    const s: MissionState = { ...getMission(), villages: [{ id: 'known-far', name: 'KNOWN FAR', position: { x: 85, y: 0, z: 85 }, discovered: true, connected: false }] }
    const p = { x: -5, y: 2, z: 4 }, intel = getIntelligence(s, p), g = deriveGuidance(s, p, intel)
    expect(g.candidate?.futurePositions).toHaveLength(1)
    const target = { ...g.candidate!.position, y: 2 }, near = deriveGuidance(s, target, intel)
    expect(near.id).toBe('deploy'); expect(near.placement.connected).toBe(true)
    expect(near.placement.addedSettlements).toBe(0); expect(near.detail).toContain('another placement is needed')
  })
  it.each(['ready', 'paused', 'completed', 'failed'] as const)('offers no action or waypoint when %s', status => {
    const s = { ...getMission(), status }, g = guidanceFor(s)
    expect(g.waypoint).toBeNull(); expect(g.text).not.toMatch(/Press [FRG]/)
  })
  it('does not recommend duplicate, out-of-bounds, unavailable or unaffordable deployments', () => {
    const s = discover()
    const states = [{ ...s, relayInventory: 0 }, { ...s, battery: 1 }, { ...s, status: 'paused' as const }]
    for (const state of states) expect(guidanceFor(state).text).not.toContain('Press R')
    expect(guidanceFor(s, at(MISSION.bounds + 1, 0)).text).not.toContain('Press R')
    deployRelay(at(...HILLSIDE_RELAY), terrainHeight)
    expect(guidanceFor(getMission(), at(...HILLSIDE_RELAY)).text).not.toContain('Press R')
  })
  it('rejects malformed recommendation coordinates', () => {
    const s = discover(), intel = getIntelligence(s, origin)
    intel.recommendations.forEach(r => { r.position.x = NaN })
    expect(deriveGuidance(s, origin, intel).candidate).toBeNull()
  })
})

describe('staleness and hidden-information isolation', () => {
  it('immediately drops stale exploration after a scan, before the next AURA update', () => {
    const s = getMission(), intel = getIntelligence(s, origin)
    scanVillage(origin, terrainHeight)
    const g = deriveGuidance(getMission(), origin, intel)
    expect(g.fresh).toBe(false); expect(g.waypoint).toBeNull(); expect(g.id).toBe('waiting')
  })
  it('drops relay guidance after deployment and retrieval, including at the same coordinates', () => {
    const s = discover(), intel = getIntelligence(s, origin), target = guidanceFor(s).candidate!.position
    const p = at(target.x, target.z)
    deployRelay(p, terrainHeight)
    expect(deriveGuidance(getMission(), p, intel).candidate).toBeNull()
    const after = getIntelligence(getMission(), p)
    retrieveRelay(p, terrainHeight); retrieveRelay(p, terrainHeight)
    expect(deriveGuidance(getMission(), p, after).fresh).toBe(false)
  })
  it('rechecks battery affordability without waiting for a new recommendation', () => {
    const s = discover(), intel = getIntelligence(s, origin)
    const low = { ...s, battery: 2.1 }
    const g = deriveGuidance(low, origin, intel)
    expect(g.fresh).toBe(true); expect(g.candidate).toBeNull()
  })
  it('does not discard a usable plan just because the drone moved', () => {
    const s = discover(), intel = getIntelligence(s, origin), p = at(-4, 3)
    expect(deriveGuidance(s, p, intel).fresh).toBe(true)
    expect(deriveGuidance(s, p, intel).candidate).not.toBeNull()
  })
  it('hidden settlement identities and coordinates cannot affect guidance or the minimap', () => {
    const s = getMission(), intel = getIntelligence(s, origin), original = deriveGuidance(s, origin, intel)
    const altered = { ...s, villages: s.villages.map((v, i) => ({ ...v, id: `secret-${i}`, name: `SECRET-${i}`, position: { x: 81 - i, y: 100, z: 79 - i } })) }
    expect(deriveGuidance(altered, origin, getIntelligence(altered, origin))).toEqual(original)
    const html = renderToStaticMarkup(<TacticalMinimap mission={altered} position={origin} heading={0} waypoint={original.waypoint} />)
    expect(html).not.toMatch(/SECRET|secret-/)
    for (const v of s.villages) expect(JSON.stringify(original)).not.toContain(v.name)
  })
  it('hidden settlement changes cannot affect known-relay recommendations or recovery hints', () => {
    const s = discover(), original = guidanceFor(s)
    const altered = { ...s, villages: s.villages.map(v => v.discovered ? v : { ...v, id: 'hidden', name: 'HIDDEN', position: at(88, 88) }) }
    const g = guidanceFor(altered)
    expect(g.candidate).toEqual(original.candidate); expect(g.recoveryHint).toBe(original.recoveryHint)
    expect(g.text).toBe(original.text); expect(g.waypoint).toEqual(original.waypoint)
  })
  it('never mutates authoritative mission state', () => {
    const s = discover(), before = JSON.stringify(s)
    guidanceFor(s); expect(JSON.stringify(getMission())).toBe(before)
  })
})

describe('recovery guidance and preserved retrieval rules', () => {
  function exhausted() {
    discover()
    for (const [x, z] of [[70, 70], [60, 70], [50, 70], [40, 70], [30, 70]]) deployRelay(at(x, z), terrainHeight)
    return getMission()
  }
  it('routes exhausted inventory to a real deployed relay', () => {
    const s = exhausted(), g = guidanceFor(s)
    expect(s.relayInventory).toBe(0); expect(g.id).toBe('recover')
    expect(s.relays.some(r => r.position === g.waypoint?.position)).toBe(true)
    expect(g.text).not.toContain('Press G'); expect(g.text).not.toContain('Press R')
  })
  it('offers G only when the nearest relay is in range and at valid altitude', () => {
    const s = exhausted(), p = at(70, 70)
    const g = guidanceFor(s, p)
    expect(g.retrievalAllowed).toBe(true); expect(g.text).toContain('Press G')
    expect(guidanceFor(s, at(70, 70, 30)).text).toContain('Ctrl')
    expect(guidanceFor(s, at(70, 70, .5)).text).toContain('Space')
    expect(guidanceFor(s, at(76, 70)).retrievalAllowed).toBe(false)
  })
  it('recovers an isolated relay without refunding battery and refreshes the relay recommendation', () => {
    const s = exhausted(), p = at(70, 70), battery = s.battery
    expect(guidanceFor(s, p).recoveryHint).toContain('not needed')
    expect(retrieveRelay(p, terrainHeight).ok).toBe(true)
    expect(getMission().battery).toBe(battery); expect(getMission().relayInventory).toBe(1)
    expect(guidanceFor(getMission(), p).candidate).not.toBeNull()
  })
  it('preserves the confirmation before disconnecting a restored settlement', () => {
    discover(); const p = at(...HILLSIDE_RELAY)
    deployRelay(p, terrainHeight)
    const s = getMission(), battery = s.battery
    const hint = guidanceFor(s, p)
    expect(hint.retrievalAllowed).toBe(true); expect(hint.recoveryHint).toContain('confirmation')
    expect(retrieveRelay(p, terrainHeight).ok).toBe(false)
    expect(getMission()).toBe(s)
    expect(retrieveRelay(p, terrainHeight).ok).toBe(true)
    expect(getMission().battery).toBe(battery)
    expect(getMission().villages.some(v => v.discovered && !v.connected)).toBe(true)
  })
})

describe('interactive onboarding milestones and lifecycle', () => {
  it('does not advance on arbitrary elapsed time, rejected scans or rejected deployments', () => {
    const initial = beginOnboarding(getMission(), origin)
    for (let i = 0; i < 50; i++) tickMission(.1, 0, false)
    deployRelay(at(-5, 4, 40), terrainHeight)
    const next = advanceOnboarding(initial, getMission(), origin, guidanceFor())
    expect(next.moved).toBe(false); expect(next.scanned).toBe(false); expect(next.deployed).toBe(false)
    const paused = { ...getMission(), status: 'paused' as const }
    expect(advanceOnboarding(initial, paused, at(50, 50), guidanceFor(paused))).toBe(initial)
  })
  it('advances through actual movement, search arrival, scan, deployment and connectivity', () => {
    let state = beginOnboarding(getMission(), origin)
    expect(onboardingLesson(state, guidanceFor()).title).toContain('Move')
    state = advanceOnboarding(state, getMission(), at(-1, 4), guidanceFor())
    expect(state.moved).toBe(true)
    const g = guidanceFor(), search = g.waypoint!.position
    state = advanceOnboarding(state, getMission(), search, g)
    expect(state.searched).toBe(true); expect(state.scanned).toBe(false)
    discover(); state = advanceOnboarding(state, getMission(), at(hillside.x, hillside.z), guidanceFor())
    expect(state.scanned).toBe(true); expect(state.discovered).toBe(true); expect(state.linked).toBe(false)
    expect(onboardingLesson(state, guidanceFor()).text).toContain('path back to base')
    deployRelay(at(...HILLSIDE_RELAY), terrainHeight)
    state = advanceOnboarding(state, getMission(), at(...HILLSIDE_RELAY), guidanceFor())
    expect(state.deployed).toBe(true); expect(state.linked).toBe(true); expect(state.done).toBe(true)
  })
  it('accepts out-of-order successful actions and does not force a wasteful duplicate action', () => {
    const state = beginOnboarding(getMission(), origin)
    deployRelay(at(...HILLSIDE_RELAY), terrainHeight); discover()
    const next = advanceOnboarding(state, getMission(), at(hillside.x, hillside.z), guidanceFor())
    expect(next.done).toBe(true)
  })
  it('tracks real altitude changes and successful retrieval, not failed confirmations', () => {
    discover(); const p = at(...HILLSIDE_RELAY); deployRelay(p, terrainHeight)
    let state = beginOnboarding(getMission(), p)
    state = advanceOnboarding(state, getMission(), at(...HILLSIDE_RELAY, 4), guidanceFor())
    expect(state.altitudeChanged).toBe(true)
    retrieveRelay(p, terrainHeight)
    state = advanceOnboarding(state, getMission(), p, guidanceFor())
    expect(state.retrieved).toBe(false)
    retrieveRelay(p, terrainHeight)
    state = advanceOnboarding(state, getMission(), p, guidanceFor())
    expect(state.retrieved).toBe(true)
  })
  it('lets an accepted scan without discovery continue the normal exploration loop', () => {
    let state = beginOnboarding(getMission(), origin)
    scanVillage(origin, terrainHeight)
    state = advanceOnboarding(state, getMission(), at(-1, 4), guidanceFor())
    expect(state.scanned).toBe(true); expect(state.discovered).toBe(false); expect(state.done).toBe(false)
    expect(onboardingLesson(state, guidanceFor()).text).toContain('even if roofs are out of view')
  })
  it.each(['skipped', 'completed'] as const)('remembers %s and permits explicit replay', status => {
    const values = new Map<string, string>(), storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
    expect(shouldOfferOnboarding(storage)).toBe(true)
    saveOnboarding(storage, status); expect(values.get(ONBOARDING_KEY)).toBe(status)
    expect(shouldOfferOnboarding(storage)).toBe(false)
    saveOnboarding(storage, 'active'); expect(shouldOfferOnboarding(storage)).toBe(true)
  })
  it('handles denied or malformed storage without blocking the mission', () => {
    expect(shouldOfferOnboarding({ getItem: () => { throw new Error('denied') } })).toBe(true)
    expect(shouldOfferOnboarding({ getItem: () => '{bad' })).toBe(true)
    expect(saveOnboarding({ setItem: () => { throw new Error('denied') } }, 'skipped')).toBe(false)
  })
  it('has an interactive skip affordance and replay in the existing pause menu', () => {
    const state = beginOnboarding(getMission(), origin)
    let skipped = false
    const panel = OnboardingPanel({ state, guidance: guidanceFor(), onSkip: () => { skipped = true } })
    const button = panel.props.children[0].props.children[1]
    button.props.onClick({ currentTarget: { blur: noop } }); expect(skipped).toBe(true)
    const html = renderToStaticMarkup(<PauseMenu elapsed={0} onResume={noop} onRestart={noop} onMenu={noop} onSettings={noop} onControls={noop} onReplayOnboarding={noop}>{null}</PauseMenu>)
    expect(html).toContain('Replay onboarding')
  })
  it('restarts with clean mission milestones and no stale waypoint', () => {
    let tutorial = beginOnboarding(getMission(), origin)
    const flow = new ScreenController(() => { tutorial = beginOnboarding({ ...getMission(), scans: 0, totalDeployments: 0, relays: [], villages: getMission().villages.map(v => ({ ...v, discovered: false, connected: false })) }, origin) })
    const disconnect = flow.connect()
    try {
      discover(); const stale = getIntelligence(getMission(), origin)
      tutorial = advanceOnboarding(tutorial, getMission(), at(hillside.x, hillside.z), guidanceFor())
      flow.launch()
      expect(tutorial.moved).toBe(false); expect(tutorial.scanned).toBe(false)
      expect(getMission().scans).toBe(0); expect(deriveGuidance(getMission(), origin, stale).candidate).toBeNull()
    } finally { disconnect() }
  })
  it('replays in the current mission using fresh baselines without spending resources', () => {
    discover(); deployRelay(at(...HILLSIDE_RELAY), terrainHeight)
    const s = getMission(), before = JSON.stringify(s), replay = beginOnboarding(s, at(...HILLSIDE_RELAY))
    expect(replay.initialScans).toBe(s.scans); expect(replay.initialDeployments).toBe(s.totalDeployments)
    expect(replay.scanned).toBe(false); expect(replay.deployed).toBe(false)
    expect(JSON.stringify(getMission())).toBe(before)
  })
  it('does not ask for unavailable scanning during onboarding', () => {
    const state = { ...beginOnboarding(getMission(), origin), moved: true, scanned: true }
    const s = { ...getMission(), battery: MISSION.scanCost - .1 }
    expect(onboardingLesson(state, guidanceFor(s)).text).not.toContain('scan again')
  })
  it('escalates an aimless first flight without revealing a hidden settlement position', () => {
    const initial = guidanceFor()
    tickMission(35, 0, false)
    const next = guidanceFor()
    expect(next.waypoint).toEqual(initial.waypoint)
    expect(next.detail).toContain('until the marker says Scan here')
    expect(initial.detail).not.toEqual(next.detail)
  })
})

describe('camera projection and hosted/local presentation', () => {
  const camera = () => { const c = new PerspectiveCamera(52, 16 / 9, .1, 1000); c.position.set(0, 5, 10); c.lookAt(0, 5, 0); c.updateMatrixWorld(true); return c }
  it('anchors the fullscreen overlay to the viewport rather than projecting the world origin', () => {
    expect(viewportAnchor({ position: { x: 80, z: -80 } }, camera(), { width: 1366, height: 768 })).toEqual([683, 384])
    expect(viewportAnchor(null, null, { width: 1280, height: 720 })).toEqual([640, 360])
  })
  it('projects a world-space waypoint correctly inside the camera', () => {
    const p = projectWaypoint({ x: 0, y: 5, z: 0 }, camera())
    expect(p.left).toBeCloseTo(50); expect(p.top).toBeCloseTo(50); expect(p.offscreen).toBe(false)
  })
  it.each([{ x: 100, y: 5, z: 0 }, { x: -100, y: 5, z: 0 }, { x: 0, y: 5, z: 20 }])('clamps off-camera guidance with a finite directional arrow: %s', target => {
    const p = projectWaypoint(target, camera())
    expect(p.offscreen).toBe(true)
    expect(p.left).toBeGreaterThanOrEqual(15); expect(p.left).toBeLessThanOrEqual(85)
    expect(p.top).toBeGreaterThanOrEqual(20); expect(p.top).toBeLessThanOrEqual(80)
    expect(Number.isFinite(p.angle)).toBe(true)
  })
  it('uses world coordinates and horizontal metres consistently for minimap and distance', () => {
    const g = guidanceFor(), target = g.waypoint!
    const html = renderToStaticMarkup(<TacticalMinimap mission={getMission()} position={origin} heading={0} waypoint={target} />)
    expect(html).toContain('Northwest hillside'); expect(html).toContain('hud-map-waypoint')
    expect(horizontalDistance({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5)
  })
  it('uses identical mission guidance hosted or locally, without any inference dependency', () => {
    const hosted = resolveRuntime({ hostname: 'signal-zero-alpha.vercel.app' }), local = resolveRuntime({ hostname: 'localhost' })
    expect(hosted.localVision).toBe(false); expect(local.localVision).toBe(true)
    const s = discover(), g = guidanceFor(s), before = JSON.stringify(s)
    for (const mode of [hosted, local]) {
      const html = renderToStaticMarkup(<ScanPanel state={{ status: 'Unavailable', message: 'Local demonstration only' }} expanded={false} onToggle={noop} localVision={mode.localVision} />)
      expect(html).not.toMatch(/structures detected|ms inference|confidence/)
      expect(guidanceFor(s)).toEqual(g); expect(JSON.stringify(getMission())).toBe(before)
      if (!mode.localVision) { expect(html).not.toContain('demonstration'); expect(html).toContain('deterministic') }
    }
  })
  it('uses only known villages for every network preview', () => {
    const s = discover(), g = guidanceFor(s), target = g.candidate!.position
    const predicted = calculateNetwork([...s.relays, { id: 'preview', position: { ...target, y: terrainHeight(target.x, target.z) } }], terrainHeight, s.villages.filter(v => v.discovered))
    const actual = guidanceFor(s, at(target.x, target.z))
    expect(actual.placement.connected).toBe(predicted.reachable.includes('preview'))
    expect(actual.placement.addedSettlements).toBe(s.villages.filter(v => v.discovered && !v.connected && predicted.reachable.includes(v.id)).length)
  })
  it('renders live waypoint and onboarding without React warnings', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const s = getMission(), intel = getIntelligence(s, origin), g = deriveGuidance(s, origin, intel)
      renderToStaticMarkup(<Hud mission={s} position={origin} telemetry={{ speed: 0, yaw: 0, boost: false }} intelligence={intel} guidance={g} onboarding={beginOnboarding(s, origin)} onSkipOnboarding={noop} auraState={{ status: 'Unavailable' }} localVision={false} feedback="" snapshotExpanded={false} onSnapshotToggle={noop} onRestart={noop} />)
      expect(spy).not.toHaveBeenCalled()
    } finally { spy.mockRestore() }
  })
})
