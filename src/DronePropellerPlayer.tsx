import { useEffect, useRef, type MutableRefObject } from 'react'
import { FLIGHT } from './mission'

// One continuous native-<audio> loop, mirroring ForestAmbiencePlayer /
// UIButtonAudioPlayer. Volume and pitch are modulated live from actual
// per-frame drone velocity supplied through a mutable ref — never from
// React state or the throttled HUD telemetry, and never by restarting
// playback. Referenced from public/assets/audio/drone/drone_flight.mp3.
const DRONE_FLIGHT_SRC = '/assets/audio/drone/drone_flight.mp3'

export const PROPELLER_HOVER_VOLUME = 0.14
export const PROPELLER_MAX_VOLUME = 0.55
export const PROPELLER_HOVER_RATE = 0.85
export const PROPELLER_MAX_RATE = 1.3

const SMOOTHING_RATE = 6
const BOOST_BONUS = 0.1
const CLIMB_BONUS = 0.08

/** Per-frame flight snapshot written by the Drone controller every frame. */
export type DroneFlightState = {
  speed: number
  forward: number
  lateral: number
  vertical: number
  boost: boolean
  active: boolean
}

export function createDroneFlightState(): DroneFlightState {
  return { speed: 0, forward: 0, lateral: 0, vertical: 0, boost: false, active: false }
}

export function resetDroneFlightState(state: DroneFlightState): DroneFlightState {
  return Object.assign(state, createDroneFlightState())
}

const finite = (value: number) => (Number.isFinite(value) ? value : 0)
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

/** Copies world velocity into the shared snapshot and derives drone-local forward/lateral (same decomposition as drone/animation). */
export function updateDroneFlightState(
  state: DroneFlightState,
  velocity: Readonly<{ x: number; y: number; z: number }>,
  yaw: number,
  boost: boolean,
  active: boolean,
): DroneFlightState {
  const x = finite(velocity.x), y = finite(velocity.y), z = finite(velocity.z), safeYaw = finite(yaw)
  state.speed = Math.hypot(x, y, z)
  state.forward = -x * Math.sin(safeYaw) - z * Math.cos(safeYaw)
  state.lateral = x * Math.cos(safeYaw) - z * Math.sin(safeYaw)
  state.vertical = y
  state.boost = boost
  state.active = active
  return state
}

/** Pure load → volume/playbackRate mapping. Hover (active, speed 0) keeps a quiet baseline; any actual translational speed raises both. */
export function propellerAudioTargets(state: DroneFlightState): { load: number; volume: number; playbackRate: number } {
  if (!state.active) return { load: 0, volume: 0, playbackRate: PROPELLER_HOVER_RATE }
  const speed = Math.max(0, finite(state.speed))
  const forward = finite(state.forward), lateral = finite(state.lateral), vertical = finite(state.vertical)
  const boostedForwardMax = FLIGHT.forwardSpeed * FLIGHT.boostMultiplier
  const boostedSidewaysMax = FLIGHT.sidewaysSpeed * FLIGHT.boostMultiplier
  const boostedVerticalMax = FLIGHT.verticalSpeed * FLIGHT.boostMultiplier
  // Absolute-speed load is monotonic in every direction (forward/back/sideways/up/down all contribute via magnitude).
  const speedLoad = clamp01(speed / boostedForwardMax)
  // Per-axis load against boosted axis maxima, so a fully-deflected sideways/vertical input contributes comparably to forward.
  const axisLoad = Math.max(
    clamp01(Math.abs(forward) / boostedForwardMax),
    clamp01(Math.abs(lateral) / boostedSidewaysMax),
    clamp01(Math.abs(vertical) / boostedVerticalMax),
  ) * 0.9
  const climbBonus = vertical > 0 ? clamp01(vertical / boostedVerticalMax) * CLIMB_BONUS : 0
  const boostBonus = state.boost ? BOOST_BONUS : 0
  const load = clamp01(Math.max(speedLoad, axisLoad) + climbBonus + boostBonus)
  return {
    load,
    volume: PROPELLER_HOVER_VOLUME + (PROPELLER_MAX_VOLUME - PROPELLER_HOVER_VOLUME) * load,
    playbackRate: PROPELLER_HOVER_RATE + (PROPELLER_MAX_RATE - PROPELLER_HOVER_RATE) * load,
  }
}

type PreservesPitchElement = HTMLMediaElement & {
  preservesPitch?: boolean
  webkitPreservesPitch?: boolean
  mozPreservesPitch?: boolean
}

/**
 * Ensures playbackRate changes shift audible pitch instead of only tempo.
 * Chromium/Firefox default preservesPitch to true, which would defeat the
 * pitch response; Safari historically exposes webkitPreservesPitch and
 * Firefox has used mozPreservesPitch. Unsupported or read-only variants
 * are ignored so audio startup can never fail because of this.
 */
export function disablePitchPreservation(audio: HTMLMediaElement): void {
  const element = audio as PreservesPitchElement
  try {
    if ('preservesPitch' in element) element.preservesPitch = false
    if ('webkitPreservesPitch' in element) element.webkitPreservesPitch = false
    if ('mozPreservesPitch' in element) element.mozPreservesPitch = false
  } catch { /* Pitch preservation is best-effort across browsers. */ }
}

/**
 * Stops playback immediately when the tab hides. The rAF smoothing loop is
 * suspended in hidden documents, so without this the element would keep
 * playing at its last volume/rate. Zeroing the smoothed volume prevents the
 * resume path from restoring the stale pre-hide volume. Becoming visible
 * deliberately does nothing: playback only resumes through the existing
 * manual-resume activation above.
 */
export function handlePropellerVisibilityChange(
  hidden: boolean,
  audio: Pick<HTMLMediaElement, 'paused' | 'pause' | 'volume'> | null,
  smoothed: { volume: number },
): boolean {
  if (!hidden || !audio) return false
  if (!audio.paused) audio.pause()
  audio.volume = 0
  smoothed.volume = 0
  return true
}

export type PropellerFadeMode = 'pause' | 'complete' | 'failed' | 'inactive'

export const PROPELLER_COMPLETE_RATE = 0.6
export const PROPELLER_FAILED_RATE = 0.55
export const PROPELLER_FAST_FADE_RATE = 12

/** Pause holds pitch. Success spools down slowly and failure drops faster. */
export function propellerFadeTargets(mode: PropellerFadeMode, currentPlaybackRate: number): { volume: number; playbackRate: number; volumeSmoothingRate: number; playbackRateSmoothingRate: number } {
  switch (mode) {
    case 'pause': {
      const rate = finite(currentPlaybackRate)
      return { volume: 0, playbackRate: rate > 0 ? rate : PROPELLER_HOVER_RATE, volumeSmoothingRate: PROPELLER_FAST_FADE_RATE, playbackRateSmoothingRate: SMOOTHING_RATE }
    }
    case 'complete':
      return { volume: 0, playbackRate: PROPELLER_COMPLETE_RATE, volumeSmoothingRate: SMOOTHING_RATE, playbackRateSmoothingRate: SMOOTHING_RATE }
    case 'failed':
      return { volume: 0, playbackRate: PROPELLER_FAILED_RATE, volumeSmoothingRate: PROPELLER_FAST_FADE_RATE, playbackRateSmoothingRate: PROPELLER_FAST_FADE_RATE }
    case 'inactive':
      return { volume: 0, playbackRate: PROPELLER_HOVER_RATE, volumeSmoothingRate: SMOOTHING_RATE, playbackRateSmoothingRate: SMOOTHING_RATE }
  }
}

/** Rising-edge check for the frame loop: attempt playback only on the tick where `playing` becomes true while the element is paused. */
export function shouldAttemptPlaybackOnTransition(playing: boolean, wasPlaying: boolean, paused: boolean): boolean {
  return playing && !wasPlaying && paused
}

export default function DronePropellerPlayer({ active, flightState, fadeMode = 'inactive', gain, muted }: {
  active: boolean; flightState: MutableRefObject<DroneFlightState>; fadeMode?: PropellerFadeMode; gain: number; muted: boolean
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const activeRef = useRef(active)
  const fadeModeRef = useRef(fadeMode)
  const failedRef = useRef(false)
  const gainRef = useRef(gain)
  const smoothedRef = useRef({ volume: 0, playbackRate: PROPELLER_HOVER_RATE })
  useEffect(() => {
    gainRef.current = gain
    if (audioRef.current) audioRef.current.volume = clamp01(smoothedRef.current.volume * gain)
  }, [gain])

  // Some browsers stop at the end of a file despite the `loop` attribute.
  useEffect(() => {
    const audio = audioRef.current
    if (audio) {
      audio.loop = true
      disablePitchPreservation(audio)
    }
  }, [])

  useEffect(() => {
    fadeModeRef.current = fadeMode
  }, [fadeMode])

  // Start (once) on entering active gameplay; resume from the paused loop
  // position on resume/completion-replay. Inactive is handled by the frame
  // loop below, which fades volume to zero before pausing.
  useEffect(() => {
    activeRef.current = active
    const audio = audioRef.current
    if (!audio) return
    audio.loop = true
    if (active) {
      disablePitchPreservation(audio)
      audio.volume = clamp01(smoothedRef.current.volume * gainRef.current)
      audio.playbackRate = Math.max(0.05, smoothedRef.current.playbackRate)
      if (!failedRef.current && audio.paused) void audio.play()?.catch(() => undefined)
    }
  }, [active])

  // Browsers reject play() before the first user gesture; retry on the next
  // pointer/key interaction while active (movement keys count as gestures).
  useEffect(() => {
    if (!active) return
    const unlock = () => {
      const audio = audioRef.current
      if (audio?.paused && !failedRef.current) void audio.play()?.catch(() => undefined)
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [active])

  // Hidden tabs suspend rAF, so stop playback synchronously on hide instead
  // of waiting for the fade loop. Becoming visible never restarts playback;
  // the activation effect above resumes only on manual gameplay resume.
  useEffect(() => {
    const onVisibilityChange = () => {
      handlePropellerVisibilityChange(document.hidden, audioRef.current, smoothedRef.current)
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  // Per-frame smoothing: reads the mutable flight snapshot (updated every
  // rendered frame by the controller) and eases volume/playbackRate toward
  // their targets without restarting or rewinding the loop.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let wasPlaying = false
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const audio = audioRef.current
      if (!audio || failedRef.current) return
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.1))
      last = now
      const playing = activeRef.current && flightState.current.active
      const smoothed = smoothedRef.current
      const blend = dt > 0 ? 1 - Math.exp(-SMOOTHING_RATE * dt) : 0
      let targets: { volume: number; playbackRate: number }
      let volumeBlend = blend
      let rateBlend = blend
      if (playing) {
        targets = propellerAudioTargets(flightState.current)
      } else {
        const fade = propellerFadeTargets(fadeModeRef.current, smoothed.playbackRate)
        targets = fade
        volumeBlend = dt > 0 ? 1 - Math.exp(-fade.volumeSmoothingRate * dt) : 0
        rateBlend = dt > 0 ? 1 - Math.exp(-fade.playbackRateSmoothingRate * dt) : 0
      }
      smoothed.volume += (targets.volume - smoothed.volume) * volumeBlend
      smoothed.playbackRate += (targets.playbackRate - smoothed.playbackRate) * rateBlend
      audio.volume = clamp01(finite(smoothed.volume) * gainRef.current)
      audio.playbackRate = Math.max(0.05, finite(smoothed.playbackRate) || PROPELLER_HOVER_RATE)
      // Snapshot may lag the activation effect by a frame, and an earlier tick
      // may have paused (or aborted) the just-started element. Retry once on
      // the rising edge only; the gesture-unlock listener remains the fallback.
      if (shouldAttemptPlaybackOnTransition(playing, wasPlaying, audio.paused)) {
        void audio.play()?.catch(() => undefined)
      }
      wasPlaying = playing
      if (!playing && smoothed.volume <= 0.005 && !audio.paused) {
        audio.pause()
        smoothed.volume = 0
        audio.volume = 0
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [flightState])

  // Fallback restart only if the element reaches the end despite `loop`.
  const restart = () => {
    if (!activeRef.current || failedRef.current) return
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = 0
    void audio.play()?.catch(() => undefined)
  }

  return (
    <audio
      ref={audioRef}
      src={DRONE_FLIGHT_SRC}
      loop
      muted={muted}
      preload="auto"
      onEnded={restart}
      onError={() => { failedRef.current = true }}
    />
  )
}
