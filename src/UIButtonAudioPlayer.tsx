import { useEffect, useRef } from 'react'

// Native <audio> only — no extra dependencies.
// NOTE: UI click sounds for interface buttons across the app are handled
// by the single capture-phase listener below.
const UI_CLICK_SRC = '/assets/audio/interface/uiclick.mp3'

export default function UIButtonAudioPlayer({ gain, muted }: { gain: number; muted: boolean }) {
  const clickRef = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    if (clickRef.current) clickRef.current.volume = gain
  }, [gain])

  // UI click: single capture-phase listener for interface buttons across
  // the app (menu, briefing, gameplay HUD, pause, results, dialogs).
  // Registered once; `closest('button')` resolves to the innermost button,
  // so nested button content still produces exactly one sound per click.
  // Capture phase so the sound fires even when the click immediately
  // navigates to another screen. Disabled buttons are excluded.
  useEffect(() => {
    const playClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const button = target.closest('button')
      if (!button || (button as HTMLButtonElement).disabled) return
      const click = clickRef.current
      if (!click) return
      click.currentTime = 0
      void click.play().catch(() => undefined)
    }
    window.addEventListener('click', playClick, true)
    return () => window.removeEventListener('click', playClick, true)
  }, [])

  return <audio ref={clickRef} src={UI_CLICK_SRC} preload="auto" muted={muted} />
}
