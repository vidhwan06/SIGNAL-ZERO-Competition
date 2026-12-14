import type { Debrief } from './screen-controller'
import { missionTime } from './tactical'
import { ScreenFooter, ScreenHeader, ValleyBackdrop } from './ScreenPrimitives'

export function MissionResults({ debrief: d, onReplay, onMenu }: { debrief: Debrief; onReplay: () => void; onMenu: () => void }) {
  const success = d.outcome === 'successful'
  const metrics = [['Settlements discovered', `${d.discovered} / ${d.total}`], ['Settlements connected', `${d.connected} / ${d.total}`], ['Relays currently deployed', String(d.relays)], ['Battery remaining', `${d.battery.toFixed(1)}%`], ['Mission duration', missionTime(d.elapsed)], ['Distress scans', String(d.scans)]]
  return <section className={`game-screen results-screen ${success ? '' : 'results-screen--failed'}`} aria-label="Mission results"><ValleyBackdrop /><ScreenHeader label="Operation 01 // Operational debrief" detail={`THE SILENT VALLEY / ${d.outcome.toUpperCase()}`} />
    <div className="results-content"><span className={`screen-eyebrow ${success ? '' : 'screen-warning'}`}>{success ? `✓ Mission successful · Grade ${d.grade} · ${d.score}/100` : d.outcome === 'failed' ? '◇ Operation failed' : '◇ Operation incomplete'}</span><h1>{success ? 'Connectivity Restored' : d.outcome === 'failed' ? 'Connection Interrupted' : 'Operation Incomplete'}</h1>
      <p className="results-narrative"><strong>AURA / </strong>{success
        ? 'All three settlements can reach base. Local teams can now report access routes and coordinate supply drops.'
        : `Flight ended with ${d.connected} of ${d.total} settlements linked. Base still needs radio contact with the remaining areas.`}</p>
      {d.failureReason && <p className="results-reason">Reason / {d.failureReason}</p>}
      <dl className="results-metrics screen-panel">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p className="results-note screen-muted">{d.totalDeployments} total deployment actions · {d.totalDeployments - d.relays} retrievals · {d.isolatedRelays} isolated relays.{success && ' Grade reflects battery reserve and relay efficiency.'}</p>
      <div className="screen-actions"><button className="sz-button--primary" onClick={onReplay}>Replay Operation ↗</button><button onClick={onMenu}>Return to Main Menu</button></div>
    </div><ScreenFooter /></section>
}
