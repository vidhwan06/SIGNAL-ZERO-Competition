import type { MissionStatus } from './mission'
import type { Screen } from './ui/screen-controller'

/** Gameplay-only ambience starts once terrain and flight instruments are ready. */
export function ambienceActive(screen: Screen, sceneReady: boolean) {
  return screen === 'gameplay' && sceneReady
}

/** The propeller follows active flight only; pause, results and loading stay silent. */
export function gameplayAudioActive(screen: Screen, sceneReady: boolean, status: MissionStatus) {
  return screen === 'gameplay' && sceneReady && status === 'active'
}

/** A scan cue is valid only when the mission actually accepted and charged the scan. */
export function scanSoundDue(scansBefore: number, scansAfter: number) {
  return scansAfter > scansBefore
}

export function rainVolumeTarget(intensity: number, gain: number, cuePlaying: boolean) {
  if (!Number.isFinite(intensity) || intensity <= 0) return 0
  const wet = Math.min(1, intensity)
  // Lift light rain slightly against the restored motor and forest. Keep
  // the heavy-rain target near the previous ceiling.
  return wet * (.96 - .25 * wet) * gain * (cuePlaying ? .43 : 1)
}

export function nextRainVolume(current: number, target: number, seconds: number, ducking: boolean) {
  const timeConstant = target === 0 ? .08 : ducking && target < current ? .045 : .24
  const next = current + (target - current) * (1 - Math.exp(-seconds / timeConstant))
  return Math.abs(target - next) < .002 ? target : next
}

export type MissionEndCue = 'success' | 'failure' | 'stop' | null

const terminal = (status: MissionStatus) => status === 'completed' || status === 'failed'

/**
 * Edge-triggered one-shots for terminal states. Entering a terminal state plays
 * its cue; only leaving a terminal state stops a cue that may still be ringing.
 * Ordinary transitions such as ready→active and paused→active stay silent.
 */
export function missionEndCue(previous: MissionStatus, next: MissionStatus): MissionEndCue {
  if (previous === next) return null
  if (next === 'completed') return 'success'
  if (next === 'failed') return 'failure'
  if (terminal(previous)) return 'stop'
  return null
}
