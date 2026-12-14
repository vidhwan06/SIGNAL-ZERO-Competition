import { MISSION } from '../mission'
import { terrainContours, worldToMap } from './tactical'
import { ScreenHeader, controls } from './ScreenPrimitives'

const contours = terrainContours(), base = worldToMap(MISSION.base.position)
export function BriefingMap() {
  return <section className="briefing-map screen-panel" aria-label="Tactical terrain briefing map"><div className="map-caption screen-mono"><span>TOPO // SILENT VALLEY</span><span>N ↑</span></div>
    <svg viewBox="0 0 180 180" role="img" aria-label="Actual terrain contours and base station. Distress locations unknown."><defs><pattern id="briefing-grid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="currentColor" strokeWidth=".3" /></pattern></defs><rect width="180" height="180" fill="url(#briefing-grid)" className="briefing-grid" /><g className="briefing-contours">{contours.map((d, i) => <path key={i} d={d} />)}</g>
      <g transform={`translate(${base.x},${base.y})`} className="briefing-base"><circle r="12" strokeDasharray="1 2" /><rect x="-3" y="-3" width="6" height="6" /><circle r="1" /><text x="0" y="19" textAnchor="middle">BASE / LAUNCH</text></g>
    </svg><div className="map-caption"><span>Contours sampled from mission terrain · 4 m interval</span><span className="screen-mono">{MISSION.bounds * 2} × {MISSION.bounds * 2} m</span></div><p className="map-unknown">◇ Distress locations unknown. Explore and scan to reveal settlements.</p></section>
}

export function MissionBriefing({ onBack, onLaunch }: { onBack: () => void; onLaunch: () => void }) {
  return <section className="game-screen briefing-screen" aria-label="Mission briefing"><ScreenHeader label="Operation 01 // Emergency dispatch" detail="PRE-FLIGHT / NO RESOURCES CONSUMED" />
    <div className="briefing-heading"><h1>The Silent Valley</h1><dl className="briefing-resources"><div><dt>Battery</dt><dd>{MISSION.battery}%</dd></div><div><dt>Relay inventory</dt><dd>{MISSION.relayCount} mesh units</dd></div><div><dt>Link range</dt><dd>≤ {MISSION.relayRange} m + clear LOS</dd></div></dl></div>
    <div className="briefing-layout"><BriefingMap /><aside className="briefing-copy"><section><span className="screen-eyebrow screen-warning">Operation Lifeline</span><p>Monsoon floods and landslides have cut road access. Three settlements have lost radio contact with base.</p><p className="screen-muted">Pilot the relay drone. Restore the emergency channel so local teams can report blocked routes and request medical supplies.</p></section>
      <section><span className="screen-eyebrow">Three steps to restore the valley</span><ol className="briefing-objectives"><li>Follow the marker and press F when it says Scan here.</li><li>After discovery, follow the relay guidance and use R where the uplink is clear.</li><li>Restore connectivity to all {MISSION.villages.length} settlements.</li></ol><p className="screen-muted">Radio scans work at any flight altitude, including when buildings are out of view.</p></section>
      <section className="briefing-limitations"><span className="screen-eyebrow screen-warning">Operating limits</span><p>Ridges obstruct line of sight. Links need terrain clearance, not just proximity. Deploy within {MISSION.maxDeploymentHeight} m of the ground. G retrieves the nearest relay within 5 m at legal deployment altitude; press again to confirm a warned disconnection. No battery refund.</p><p className="screen-muted">Flight and boost drain battery. Each scan costs {MISSION.scanCost}%; each relay costs {MISSION.deployCost}%. Scan radius: {MISSION.scanRange} m.</p></section>
      <p className="briefing-aura"><strong>AURA / Follow the terrain clues.</strong> Search sectors are approximate. Use raised ground for clear relay links. Cruise to save battery and pause with Esc when you need time to read. Optional local OpenVINO identifies structures in scan imagery.</p>
    </aside></div>
    <footer className="briefing-bottom"><div className="briefing-controls" aria-label="Flight controls">{controls.map(([key, action]) => <span key={key} title={action}><kbd>{key}</kbd> {action}</span>)}</div><div className="screen-actions"><button onClick={onBack}>Back to Main Menu</button><button className="sz-button--primary" onClick={onLaunch}>Launch Operation ↗</button></div></footer>
  </section>
}
