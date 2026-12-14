import { describe, expect, it, vi } from 'vitest'
import {
  createDroneFlightState,
  disablePitchPreservation,
  handlePropellerVisibilityChange,
  PROPELLER_COMPLETE_RATE,
  PROPELLER_FAILED_RATE,
  PROPELLER_FAST_FADE_RATE,
  propellerFadeTargets,
  shouldAttemptPlaybackOnTransition,
  PROPELLER_HOVER_RATE,
  PROPELLER_HOVER_VOLUME,
  PROPELLER_MAX_RATE,
  PROPELLER_MAX_VOLUME,
  propellerAudioTargets,
  resetDroneFlightState,
  updateDroneFlightState,
  type DroneFlightState,
} from './DronePropellerPlayer'

const still = { x: 0, y: 0, z: 0 }

function flight(velocity: { x: number; y: number; z: number }, yaw = 0, boost = false, active = true): DroneFlightState {
  return updateDroneFlightState(createDroneFlightState(), velocity, yaw, boost, active)
}

describe('drone propeller flight-state snapshot', () => {
  it('derives drone-local forward/lateral from world velocity and yaw', () => {
    const forward = flight({ x: 0, y: 0, z: -10 })
    expect(forward).toMatchObject({ speed: 10, forward: 10, lateral: 0, vertical: 0, boost: false, active: true })

    const yawed = flight({ x: -10, y: 0, z: 0 }, Math.PI / 2)
    expect(yawed.forward).toBeCloseTo(10)
    expect(yawed.lateral).toBeCloseTo(0)

    const sidewaysAfterYaw = flight({ x: 0, y: 0, z: -10 }, Math.PI / 2)
    expect(sidewaysAfterYaw.forward).toBeCloseTo(0)
    expect(sidewaysAfterYaw.lateral).toBeCloseTo(10)
  })

  it('ignores non-finite velocity and yaw values', () => {
    const state = flight({ x: Number.NaN, y: Infinity, z: -10 }, Number.NaN)
    expect(state.speed).toBe(10)
    expect(state.forward).toBe(10)
    expect(state.lateral).toBe(0)
    expect(state.vertical).toBe(0)
  })

  it('resets to a silent inactive snapshot', () => {
    const state = flight({ x: 8, y: 7, z: -10 }, 0.4, true)
    resetDroneFlightState(state)
    expect(state).toEqual(createDroneFlightState())
    expect(propellerAudioTargets(state)).toEqual({ load: 0, volume: 0, playbackRate: PROPELLER_HOVER_RATE })
  })
})

describe('pitch preservation', () => {
  it('disables the standard preservesPitch property', () => {
    const element = { preservesPitch: true } as HTMLMediaElement
    disablePitchPreservation(element)
    expect(element.preservesPitch).toBe(false)
  })

  it('falls back to webkitPreservesPitch where supported', () => {
    const element = { webkitPreservesPitch: true } as unknown as HTMLMediaElement & { webkitPreservesPitch?: boolean }
    disablePitchPreservation(element)
    expect(element.webkitPreservesPitch).toBe(false)
  })

  it('falls back to mozPreservesPitch where supported', () => {
    const element = { mozPreservesPitch: true } as unknown as HTMLMediaElement & { mozPreservesPitch?: boolean }
    disablePitchPreservation(element)
    expect(element.mozPreservesPitch).toBe(false)
  })

  it('disables every supported variant present on the element', () => {
    const element = { preservesPitch: true, webkitPreservesPitch: true, mozPreservesPitch: true } as unknown as HTMLMediaElement & {
      preservesPitch?: boolean
      webkitPreservesPitch?: boolean
      mozPreservesPitch?: boolean
    }
    disablePitchPreservation(element)
    expect(element.preservesPitch).toBe(false)
    expect(element.webkitPreservesPitch).toBe(false)
    expect(element.mozPreservesPitch).toBe(false)
  })

  it('is a no-op for elements without pitch-preservation support', () => {
    const element = {} as unknown as HTMLMediaElement
    expect(() => disablePitchPreservation(element)).not.toThrow()
    expect(element).toEqual({})
  })

  it('swallows throwing pitch-preservation setters', () => {
    const element = {} as { preservesPitch?: boolean }
    Object.defineProperty(element, 'preservesPitch', {
      configurable: true,
      enumerable: true,
      get: () => true,
      set: () => { throw new Error('read-only') },
    })
    expect(() => disablePitchPreservation(element as unknown as HTMLMediaElement)).not.toThrow()
    expect(element.preservesPitch).toBe(true)
  })
})

describe('hidden-tab handling', () => {
  function mockAudio(paused = false, volume = 0.55) {
    const audio = { paused, volume, pause: vi.fn(), play: vi.fn() }
    audio.pause.mockImplementation(() => { audio.paused = true })
    return audio
  }

  it('pauses immediately and zeroes both volumes when the tab hides', () => {
    const audio = mockAudio(false, 0.55)
    const smoothed = { volume: 0.55 }
    expect(handlePropellerVisibilityChange(true, audio, smoothed)).toBe(true)
    expect(audio.pause).toHaveBeenCalledTimes(1)
    expect(audio.paused).toBe(true)
    expect(audio.volume).toBe(0)
    expect(smoothed.volume).toBe(0)
    expect(audio.play).not.toHaveBeenCalled()
  })

  it('zeroes volumes without pausing again when already paused', () => {
    const audio = mockAudio(true, 0.3)
    const smoothed = { volume: 0.3 }
    expect(handlePropellerVisibilityChange(true, audio, smoothed)).toBe(true)
    expect(audio.pause).not.toHaveBeenCalled()
    expect(audio.volume).toBe(0)
    expect(smoothed.volume).toBe(0)
  })

  it('does not automatically restart playback when the tab becomes visible', () => {
    const audio = mockAudio(true, 0)
    const smoothed = { volume: 0 }
    expect(handlePropellerVisibilityChange(false, audio, smoothed)).toBe(false)
    expect(audio.play).not.toHaveBeenCalled()
    expect(audio.pause).not.toHaveBeenCalled()
    expect(audio.volume).toBe(0)
    expect(smoothed.volume).toBe(0)
  })

  it('tolerates a missing audio element', () => {
    const smoothed = { volume: 0.4 }
    expect(() => handlePropellerVisibilityChange(true, null, smoothed)).not.toThrow()
    expect(handlePropellerVisibilityChange(true, null, smoothed)).toBe(false)
  })
})

describe('silent-launch play transition', () => {
  it('attempts playback on the false-to-true transition while paused', () => {
    expect(shouldAttemptPlaybackOnTransition(true, false, true)).toBe(true)
  })

  it('does not attempt playback when already playing, not paused, or still inactive', () => {
    expect(shouldAttemptPlaybackOnTransition(true, true, true)).toBe(false)
    expect(shouldAttemptPlaybackOnTransition(true, false, false)).toBe(false)
    expect(shouldAttemptPlaybackOnTransition(false, false, true)).toBe(false)
    expect(shouldAttemptPlaybackOnTransition(false, true, true)).toBe(false)
  })

  it('attempts playback only once per transition across repeated ticks', () => {
    const attempts: number[] = []
    let wasPlaying = false
    // Mirrors the frame loop: evaluate with the previous tick state, then update it every tick.
    ;[false, true, true, true, false, true].forEach((playing, index) => {
      if (shouldAttemptPlaybackOnTransition(playing, wasPlaying, true)) attempts.push(index)
      wasPlaying = playing
    })
    expect(attempts).toEqual([1, 5])
  })
})

describe('mode-specific fade targets', () => {
  it('pause fades volume fast and freezes the current playback rate', () => {
    expect(propellerFadeTargets('pause', 1.3)).toEqual({
      volume: 0,
      playbackRate: 1.3,
      volumeSmoothingRate: PROPELLER_FAST_FADE_RATE,
      playbackRateSmoothingRate: 6,
    })
    expect(propellerFadeTargets('pause', 0.9).playbackRate).toBe(0.9)
  })

  it('pause falls back to the hover rate for an invalid current rate', () => {
    expect(propellerFadeTargets('pause', Number.NaN).playbackRate).toBe(PROPELLER_HOVER_RATE)
    expect(propellerFadeTargets('pause', 0).playbackRate).toBe(PROPELLER_HOVER_RATE)
  })

  it('restores the original success volume and pitch spool-down rates', () => {
    expect(propellerFadeTargets('complete', 1.3)).toEqual({
      volume: 0,
      playbackRate: PROPELLER_COMPLETE_RATE,
      volumeSmoothingRate: 6,
      playbackRateSmoothingRate: 6,
    })
    expect(PROPELLER_COMPLETE_RATE).toBe(0.6)
  })

  it('failed fades volume fast and droops pitch to 0.55', () => {
    expect(propellerFadeTargets('failed', 1.3)).toEqual({
      volume: 0,
      playbackRate: PROPELLER_FAILED_RATE,
      volumeSmoothingRate: PROPELLER_FAST_FADE_RATE,
      playbackRateSmoothingRate: PROPELLER_FAST_FADE_RATE,
    })
    expect(PROPELLER_FAILED_RATE).toBe(0.55)
    expect(PROPELLER_FAST_FADE_RATE).toBe(12)
  })

  it('inactive preserves the original hover-target fade', () => {
    expect(propellerFadeTargets('inactive', 1.3)).toEqual({
      volume: 0,
      playbackRate: PROPELLER_HOVER_RATE,
      volumeSmoothingRate: 6,
      playbackRateSmoothingRate: 6,
    })
  })
})

describe('drone propeller audio mapping', () => {
  it('keeps a quiet hover baseline while stationary and active', () => {
    expect(propellerAudioTargets(flight(still))).toEqual({
      load: 0,
      volume: PROPELLER_HOVER_VOLUME,
      playbackRate: PROPELLER_HOVER_RATE,
    })
  })

  it('raises volume and pitch for forward and backward flight alike', () => {
    const forward = propellerAudioTargets(flight({ x: 0, y: 0, z: -10 }))
    const backward = propellerAudioTargets(flight({ x: 0, y: 0, z: 10 }))
    expect(forward.load).toBeCloseTo(10 / 18.5)
    expect(backward).toEqual(forward)
    expect(forward.volume).toBeGreaterThan(PROPELLER_HOVER_VOLUME)
    expect(forward.playbackRate).toBeGreaterThan(PROPELLER_HOVER_RATE)
    expect(forward.volume).toBeCloseTo(PROPELLER_HOVER_VOLUME + (PROPELLER_MAX_VOLUME - PROPELLER_HOVER_VOLUME) * forward.load)
    expect(forward.playbackRate).toBeCloseTo(PROPELLER_HOVER_RATE + (PROPELLER_MAX_RATE - PROPELLER_HOVER_RATE) * forward.load)
  })

  it('responds to sideways movement in both directions', () => {
    const right = propellerAudioTargets(flight({ x: 8, y: 0, z: 0 }))
    const left = propellerAudioTargets(flight({ x: -8, y: 0, z: 0 }))
    expect(left).toEqual(right)
    expect(right.load).toBeGreaterThan(0.4)
    expect(right.volume).toBeGreaterThan(PROPELLER_HOVER_VOLUME)
    expect(right.playbackRate).toBeGreaterThan(PROPELLER_HOVER_RATE)
  })

  it('responds to downward movement and gives climbing a small extra load', () => {
    const down = propellerAudioTargets(flight({ x: 0, y: -7, z: 0 }))
    const up = propellerAudioTargets(flight({ x: 0, y: 7, z: 0 }))
    expect(down.load).toBeGreaterThan(0.4)
    expect(up.load).toBeGreaterThan(down.load)
    expect(up.volume).toBeGreaterThan(down.volume)
    expect(up.playbackRate).toBeGreaterThan(down.playbackRate)
  })

  it('spools up under boost even when stationary, and saturates at maximum boosted flight', () => {
    const hoverBoost = propellerAudioTargets(flight(still, 0, true))
    expect(hoverBoost.load).toBeCloseTo(0.1)
    expect(hoverBoost.volume).toBeGreaterThan(PROPELLER_HOVER_VOLUME)
    expect(hoverBoost.playbackRate).toBeGreaterThan(PROPELLER_HOVER_RATE)

    const boostedForward = propellerAudioTargets(flight({ x: 0, y: 0, z: -18.5 }, 0, true))
    expect(boostedForward).toEqual({ load: 1, volume: PROPELLER_MAX_VOLUME, playbackRate: PROPELLER_MAX_RATE })
  })

  it('clamps extreme and diagonal speeds to the maximum targets', () => {
    const extreme = propellerAudioTargets(flight({ x: 100, y: -100, z: 100 }, 0, true))
    expect(extreme).toEqual({ load: 1, volume: PROPELLER_MAX_VOLUME, playbackRate: PROPELLER_MAX_RATE })
  })

  it('is silent when inactive regardless of recorded speed', () => {
    const paused = flight({ x: 0, y: 0, z: -10 }, 0, false, false)
    expect(propellerAudioTargets(paused)).toEqual({ load: 0, volume: 0, playbackRate: PROPELLER_HOVER_RATE })
  })
})
