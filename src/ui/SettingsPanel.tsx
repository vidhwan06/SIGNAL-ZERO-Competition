import { isWeatherQuality } from '../environment/weather'
import type { Preferences } from './preferences'

export function SettingsPanel({ preferences, onChange, storageAvailable }: { preferences: Preferences; onChange: (next: Preferences) => void; storageAvailable: boolean }) {
  return <section className="screen-panel settings-panel" aria-labelledby="settings-title"><span className="screen-eyebrow">Controls & accessibility</span><h2 id="settings-title">Settings</h2><p className="screen-muted">A quieter interface. The operation and flight model remain unchanged.</p>
    <label className="setting-row"><span><strong>Reduce interface motion</strong><small>Use static indicators and suppress moving rain and lightning.</small></span><input type="checkbox" checked={preferences.reducedMotion} onChange={event => onChange({ ...preferences, reducedMotion: event.target.checked })} /></label>
    <label className="setting-row"><span><strong>Weather quality</strong><small>Low uses fewer rain streaks. Off turns off dynamic weather.</small></span><select value={preferences.weatherQuality} onChange={event => {
      const value = event.currentTarget.value
      if (isWeatherQuality(value)) onChange({ ...preferences, weatherQuality: value })
    }}><option value="off">Off</option><option value="low">Low</option><option value="standard">Standard</option></select></label>
    <label className="setting-row"><span><strong>Mute all audio</strong></span><input type="checkbox" checked={preferences.muted} onChange={event => onChange({ ...preferences, muted: event.currentTarget.checked })} /></label>
    <label className="setting-row"><span><strong>Master volume</strong><small>{Math.round(preferences.masterVolume * 100)}%</small></span><input type="range" aria-label="Master volume" min={0} max={1} step={.01} value={preferences.masterVolume} onChange={event => onChange({ ...preferences, masterVolume: event.currentTarget.valueAsNumber })} /></label>
    <label className="setting-row"><span><strong>Environmental volume</strong><small>Forest and rain · {Math.round(preferences.environmentVolume * 100)}%</small></span><input type="range" aria-label="Environmental volume" min={0} max={1} step={.01} value={preferences.environmentVolume} onChange={event => onChange({ ...preferences, environmentVolume: event.currentTarget.valueAsNumber })} /></label>
    <p className="screen-muted">Your system’s reduced-motion preference is always respected, even when this option is off.</p><p className="screen-mono settings-saved" role="status">{storageAvailable ? 'Preferences saved on this device.' : 'Local storage unavailable. Preference applies for this session.'}</p>
  </section>
}
