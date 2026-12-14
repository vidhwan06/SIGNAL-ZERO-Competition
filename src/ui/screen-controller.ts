import { getMission, restartMission, startMission, subscribeMission, terrainHeight, togglePause, type MissionState } from '../mission'

export type Screen = 'menu' | 'briefing' | 'gameplay' | 'pause' | 'results'
export function deriveDebrief(mission: MissionState) {
  const discovered = mission.villages.filter(v => v.discovered).length
  const connected = mission.villages.filter(v => v.connected).length
  const successful = mission.status === 'completed' && discovered === mission.villages.length && connected === mission.villages.length
  const isolatedRelays = mission.relays.filter(r => !mission.reachable.includes(r.id)).length
  const relayPoints = Math.max(0, 15 - 6 * Math.max(0, mission.totalDeployments - 4) - 3 * isolatedRelays)
  const score = successful ? Math.round(60 + 25 * Math.min(1, mission.battery / 40) + relayPoints) : null
  const grade = score === null ? null : score >= 90 ? 'A' : score >= 78 ? 'B' : score >= 65 ? 'C' : 'D'
  return Object.freeze({
    outcome: successful ? 'successful' as const : mission.status === 'failed' ? 'failed' as const : 'incomplete' as const,
    discovered, connected, total: mission.villages.length, relays: mission.relays.length, totalDeployments: mission.totalDeployments,
    battery: mission.battery, elapsed: mission.elapsed, scans: mission.scans, failureReason: mission.failureReason, isolatedRelays, score, grade,
  })
}
export type Debrief = ReturnType<typeof deriveDebrief>
type Presentation = { screen: Screen; debrief: Debrief | null }

/** Only entry/navigation and a frozen terminal report live here. Mission state stays in mission.ts. */
export class ScreenController {
  private entry: 'menu' | 'briefing' | 'operation' = 'menu'
  private snapshot: Presentation = { screen: 'menu', debrief: null }
  private listeners = new Set<() => void>()
  constructor(private resetRuntime: () => void, private terrain = terrainHeight) {}
  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  connect = () => { this.sync(); const disconnect = subscribeMission(this.sync); return () => { disconnect() } }
  private sync = () => {
    const mission = getMission()
    const terminal = mission.status === 'completed' || mission.status === 'failed'
    const screen: Screen = this.entry !== 'operation' ? this.entry : terminal ? 'results' : mission.status === 'paused' ? 'pause' : 'gameplay'
    const debrief = screen === 'results' ? this.snapshot.debrief ?? deriveDebrief(mission) : null
    if (screen !== this.snapshot.screen || debrief !== this.snapshot.debrief) {
      this.snapshot = { screen, debrief }; this.listeners.forEach(listener => listener())
    }
  }
  begin = () => { if (this.entry === 'menu') { this.entry = 'briefing'; this.sync() } }
  back = () => { if (this.entry === 'briefing') { this.entry = 'menu'; this.sync() } }
  launch = () => {
    this.resetRuntime(); restartMission(); this.entry = 'operation'; startMission(this.terrain); this.sync()
  }
  pause = () => { if (this.entry === 'operation' && getMission().status === 'active') togglePause() }
  resume = () => { if (this.entry === 'operation' && getMission().status === 'paused') togglePause() }
  returnToMenu = () => {
    this.resetRuntime(); this.entry = 'menu'; restartMission(); this.sync()
  }
}
