import { memo } from 'react'
import { MISSION, type MissionState, type Vec3 } from '../mission'
import { terrainContours, visibleNetwork, worldToMap, type placementReadout } from './tactical'
import type { SearchGuidance } from '../intelligence'
import type { Waypoint } from './guidance'

const contours = terrainContours()
const scaleStart = worldToMap({ x: -MISSION.bounds, z: 0 }).x
const scaleEnd = worldToMap({ x: -MISSION.bounds + 50, z: 0 }).x
const metresToMap = (scaleEnd - scaleStart) / 50

export const TacticalMinimap = memo(function TacticalMinimap({ mission, position, heading, exploration, waypoint, uplink, reserveRelayIds }: { mission: MissionState; position: Vec3; heading: number; exploration?: SearchGuidance | null; waypoint?: Waypoint | null; uplink?: ReturnType<typeof placementReadout>['uplink']; reserveRelayIds?: string[] }) {
  const { nodes, links } = visibleNetwork(mission), drone = worldToMap(position)
  const uplinkEnd = uplink && worldToMap(uplink.position)
  const outside = Math.abs(position.x) > MISSION.bounds || Math.abs(position.z) > MISSION.bounds
  const boundary = Math.max(Math.abs(position.x), Math.abs(position.z)) === MISSION.bounds
  return <section className="hud-map hud-glass" aria-label="Tactical minimap">
    <header className="hud-instrument-heading"><span>Local topology</span><span className="hud-mono">N ↑</span></header>
    <div className="hud-map-body">
      <svg viewBox="0 0 180 180" role="img" aria-label={`North-up map. ${mission.relays.length} relays, ${mission.villages.filter(v => v.discovered).length} discovered settlements.${outside ? ' Drone outside deployment zone.' : ''}`}>
        <defs><clipPath id="hud-map-clip"><rect x="2" y="2" width="176" height="176" /></clipPath></defs>
        <g clipPath="url(#hud-map-clip)">
          <path className="hud-map-grid" d="M45 0V180M90 0V180M135 0V180M0 45H180M0 90H180M0 135H180" />
          <g className="hud-map-contours">{contours.map((d, i) => <path key={i} d={d} />)}</g>
          <g fill="none" stroke="currentColor" opacity=".2">{mission.scanHistory.map((scan, i) => { const p = worldToMap(scan); return <circle key={i} cx={p.x} cy={p.y} r={MISSION.scanRange * 156 / (MISSION.bounds * 2)}><title>Accepted scan · approximate search coverage</title></circle> })}</g>
          {exploration && (() => { const p = worldToMap(exploration.position); return <g fill="none" stroke="currentColor" strokeDasharray="3 3"><circle cx={p.x} cy={p.y} r={exploration.radius * metresToMap} /><title>{exploration.explanation}</title></g> })()}
          {waypoint && (() => { const p = worldToMap(waypoint.position); return <g className="hud-map-waypoint" fill="none" stroke="currentColor"><line x1={drone.x} y1={drone.y} x2={p.x} y2={p.y} strokeDasharray="2 4" /><circle cx={p.x} cy={p.y} r={Math.max(4, waypoint.radius * metresToMap)} strokeDasharray={waypoint.kind === 'search' ? '3 2' : undefined} />{waypoint.kind !== 'search' && <path d={`M${p.x - 3} ${p.y}h6m-3-3v6`} />}<title>{`${waypoint.label} · suggested guidance`}</title></g> })()}
          {uplink && uplinkEnd && <g className={`hud-map-preview ${uplink.status === 'clear' ? 'hud-active' : 'hud-warning'}`} fill="none" stroke="currentColor" strokeDasharray="1.5 2">
            <circle cx={drone.x} cy={drone.y} r={MISSION.relayRange * metresToMap} opacity=".34"><title>Maximum horizontal reach. Terrain and elevation can shorten a link.</title></circle>
            {uplink.status !== 'out of range' && <line x1={drone.x} y1={drone.y} x2={uplinkEnd.x} y2={uplinkEnd.y}><title>{`Proposed uplink · ${uplink.status}`}</title></line>}
          </g>}
          {links.map(l => {
            const a = worldToMap(nodes.find(n => n.id === l.from)!.position), b = worldToMap(nodes.find(n => n.id === l.to)!.position)
            const reachable = mission.reachable.includes(l.from) && mission.reachable.includes(l.to)
            return <line key={`${l.from}-${l.to}`} className={`hud-map-link ${reachable ? 'is-connected' : ''}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}><title>{`${l.from} ↔ ${l.to} · ${reachable ? 'base connected' : 'isolated link'}`}</title></line>
          })}
          {nodes.map(n => {
            const p = worldToMap(n.position)
            const reserve = n.kind === 'relay' && n.connected && reserveRelayIds?.includes(n.id)
            const status = n.kind === 'relay' ? !n.connected ? 'isolated' : reserve ? 'base linked · no current settlement depends on it' : 'serving settlements' : n.connected ? 'connected' : 'unlinked'
            return <g key={n.id} transform={`translate(${p.x} ${p.y})`} className={`hud-map-node ${n.connected ? 'is-connected' : 'is-unlinked'}`}>
              <title>{`${n.name} · ${status}`}</title>
              {n.kind === 'base' ? <><rect x="-4" y="-4" width="8" height="8" /><circle r="1.5" /></> : n.kind === 'relay' ? <path d="M0-4 4 3H-4Z" /> : n.connected ? <circle r="3.5" /> : <path d="M0-4 4 0 0 4-4 0Z" />}
            </g>
          })}
          <g transform={`translate(${Math.max(5, Math.min(175, drone.x))} ${Math.max(5, Math.min(175, drone.y))}) rotate(${heading})`} className="hud-map-drone">
            <path className="hud-map-cone" d="M0 0-11-19A22 22 0 0 1 11-19Z" />
            <path d="M0-6 4 5 0 3-4 5Z" /><title>{`Drone · ${Math.round(heading) % 360}°${outside ? ' · edge indicator' : ''}`}</title>
          </g>
        </g>
        <path className="hud-map-scale" d={`M${scaleStart} 163V167H${scaleEnd}V163`} /><text x={scaleStart} y="177">50 m</text>
      </svg>
      <div className="hud-map-summary">
        <span className="hud-label">Relay inventory</span>
        <b className="hud-mono">{mission.relayInventory}<small> / {MISSION.relayCount}</small></b>
        <div className="hud-relay-slots" aria-hidden="true">{Array.from({ length: MISSION.relayCount }, (_, i) => <i key={i} className={i < mission.relayInventory ? 'is-available' : ''} />)}</div>
        <div className="hud-map-count hud-warning">◇ {mission.villages.filter(v => v.discovered && !v.connected).length} unlinked</div>
        <div className="hud-map-count hud-active">● {mission.villages.filter(v => v.connected).length} restored</div>
        {!!reserveRelayIds?.length && <div className="hud-map-count">{mission.relays.filter(r => !mission.reachable.includes(r.id)).length} isolated · {reserveRelayIds.filter(id => mission.reachable.includes(id)).length} reserve</div>}
        <span className="hud-map-key">□ Base · △ Relay<br />▲ Drone · ◇ Distress{(exploration || waypoint) && <><br />◌ {waypoint?.kind === 'relay' ? 'Relay zone' : waypoint?.kind === 'retrieve' ? 'Recover relay' : waypoint?.kind === 'search' ? 'Scan marker' : 'Search sector (approx.)'}</>}</span>
      </div>
    </div>
    <footer className="hud-map-footer hud-mono">{outside ? 'OUTSIDE DEPLOYMENT ZONE' : `X ${position.x.toFixed(0)} / Z ${position.z.toFixed(0)}`}<span>{boundary ? 'FLIGHT LIMIT' : `LIVE / ${mission.status.toUpperCase()}`}</span></footer>
  </section>
})
