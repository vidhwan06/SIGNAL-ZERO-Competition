import { getMissionTerrain, MISSION, type MissionState, type Vec3 } from '../mission'
import { horizontalDistance, type MissionGuidance } from './guidance'

export const ONBOARDING_KEY = 'signal-zero.onboarding.v1'
type StorageRead = Pick<Storage, 'getItem'>
type StorageWrite = Pick<Storage, 'setItem'>
export function shouldOfferOnboarding(storage: StorageRead) {
  try { return !['skipped', 'completed'].includes(storage.getItem(ONBOARDING_KEY) ?? '') } catch { return true }
}
export function saveOnboarding(storage: StorageWrite, status: 'active' | 'skipped' | 'completed') {
  try { storage.setItem(ONBOARDING_KEY, status); return true } catch { return false }
}

export type Onboarding = {
  origin: Vec3; altitude: number; initialScans: number; initialDeployments: number; initialConnected: string[]
  previousRelayIds: string[]; moved: boolean; altitudeChanged: boolean; searched: boolean; scanned: boolean
  discovered: boolean; deployed: boolean; linked: boolean; retrieved: boolean; done: boolean
}
export function beginOnboarding(mission: MissionState, position: Vec3): Onboarding {
  return { origin: { ...position }, altitude: position.y - getMissionTerrain()(position.x, position.z), initialScans: mission.scans,
    initialDeployments: mission.totalDeployments, initialConnected: mission.villages.filter(v => v.connected).map(v => v.id),
    previousRelayIds: mission.relays.map(r => r.id), moved: false, altitudeChanged: false, searched: false, scanned: false,
    discovered: mission.villages.some(v => v.discovered), deployed: false, linked: false, retrieved: false, done: false }
}

/** Milestones accumulate even out of order. Rejected actions and elapsed time never advance lessons. */
export function advanceOnboarding(current: Onboarding, mission: MissionState, position: Vec3, guidance: MissionGuidance): Onboarding {
  if (mission.status !== 'active' && mission.status !== 'completed') return current
  const next: Onboarding = { ...current,
    moved: current.moved || horizontalDistance(position, current.origin) >= 3,
    altitudeChanged: current.altitudeChanged || Math.abs(position.y - getMissionTerrain()(position.x, position.z) - current.altitude) >= 1,
    searched: current.searched || (guidance.waypoint?.kind === 'search' && horizontalDistance(position, guidance.waypoint.position) <= guidance.waypoint.radius) || mission.scans > current.initialScans,
    scanned: current.scanned || mission.scans > current.initialScans,
    discovered: current.discovered || mission.villages.some(v => v.discovered),
    deployed: current.deployed || mission.totalDeployments > current.initialDeployments,
    linked: current.linked || mission.villages.some(v => v.discovered && v.connected && !current.initialConnected.includes(v.id)),
    retrieved: current.retrieved || current.previousRelayIds.some(id => !mission.relays.some(r => r.id === id)),
    previousRelayIds: mission.relays.map(r => r.id),
  }
  next.done = mission.status === 'completed' || (next.moved && next.scanned && next.deployed && next.linked)
  return JSON.stringify(next) === JSON.stringify(current) ? current : next
}

export function onboardingLesson(state: Onboarding, guidance: MissionGuidance) {
  if (state.done) return { title: 'Ready to operate', text: 'Keep exploring, scanning and connecting until all three settlements are linked.' }
  if (guidance.id === 'battery' || guidance.id === 'waiting') return { title: 'Mission guidance', text: guidance.detail }
  if (guidance.id === 'recover' || guidance.id === 'reposition') return { title: 'Recover & reposition', text: guidance.detail }
  if (guidance.id === 'align') return { title: 'Altitude & placement', text: 'Space rises and Ctrl descends. R deploys at your current position.' }
  if (guidance.id === 'scan') return { title: '3 / Distress scan', text: `F checks within ${MISSION.scanRange} m horizontally at your current altitude. Save relays until you discover a settlement.` }
  if (!state.moved && !state.scanned) return { title: '1 / Move the drone', text: 'Q turns left and E turns right. Face the marker, then hold W to fly toward it.' }
  if (!state.discovered) return { title: '2 / Follow the search marker', text: guidance.detail }
  if (!state.deployed) return { title: '4 / Restore communication', text: 'A discovered settlement needs a path back to base. Use the relay marker and look for a clear uplink.' }
  return { title: '5 / Connect to base', text: 'A relay can extend a path without restoring a settlement immediately. Follow the next objective.' }
}
