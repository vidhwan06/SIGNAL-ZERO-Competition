import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { ambienceActive, gameplayAudioActive, missionEndCue, nextRainVolume, rainVolumeTarget, scanSoundDue } from './audio-cues'
import { WeatherTimeline } from './environment/weather'

describe('menu audio', () => {
  it('ships no background music asset while retaining the UI click sound', () => {
    expect(existsSync(new URL('../public/assets/audio/music/mainmenu.mp3', import.meta.url))).toBe(false)
    expect(existsSync(new URL('../public/assets/audio/interface/uiclick.mp3', import.meta.url))).toBe(true)
  })
})

describe('rain ambience gain', () => {
  it('uses the mission weather intensity and scales by the independent master and environment gains', () => {
    const weather = new WeatherTimeline()
    expect(rainVolumeTarget(weather.intensity, 1, false)).toBe(0)
    weather.advance(.05, 'active', true, false, 1)
    const light = rainVolumeTarget(weather.intensity, 1, false)
    for (let i = 1; i < 580; i++) weather.advance(.05, 'active', true, false, 1)
    const heavy = rainVolumeTarget(weather.intensity, 1, false)
    expect(light).toBeCloseTo(.216)
    expect(heavy).toBeCloseTo(.597)
    expect(rainVolumeTarget(weather.intensity, .5 * .4, false)).toBeCloseTo(heavy * .2)
    expect(rainVolumeTarget(weather.intensity, 0, false)).toBe(0)
    expect(rainVolumeTarget(weather.intensity, 1, true)).toBeCloseTo(heavy * .43)
    expect(rainVolumeTarget(0, 1, false)).toBe(0)
  })

  it('fades in, ducks promptly, and converges to exact silence when weather turns off', () => {
    const start = nextRainVolume(0, .6, .05, false)
    expect(start).toBeGreaterThan(0)
    expect(start).toBeLessThan(.2)
    const ducked = nextRainVolume(.6, .25, .05, true)
    expect(ducked).toBeGreaterThan(.25)
    expect(ducked).toBeLessThan(.39)
    let faded = nextRainVolume(.6, 0, .05, false)
    expect(faded).toBeGreaterThan(0)
    for (let i = 0; i < 10; i++) faded = nextRainVolume(faded, 0, .05, false)
    expect(faded).toBe(0)
  })
})

describe('gameplay audio readiness gating', () => {
  it('starts forest ambience only in ready gameplay', () => {
    expect(ambienceActive('gameplay', true)).toBe(true)
    expect(ambienceActive('gameplay', false)).toBe(false)
    expect(ambienceActive('pause', true)).toBe(false)
    expect(ambienceActive('menu', true)).toBe(false)
    expect(ambienceActive('briefing', true)).toBe(false)
    expect(ambienceActive('results', true)).toBe(false)
  })

  it('runs the propeller only during active, ready gameplay', () => {
    expect(gameplayAudioActive('gameplay', true, 'active')).toBe(true)
    expect(gameplayAudioActive('gameplay', false, 'active')).toBe(false)
    expect(gameplayAudioActive('gameplay', true, 'ready')).toBe(false)
    expect(gameplayAudioActive('gameplay', true, 'paused')).toBe(false)
    expect(gameplayAudioActive('gameplay', true, 'completed')).toBe(false)
    expect(gameplayAudioActive('gameplay', true, 'failed')).toBe(false)
    expect(gameplayAudioActive('pause', true, 'active')).toBe(false)
    expect(gameplayAudioActive('results', true, 'completed')).toBe(false)
  })
})

describe('scan cue acceptance', () => {
  it('fires only when the scan counter advanced', () => {
    expect(scanSoundDue(0, 1)).toBe(true)
    expect(scanSoundDue(3, 4)).toBe(true)
    expect(scanSoundDue(0, 0)).toBe(false)
    expect(scanSoundDue(3, 3)).toBe(false)
  })

  it('stays silent for impossible or reset counters', () => {
    expect(scanSoundDue(3, 2)).toBe(false)
    expect(scanSoundDue(1, 0)).toBe(false)
  })
})

describe('mission end cues', () => {
  it('plays success and failure only on the terminal transition', () => {
    expect(missionEndCue('active', 'completed')).toBe('success')
    expect(missionEndCue('active', 'failed')).toBe('failure')
    expect(missionEndCue('paused', 'failed')).toBe('failure')
  })

  it('stops end sounds when leaving a terminal state', () => {
    expect(missionEndCue('completed', 'active')).toBe('stop')
    expect(missionEndCue('failed', 'ready')).toBe('stop')
  })

  it('stays silent for unchanged and ordinary non-terminal transitions', () => {
    expect(missionEndCue('completed', 'completed')).toBeNull()
    expect(missionEndCue('failed', 'failed')).toBeNull()
    expect(missionEndCue('active', 'paused')).toBeNull()
    expect(missionEndCue('paused', 'active')).toBeNull()
    expect(missionEndCue('ready', 'active')).toBeNull()
  })
})
