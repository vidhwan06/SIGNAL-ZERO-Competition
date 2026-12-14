import type { Screen } from './screen-controller'

export function focusScreenEntry(root: HTMLElement, screen: Screen) {
  const primary = screen === 'gameplay' ? null : root.querySelector<HTMLElement>('.game-screen .sz-button--primary:not(:disabled)')
  ;(primary ?? root).focus({ preventScroll: true })
}

export function menuFocusIndex(key: string, current: number, count: number) {
  if (current < 0 || current >= count || (key !== 'ArrowUp' && key !== 'ArrowDown')) return null
  return (current + (key === 'ArrowDown' ? 1 : count - 1)) % count
}

export function suppressRepeatedActivation(key: string, repeat: boolean, buttonFocused: boolean) {
  return repeat && buttonFocused && (key === 'enter' || key === ' ')
}

// Positive rotation about +Y turns the drone's -Z forward vector to the left.
export function keyboardYawDelta(keys: ReadonlySet<string>, delta: number) {
  return (Number(keys.has('q')) - Number(keys.has('e'))) * delta * 1.4
}

/** A single input boundary: UI focus and non-game screens never issue flight commands. */
export function screenKeyAction(key: string, screen: Screen, repeat: boolean, dialogOpen: boolean, editing: boolean) {
  if (repeat || dialogOpen) return null
  if (key === 'escape') return screen === 'gameplay' ? 'pause' : screen === 'pause' ? 'resume' : screen === 'briefing' ? 'back' : null
  if (screen !== 'gameplay' || editing) return null
  if (key === 'f') return 'scan'
  if (key === 'r') return 'deploy'
  if (key === 'g') return 'retrieve'
  return ['w', 'a', 's', 'd', ' ', 'control', 'shift', 'q', 'e'].includes(key) ? 'flight' : null
}
