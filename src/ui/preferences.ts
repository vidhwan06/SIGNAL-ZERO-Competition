import { isWeatherQuality, type WeatherQuality } from '../environment/weather'

export const PREFERENCES_KEY = 'signal-zero.preferences.v1'
export type Preferences = {
  reducedMotion: boolean
  weatherQuality: WeatherQuality
  masterVolume: number
  environmentVolume: number
  muted: boolean
}
export const DEFAULT_PREFERENCES: Preferences = {
  reducedMotion: false, weatherQuality: 'low', masterVolume: 1, environmentVolume: 1, muted: false,
}
type StorageReader = Pick<Storage, 'getItem'>
type StorageWriter = Pick<Storage, 'setItem'>

const unitVolume = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1
export function readPreferences(storage: StorageReader): Preferences {
  try {
    const value: unknown = JSON.parse(storage.getItem(PREFERENCES_KEY) ?? 'null')
    if (value && typeof value === 'object') {
      return {
        reducedMotion: 'reducedMotion' in value && value.reducedMotion === true,
        weatherQuality: 'weatherQuality' in value && isWeatherQuality(value.weatherQuality) ? value.weatherQuality : DEFAULT_PREFERENCES.weatherQuality,
        masterVolume: unitVolume('masterVolume' in value ? value.masterVolume : undefined),
        environmentVolume: unitVolume('environmentVolume' in value ? value.environmentVolume : undefined),
        muted: 'muted' in value && value.muted === true,
      }
    }
  } catch { /* Corrupt or inaccessible storage falls back safely. */ }
  return DEFAULT_PREFERENCES
}
export function savePreferences(storage: StorageWriter, preferences: Preferences) {
  try { storage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); return true } catch { return false }
}
