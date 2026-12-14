import { getMissionTerrain, MISSION, type MissionState, type Vec3 } from '../mission'
import type { IntelligenceResult } from '../intelligence'
import type { AuraScanState } from '../aura-inference'
import { AuraOrb } from './AuraOrb'
import { ScanPanel } from './ScanPanel'
import { TacticalMinimap } from './TacticalMinimap'
import { cardinalHeading, headingFromYaw, missionTime, placementAltitudeReadout, type DroneTelemetry } from './tactical'
import { deriveGuidance, type MissionGuidance } from './guidance'
import type { Onboarding } from './onboarding'
import { OnboardingPanel } from './OnboardingPanel'
import './hud.css'

type HudProps = {
  transmission?: string
  mission: MissionState; position: Vec3; telemetry: DroneTelemetry; intelligence: IntelligenceResult
  auraState: AuraScanState; localVision?: boolean; feedback: string; snapshotExpanded: boolean
  onSnapshotToggle: () => void; onRestart: () => void; onVisionRetry?: () => void
  guidance?: MissionGuidance; onboarding?: Onboarding | null; onSkipOnboarding?: () => void
}

export function Hud({ mission, position, telemetry, intelligence, auraState, localVision = true, feedback, snapshotExpanded, onSnapshotToggle, onRestart, onVisionRetry, guidance: suppliedGuidance, onboarding, onSkipOnboarding, transmission }: HudProps) {
  const heading = headingFromYaw(telemetry.yaw), discovered = mission.villages.filter(v => v.discovered).length
  const connected = mission.villages.filter(v => v.connected).length, total = mission.villages.length
  const scanning = auraState.status === 'Scanning', active = mission.status === 'active'
  const guidance = suppliedGuidance ?? deriveGuidance(mission, position, intelligence)
  const { candidate, placement } = guidance
  const objective = guidance.text
  const orbState = mission.status !== 'active' ? 'standby'
    : candidate?.feasible ? 'recommendation' : intelligence.advisories.length && discovered > connected ? 'warning' : 'observing'
  const flightSpeed = active ? telemetry.speed : 0
  const { x, y, z } = guidance.previewPosition
  const altitude = placementAltitudeReadout(y - getMissionTerrain()(x, z))
  const batteryWarning = mission.battery <= MISSION.criticalBattery ? 'Critical battery' : mission.battery <= MISSION.lowBattery ? 'Low battery' : null
  const bearing = guidance.waypoint && cardinalHeading(headingFromYaw(Math.atan2(position.x - guidance.waypoint.position.x, position.z - guidance.waypoint.position.z)))
  const showRelayAdvice = discovered > connected || guidance.id === 'recover'

  return <div className={`sz-ui hud ${scanning ? 'hud--scanning' : ''}`}>
    <div className="hud-scrim" aria-hidden="true" />
    <section className="hud-operation" aria-label="Mission objective and progress">
      <div className="hud-operation-id"><span className="hud-identity-mark" aria-hidden="true">SZ</span><span>SIGNAL ZERO <i>/</i> OP 01</span><span className={`hud-mission-state ${active ? 'hud-active' : ''}`}>{mission.status}</span></div>
      <h1>The Silent Valley<span>Beyond the last tower</span></h1>
      <div className="hud-objective hud-glass"><span className="hud-label">Current objective</span><p>{objective}</p>
        <div className="hud-progress" role="progressbar" aria-label="Settlements connected" aria-valuemin={0} aria-valuemax={total} aria-valuenow={connected}>{mission.villages.map(v => <i key={v.id} className={v.connected ? 'is-complete' : ''} />)}</div>
        <div className="hud-mission-counts hud-mono"><span>◇ {discovered}/{total} discovered</span><span>● {connected}/{total} linked</span></div>
        {onboarding && onSkipOnboarding ? <OnboardingPanel state={onboarding} guidance={guidance} onSkip={onSkipOnboarding} /> : <p className="hud-objective-detail">{guidance.detail}</p>}
        {batteryWarning && <p className="hud-warning" role="status">{batteryWarning}. Release boost to conserve charge.</p>}
      </div>
    </section>

    <section className="hud-compass" aria-label="Heading compass">
      <div className="hud-compass-face hud-glass hud-mono"><span>{cardinalHeading((heading + 315) % 360)}</span><i /><b>{String(Math.round(heading) % 360).padStart(3, '0')}°</b><i /><span>{cardinalHeading((heading + 45) % 360)}</span></div>
      <div className="hud-compass-bearing hud-mono"><span aria-hidden="true">▴</span> {cardinalHeading(heading)} / DRONE HEADING{bearing && ` · ${guidance.waypoint?.kind === 'search' ? 'SEARCH' : 'RELAY'} ${bearing}`}</div>
    </section>

    <section className="hud-flight hud-glass" aria-label="Drone telemetry">
      <div className={`hud-flight-reading ${mission.battery <= MISSION.criticalBattery ? 'hud-critical' : batteryWarning ? 'hud-warning' : ''}`}><span className="hud-label">{batteryWarning ? `⚠ ${batteryWarning}` : 'Battery'}</span><b>{Math.round(mission.battery)}<small>%</small></b><div className="hud-battery-track"><i style={{ transform: `scaleX(${mission.battery / 100})` }} /></div></div>
      <div className="hud-flight-reading"><span className="hud-label">Alt · AGL</span><b>{altitude}<small>m</small></b></div>
      <div className="hud-flight-reading"><span className="hud-label">{active && telemetry.boost ? '↑ Boost' : 'Speed'}</span><b>{flightSpeed.toFixed(1)}<small>m/s</small></b></div>
      <div className="hud-flight-reading"><span className="hud-label">Elapsed</span><b>{missionTime(mission.elapsed)}</b></div>
    </section>

    <div className="hud-reticle" aria-hidden="true"><svg viewBox="0 0 96 96"><path d="M31 48H21M75 48H65M38 30A21 21 0 0 1 58 30M38 66A21 21 0 0 0 58 66" /><circle cx="48" cy="48" r="1.5" />{scanning && <circle className="hud-scan-ring" cx="48" cy="48" r="37" />}</svg>{scanning && <span className="hud-mono">VISION / PROCESSING</span>}</div>

    {(transmission || candidate || (showRelayAdvice && guidance.recoveryHint)) && <section className={`hud-advisory hud-glass hud-advisory--${orbState}`} aria-label="AURA gameplay intelligence">
      <div className="hud-advisory-heading"><AuraOrb state={orbState} /><div><span className="hud-label">{transmission ? 'Emergency dispatch' : 'Gameplay intelligence · deterministic'}</span><h2>AURA <span>/ {orbState}</span></h2></div></div>
      {transmission && <p role="status" className="hud-dispatch">{transmission}</p>}
      {showRelayAdvice && guidance.recoveryHint && <p className="hud-recovery-hint">{guidance.recoveryHint}</p>}
      {candidate && <div className="hud-recommendation">
        <div className="hud-instrument-heading"><span>{candidate.feasible ? '◇ Estimated affordable guidance' : '⚠ Resource warning'}</span></div>
        <div className="hud-mono">{candidate.futurePositions.length + 1} relay plan<span>Est. {candidate.estimatedBattery.total.toFixed(1)}% battery</span></div>
        <small>Suggested location only. <kbd>R</kbd> deploys at the drone.</small>
        <details><summary>Plan details &amp; limits</summary><small>Suggested site X {candidate.position.x.toFixed(0)} / Z {candidate.position.z.toFixed(0)}. {candidate.explanations[1]}</small>
          {candidate.warnings.map(w => <small key={w} className="hud-warning">⚠ {w}</small>)}</details>
      </div>}
    </section>}

    <div className="hud-right-rail">
      <ScanPanel state={auraState} localVision={localVision} expanded={snapshotExpanded} onToggle={onSnapshotToggle} onRetry={onVisionRetry} />
      <div className="hud-tactical-stack">
      {active && <section className={`hud-placement hud-glass ${placement.reason || !placement.connected ? 'hud-tone--warning' : 'hud-tone--active'}`} aria-label="Relay deployment validation">
        <header className="hud-instrument-heading"><span>{mission.relayInventory ? `Relay ${String(mission.totalDeployments + 1).padStart(2, '0')} / at drone` : 'Relay inventory exhausted'}</span><kbd>R</kbd></header>
        <div className="hud-placement-state">{placement.reason ? `◇ Placement invalid · ${placement.reason.toLowerCase()}` : placement.connected ? '✓ Placement valid · base reachable' : '◇ Placement valid · isolated from base'}</div>
        {candidate && !placement.reason && <p>{guidance.reached ? 'Recommended zone reached. Check the network preview.' : 'Follow the relay marker; R deploys at the drone.'}</p>}
        {placement.uplink && <p>{`${placement.uplink.id === MISSION.base.id ? 'Base' : placement.uplink.id}: ${placement.uplink.distance.toFixed(0)} / ${MISSION.relayRange} m · ${placement.uplink.status === 'blocked' ? 'terrain blocked' : placement.uplink.status}. `}{placement.addedSettlements ? `Restores ${placement.addedSettlements} discovered.` : placement.connected ? 'No new settlement restored here.' : 'Try a ridge or move closer.'}</p>}
      </section>}
      <TacticalMinimap mission={mission} position={guidance.previewPosition} heading={heading} waypoint={guidance.waypoint} uplink={active ? placement.uplink : null} reserveRelayIds={guidance.reserveRelayIds} />
      </div>
    </div>

    <div className="hud-center-bottom">
      {feedback && <div className="hud-feedback hud-glass" role="status">{feedback}</div>}
      <nav className="hud-controls hud-glass" aria-label="Keyboard flight controls">
        <div className="hud-primary-controls"><span className={guidance.id === 'scan' ? 'hud-active' : ''}><kbd>F</kbd> Scan<small>{MISSION.scanRange} m · {MISSION.scanCost}%</small></span><span className={guidance.id === 'deploy' ? 'hud-active' : ''}><kbd>R</kbd> Deploy<small>{mission.relayInventory} left · {MISSION.deployCost}%</small></span><span className={guidance.id === 'recover' && guidance.retrievalAllowed ? 'hud-active' : ''}><kbd>G</kbd> Retrieve<small>5 m</small></span></div>
        <div className="hud-flight-controls"><span><kbd>WASD</kbd> Move</span><span><kbd>Space / Ctrl</kbd> Altitude</span><span><kbd>Q / E</kbd> Turn left / right</span><span><kbd>Shift</kbd> Boost</span><span><kbd>Esc</kbd> {mission.status === 'paused' ? 'Resume' : 'Pause'}</span></div>
      </nav>
      {mission.status === 'ready' && <p className="hud-context hud-mono">FLY TO BEGIN · F TO SCAN</p>}
      {mission.status === 'paused' && <p className="hud-context hud-mono">MISSION PAUSED · ESC TO RESUME</p>}
      <button className="hud-restart" onClick={event => { event.currentTarget.blur(); onRestart() }}>Restart mission</button>
    </div>
  </div>
}
