import { useEffect, useRef, type ReactNode } from 'react'

export function ScreenHeader({ label, detail }: { label: string; detail: string }) {
  return <header className="screen-header"><span className="screen-eyebrow">{label}</span><span className="screen-stamp">{detail}</span></header>
}
export function ScreenFooter() {
  return <footer className="screen-footer"><span>SIGNAL ZERO — Beyond the Last Tower</span><span className="screen-mono">INTEL GAME FOR GOOD · 2026</span></footer>
}

/** Static, local vector scenery: no image requests, timers, or second WebGL scene. */
export function ValleyBackdrop() {
  return <div className="valley-backdrop" aria-hidden="true"><svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="valley-sky" x2="0" y2="1"><stop stopColor="#435e55" /><stop offset="1" stopColor="#a0aca0" /></linearGradient><linearGradient id="valley-mist" x2="0" y2="1"><stop stopColor="#9ba99b" stopOpacity=".3" /><stop offset="1" stopColor="#101b19" stopOpacity="0" /></linearGradient></defs>
    <path fill="url(#valley-sky)" d="M0 0H1600V900H0Z" />
    <path fill="#596f62" d="M0 450 150 330 265 375 460 226 650 335 805 280 1000 390 1160 255 1390 340 1600 220V900H0Z" />
    <path fill="#425e50" d="M0 560 180 420 350 505 560 360 750 510 930 425 1140 525 1370 350 1600 440V900H0Z" />
    <path fill="#2e4c40" d="M0 620 160 590 390 680 640 485 860 630 1120 540 1370 650 1600 510V900H0Z" />
    <path fill="url(#valley-mist)" d="M0 410H1600V760H0Z" />
    <path fill="#203d32" d="M0 700 230 640 500 800 730 690 990 740 1220 605 1440 710 1600 660V900H0Z" />
    <path d="M1260 640C1150 700 1000 720 1140 780S1030 840 940 900" stroke="#91a99c" strokeOpacity=".24" strokeWidth="5" fill="none" />
    <path fill="#152b25" d="M0 780 170 710 370 830 620 780 850 900H0ZM1240 900 1450 760 1600 790V900Z" />
    <g stroke="#b4c4b7" strokeOpacity=".36" fill="none" strokeWidth="2"><path d="m1325 351-14 132m14-132 14 132m-25-26 21-24-17-26 13-25m-36-17h60m-54 9h48" /></g>
  </svg><div className="valley-scrim" /></div>
}

export const controls = [
  ['W / A / S / D', 'Forward, left, back, right'], ['Space / Ctrl', 'Ascend / descend'],
  ['Q / E', 'Rotate left / right'], ['Shift', 'Boost · increases battery drain'],
  ['F', 'Scan distress signals + optional local AURA Vision'], ['R', 'Deploy relay at drone position'], ['G', 'Retrieve nearest relay within 5 m; press again if disconnection warned'], ['Esc', 'Pause / resume operation'],
] as const
export function ControlsPanel() {
  return <section className="screen-panel controls-panel" aria-labelledby="controls-title"><span className="screen-eyebrow">Flight reference</span><h2 id="controls-title">Controls</h2><dl>{controls.map(([key, action]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{action}</dd></div>)}</dl><p className="screen-muted">Relay guidance is advisory. Fly to a suitable location; R deploys at the drone, not at the recommendation.</p></section>
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const panel = ref.current
    if (!panel) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const scrim = panel.parentElement
    const screenRoot = scrim?.parentElement
    const background = Array.from(screenRoot?.children ?? [])
      .filter((element): element is HTMLElement => element !== scrim && element instanceof HTMLElement && !element.inert)
    background.forEach(element => { element.inert = true })
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex="0"]'))
      .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0)
    ;(focusable()[0] ?? panel).focus({ preventScroll: true })
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!event.repeat) onClose(); return }
      if (event.key !== 'Tab') return
      const items = focusable(), first = items[0], last = items[items.length - 1]
      if (!first) { event.preventDefault(); panel.focus() }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) { event.preventDefault(); first.focus() }
    }
    panel.addEventListener('keydown', keydown)
    return () => {
      panel.removeEventListener('keydown', keydown)
      background.forEach(element => { element.inert = false })
      if (previous?.isConnected && previous !== document.body && !previous.closest('[inert]')) {
        previous.focus({ preventScroll: true })
      } else if (screenRoot?.isConnected) {
        const primary = screenRoot.querySelector<HTMLElement>('.game-screen .sz-button--primary:not(:disabled)')
        ;(primary ?? screenRoot).focus({ preventScroll: true })
      }
    }
  }, [onClose])
  return <div className="screen-modal-scrim"><div ref={ref} className="screen-modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>{children}<button className="modal-close" onClick={onClose}>Close · Esc</button></div></div>
}

export function AbandonConfirmation({ action, onCancel, onConfirm }: { action: 'restart' | 'menu'; onCancel: () => void; onConfirm: () => void }) {
  return <Modal title="Abandon current operation?" onClose={onCancel}><h2 className="confirmation-title">Abandon current operation?</h2><p>{action === 'restart' ? 'Restarting discards current progress and launches a fresh operation.' : 'Returning to the main menu discards current mission progress.'} The mission remains paused until you decide.</p><div className="screen-actions confirmation-actions"><button onClick={onCancel}>Keep Operation</button><button className="sz-button--primary" onClick={onConfirm}>{action === 'restart' ? 'Confirm Restart' : 'Confirm Return to Menu'}</button></div></Modal>
}
