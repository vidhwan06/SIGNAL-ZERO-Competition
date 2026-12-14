import type { MissionStatus } from '../mission'

export type WeatherQuality = 'off' | 'low' | 'standard'

export function isWeatherQuality(value: unknown): value is WeatherQuality {
  return value === 'off' || value === 'low' || value === 'standard'
}

export const RAIN_BUDGET = { low: 144, standard: 384 } as const

const WEATHER_PERIOD = 58
export const FIRST_DISTANT_LIGHTNING = 38
const FLASH_DURATION = .58

/** Advances only with rendered, active mission time. */
export class WeatherTimeline {
  elapsed = 0
  intensity = 0
  flash = 0
  private resetToken = -1
  private nextFlash = FIRST_DISTANT_LIGHTNING
  private flashCount = 0

  advance(delta: number, status: MissionStatus, sceneReady: boolean, reducedMotion: boolean, resetToken: number) {
    if (this.resetToken !== resetToken || status === 'ready' || status === 'completed' || status === 'failed') {
      this.resetToken = resetToken
      this.elapsed = this.intensity = this.flash = this.flashCount = 0
      this.nextFlash = FIRST_DISTANT_LIGHTNING
    }

    if (status === 'active' && sceneReady) {
      if (Number.isFinite(delta) && delta > 0) this.elapsed += Math.min(delta, .05)
      this.intensity = .24 + .54 * (.5 - .5 * Math.cos(this.elapsed * (2 * Math.PI / WEATHER_PERIOD)))
    }

    this.flash = 0
    if (this.elapsed < this.nextFlash) return
    const age = this.elapsed - this.nextFlash
    if (age >= FLASH_DURATION || status !== 'active' || !sceneReady || reducedMotion) {
      this.nextFlash += 48 + (this.flashCount++ * 11 % 19)
      return
    }
    const envelope = age < .12 ? age / .12 : (FLASH_DURATION - age) / (FLASH_DURATION - .12)
    this.flash = envelope * envelope * (3 - 2 * envelope)
  }
}
