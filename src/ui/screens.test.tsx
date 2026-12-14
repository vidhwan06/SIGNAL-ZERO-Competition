import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PerspectiveCamera, Vector3 } from 'three'
import { deployRelay, failMission, getMission, MISSION, restartMission, scanVillage, terrainHeight, tickMission } from '../mission'
import { ScreenController, deriveDebrief } from './screen-controller'
import { keyboardYawDelta, menuFocusIndex, screenKeyAction, suppressRepeatedActivation } from './screen-input'
import { DEFAULT_PREFERENCES, PREFERENCES_KEY, readPreferences, savePreferences } from './preferences'
import { MainMenu } from './MainMenu'
import { BriefingMap, MissionBriefing } from './MissionBriefing'
import { MissionResults } from './MissionResults'
import { PauseMenu } from './PauseMenu'
import { SettingsPanel } from './SettingsPanel'
import { AbandonConfirmation, ControlsPanel } from './ScreenPrimitives'

import { EXPANDED_MISSION_ROUTES } from '../test/missionRoutes'

let flow: ScreenController, disconnect: () => void
const reset = vi.fn(), noop = () => {}, flat = () => 0
beforeEach(() => { restartMission(); reset.mockClear(); flow = new ScreenController(reset, flat); disconnect = flow.connect() })
afterEach(() => disconnect())

describe('presentation and authoritative mission lifecycle', () => {
  it('opens in menu; briefing/back never consume time or resources', () => {
    const initial = getMission()
    expect(flow.getSnapshot().screen).toBe('menu')
    flow.begin(); expect(flow.getSnapshot().screen).toBe('briefing')
    tickMission(.1, 10, true); expect(getMission()).toBe(initial)
    flow.back(); expect(flow.getSnapshot().screen).toBe('menu'); expect(reset).not.toHaveBeenCalled()
  })
  it('launch explicitly starts a fresh mission and resets runtime before authoritative reset', () => {
    flow.begin(); flow.launch(); tickMission(.1, 10, true); scanVillage({ x: 21, y: 2, z: -31 }, flat)
    flow.pause(); flow.launch()
    expect(reset).toHaveBeenCalledTimes(2)
    expect(flow.getSnapshot().screen).toBe('gameplay')
    expect(getMission()).toMatchObject({ status: 'active', elapsed: 0, battery: MISSION.battery, scans: 0, relays: [], relayInventory: MISSION.relayCount })
    expect(getMission().villages.every(v => !v.discovered && !v.connected)).toBe(true)
  })
  it('pause freezes mission ticks, scans and deployments; resume restores progression', () => {
    flow.launch(); tickMission(.1, 2, false); flow.pause()
    const paused = getMission()
    for (let i = 0; i < 10; i++) tickMission(.1, 10, true)
    scanVillage({ x: 21, y: 2, z: -31 }, flat); deployRelay({ x: 0, y: 2, z: 0 }, flat)
    expect(getMission()).toBe(paused); expect(flow.getSnapshot().screen).toBe('pause')
    flow.resume(); tickMission(.1, 2, false)
    expect(flow.getSnapshot().screen).toBe('gameplay'); expect(getMission().elapsed).toBeGreaterThan(paused.elapsed)
  })
  it('pause is idempotent and resume cannot start a mission from menu', () => {
    flow.resume(); expect(getMission().status).toBe('ready')
    flow.launch(); flow.pause(); flow.pause(); expect(getMission().status).toBe('paused')
    flow.resume(); flow.resume(); expect(getMission().status).toBe('active')
  })
  it('returning to menu stops gameplay; the next launch has no old progress', () => {
    flow.launch(); tickMission(.1, 5, false); flow.returnToMenu(); const stopped = getMission()
    tickMission(.1, 10, true); expect(getMission()).toBe(stopped)
    expect(flow.getSnapshot()).toEqual({ screen: 'menu', debrief: null })
    flow.begin(); flow.launch(); expect(getMission().elapsed).toBe(0); expect(reset).toHaveBeenCalledTimes(3)
  })
  it('opens success results only after actual discovery/connectivity transitions, then replays fresh', () => {
    flow.launch()
    for (const [x, z] of EXPANDED_MISSION_ROUTES[0].sites) expect(deployRelay({ x, y: 2, z }, flat).ok).toBe(true)
    for (const village of MISSION.villages) scanVillage({ ...village.position, y: 2 }, flat)
    expect(getMission().status).toBe('completed')
    expect(flow.getSnapshot()).toMatchObject({ screen: 'results', debrief: { outcome: 'successful', discovered: 3, connected: 3, scans: 3 } })
    flow.launch(); expect(flow.getSnapshot()).toEqual({ screen: 'gameplay', debrief: null }); expect(getMission().scans).toBe(0)
  })
  it('routes the real terrain mission to success using actual valid relay placements', () => {
    disconnect(); flow = new ScreenController(reset); disconnect = flow.connect(); flow.launch()
    for (const [x, z] of EXPANDED_MISSION_ROUTES[0].sites) expect(deployRelay({ x, y: terrainHeight(x, z) + 2, z }, terrainHeight).ok).toBe(true)
    for (const village of MISSION.villages) scanVillage({ ...village.position, y: terrainHeight(village.position.x, village.position.z) + 2 }, terrainHeight)
    expect(flow.getSnapshot()).toMatchObject({ screen: 'results', debrief: { outcome: 'successful', connected: MISSION.villages.length, relays: 4 } })
  })
  it('battery depletion routes to failure results without a fabricated outcome', () => {
    flow.launch()
    for (let i = 0; i < 20000 && getMission().status === 'active'; i++) tickMission(.1, 100, true)
    expect(flow.getSnapshot()).toMatchObject({ screen: 'results', debrief: { outcome: 'failed', battery: 0, failureReason: 'Drone battery depleted', connected: 0 } })
  })
  it('captures failure reason and stable scalar metrics, unaffected by telemetry or later mission reset', () => {
    flow.launch(); tickMission(.1, 0, false); failMission('Drone battery depleted')
    const report = flow.getSnapshot().debrief!
    expect(report).toMatchObject({ outcome: 'failed', failureReason: 'Drone battery depleted', elapsed: .1, scans: 0 })
    expect(Object.isFrozen(report)).toBe(true)
    tickMission(.1, 100, true); flow.resume(); expect(flow.getSnapshot().debrief).toBe(report)
    flow.returnToMenu(); expect(report.elapsed).toBe(.1); expect(report.failureReason).toBe('Drone battery depleted')
  })
  it('only notifies presentation listeners on screen changes, not every telemetry tick', () => {
    const listener = vi.fn(), stop = flow.subscribe(listener)
    flow.launch(); listener.mockClear(); tickMission(.1, 2, false); expect(listener).not.toHaveBeenCalled()
    flow.pause(); expect(listener).toHaveBeenCalledTimes(1); stop()
  })
  it('classifies unfinished operations as incomplete, never successful', () => {
    expect(deriveDebrief(getMission()).outcome).toBe('incomplete')
    expect(deriveDebrief({ ...getMission(), status: 'completed' }).outcome).toBe('incomplete')
  })
})

describe('keyboard screen boundary', () => {
  it.each([['q', -1], ['e', 1]] as const)('turns %s toward the expected side of the chase-camera view', (key, side) => {
    expect(screenKeyAction(key, 'gameplay', false, false, false)).toBe('flight')
    const camera = new PerspectiveCamera(52, 16 / 9, .1, 1000)
    camera.position.set(0, 5.2, 10)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld(true)
    const yaw = keyboardYawDelta(new Set([key]), .25)
    const forward = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), yaw)
    expect(Math.abs(yaw)).toBeCloseTo(.35)
    expect(Math.sign(forward.project(camera).x)).toBe(side)
    expect(keyboardYawDelta(new Set(['q', 'e']), .25)).toBe(0)
  })
  it.each(['menu', 'briefing', 'pause', 'results'] as const)('does not issue flight/scan/deploy commands on %s', screen => {
    for (const key of ['w', 'a', 's', 'd', ' ', 'f', 'r', 'q', 'e', 'shift', 'control']) expect(screenKeyAction(key, screen, false, false, false)).toBeNull()
  })
  it('ignores repeated Escape and does not resume through a confirmation or settings modal', () => {
    expect(screenKeyAction('escape', 'gameplay', true, false, false)).toBeNull()
    expect(screenKeyAction('escape', 'pause', true, false, false)).toBeNull()
    expect(screenKeyAction('escape', 'pause', false, true, false)).toBeNull()
    expect(screenKeyAction('escape', 'gameplay', false, false, false)).toBe('pause')
    expect(screenKeyAction('escape', 'pause', false, false, false)).toBe('resume')
  })
  it('protects focused interactive controls while allowing Escape to pause', () => {
    for (const key of [' ', 'w', 'f', 'r']) expect(screenKeyAction(key, 'gameplay', false, false, true)).toBeNull()
    expect(screenKeyAction('escape', 'gameplay', false, false, true)).toBe('pause')
    expect(screenKeyAction('f', 'gameplay', false, false, false)).toBe('scan')
  })

  it('leaves menu activation and settings adjustments to native controls', () => {
    for (const key of ['tab', 'enter', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']) {
      expect(screenKeyAction(key, 'menu', false, true, true)).toBeNull()
      expect(screenKeyAction(key, 'pause', false, false, true)).toBeNull()
    }
    expect(suppressRepeatedActivation('enter', true, true)).toBe(true)
    expect(suppressRepeatedActivation(' ', true, true)).toBe(true)
    expect(suppressRepeatedActivation('enter', false, true)).toBe(false)
    expect(suppressRepeatedActivation('arrowright', true, false)).toBe(false)
  })

  it('cycles through enabled menu controls without capturing Tab or setting arrows', () => {
    expect(menuFocusIndex('ArrowDown', 0, 4)).toBe(1)
    expect(menuFocusIndex('ArrowDown', 3, 4)).toBe(0)
    expect(menuFocusIndex('ArrowUp', 0, 4)).toBe(3)
    expect(menuFocusIndex('ArrowUp', -1, 4)).toBeNull()
    expect(menuFocusIndex('Tab', 0, 4)).toBeNull()
    expect(menuFocusIndex('ArrowRight', 0, 4)).toBeNull()
  })
})

describe('validated local preferences', () => {
  it('round trips only supported preferences under a versioned key', () => {
    const values = new Map<string, string>(), storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
    expect(readPreferences(storage)).toEqual(DEFAULT_PREFERENCES)
    const preferences = { ...DEFAULT_PREFERENCES, reducedMotion: true, weatherQuality: 'standard', masterVolume: .5, environmentVolume: .2, muted: true } as const
    expect(savePreferences(storage, preferences)).toBe(true)
    expect(values.has(PREFERENCES_KEY)).toBe(true); expect(readPreferences(storage)).toEqual(preferences)
  })
  it.each(['null', '[]', '{bad', '{"reducedMotion":"true"}', '{"reducedMotion":1}', '{"weatherQuality":"ultra"}'])('rejects invalid preference data %s', value => {
    expect(readPreferences({ getItem: () => value })).toEqual(DEFAULT_PREFERENCES)
  })
  it('preserves existing motion preferences and defaults weather independently', () => {
    expect(readPreferences({ getItem: () => '{"reducedMotion":true}' })).toEqual({ ...DEFAULT_PREFERENCES, reducedMotion: true })
    expect(readPreferences({ getItem: () => '{"reducedMotion":1,"weatherQuality":"off"}' })).toEqual({ ...DEFAULT_PREFERENCES, weatherQuality: 'off' })
    expect(readPreferences({ getItem: () => '{"masterVolume":4,"environmentVolume":-1,"muted":"true"}' }))
      .toEqual({ ...DEFAULT_PREFERENCES, environmentVolume: 0 })
  })
  it('handles denied storage without breaking navigation', () => {
    expect(readPreferences({ getItem: () => { throw new Error('denied') } })).toEqual(DEFAULT_PREFERENCES)
    expect(savePreferences({ setItem: () => { throw new Error('denied') } }, DEFAULT_PREFERENCES)).toBe(false)
  })
})

describe('screen content and approved-design adaptations', () => {
  it('renders functional menu action affordances with no remote visual assets', () => {
    const html = renderToStaticMarkup(<MainMenu onBegin={noop} onSettings={noop} onControls={noop} onAbout={noop} />)
    for (const text of ['SIGNAL', 'ZERO', 'Begin Operation', 'Settings', 'Controls', 'About &amp; Credits']) expect(html).toContain(text)
    expect(html).not.toMatch(/https?:|<canvas|<img/)
  })
  it('briefing uses actual configuration and never exposes hidden settlement identities', () => {
    const html = renderToStaticMarkup(<MissionBriefing onBack={noop} onLaunch={noop} />)
    for (const text of [`${MISSION.relayCount} mesh units`, `${MISSION.battery}%`, `Each scan costs ${MISSION.scanCost}%`, `${MISSION.scanRange} m`, 'Launch Operation', 'Back to Main Menu']) expect(html).toContain(text)
    for (const village of MISSION.villages) { expect(html).not.toContain(village.id); expect(html).not.toContain(village.name) }
    expect(html).not.toMatch(/residents|42m|14 km/)
  })
  it('briefing map uses actual base projection and finite contours, without distress markers', () => {
    const html = renderToStaticMarkup(<BriefingMap />)
    expect(html).toContain('BASE / LAUNCH'); expect(html).toContain('Distress locations unknown')
    expect(html).not.toMatch(/NaN|Infinity|kelagur|ridge-outpost/)
  })
  it('pause exposes resume, restart, settings, controls and return actions', () => {
    const html = renderToStaticMarkup(<PauseMenu elapsed={65} onResume={noop} onRestart={noop} onSettings={noop} onControls={noop} onMenu={noop}><ControlsPanel /></PauseMenu>)
    for (const text of ['Resume Operation', 'Restart Operation', 'Settings', 'Controls', 'Return to Main Menu', '01:05']) expect(html).toContain(text)
  })
  it('dev capture cannot resume or abandon the paused mission during an active batch', () => {
    const html = renderToStaticMarkup(<PauseMenu elapsed={0} busy onResume={noop} onRestart={noop} onSettings={noop} onControls={noop} onMenu={noop}><ControlsPanel /></PauseMenu>)
    expect(html.match(/disabled=""/g)).toHaveLength(3)
  })
  it('confirmation defaults to a safe keep/cancel action and does not abandon on render or close', () => {
    flow.launch(); flow.pause(); const paused = getMission(), confirm = vi.fn(() => flow.returnToMenu())
    const dialog = AbandonConfirmation({ action: 'menu', onCancel: noop, onConfirm: confirm })
    const html = renderToStaticMarkup(dialog)
    expect(html).toContain('Keep Operation'); expect(html).toContain('Confirm Return to Menu'); expect(html).toContain('aria-modal="true"')
    dialog.props.onClose(); expect(confirm).not.toHaveBeenCalled(); expect(getMission()).toBe(paused)
  })
  it('renders motion and weather controls with the selected preferences', () => {
    const html = renderToStaticMarkup(<SettingsPanel preferences={{ ...DEFAULT_PREFERENCES, reducedMotion: true, weatherQuality: 'standard' }} onChange={noop} storageAvailable={false} />)
    expect(html).toContain('type="checkbox" checked=""'); expect(html).toContain('Local storage unavailable')
    expect(html).toContain('Weather quality'); expect(html).toContain('value="standard" selected=""')
  })
  it('results derive only actual operational metrics and distinguish failure', () => {
    flow.launch(); tickMission(.1, 0, false); failMission('Battery test')
    const html = renderToStaticMarkup(<MissionResults debrief={flow.getSnapshot().debrief!} onReplay={noop} onMenu={noop} />)
    for (const text of ['Operation failed', 'Battery test', 'Relays currently deployed', 'Distress scans', 'Replay Operation', 'Return to Main Menu']) expect(html).toContain(text)
    expect(html).not.toMatch(/lives saved|1,420|94%|14%/)
  })
  it('all new screens render without React console warnings', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      renderToStaticMarkup(<><MainMenu onBegin={noop} onSettings={noop} onControls={noop} onAbout={noop} /><MissionBriefing onBack={noop} onLaunch={noop} /><MissionResults debrief={deriveDebrief(getMission())} onReplay={noop} onMenu={noop} /></>)
      expect(spy).not.toHaveBeenCalled()
    } finally { spy.mockRestore() }
  })
})
