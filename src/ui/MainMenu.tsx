import { ScreenFooter, ScreenHeader, ValleyBackdrop } from './ScreenPrimitives'
import { menuFocusIndex } from './screen-input'

export function MainMenu({ onBegin, onSettings, onControls, onAbout }: { onBegin: () => void; onSettings: () => void; onControls: () => void; onAbout: () => void }) {
  return <section className="game-screen cinematic-menu" aria-label="Main menu"><ValleyBackdrop /><ScreenHeader label="Sector // Western Ghats" detail="EMERGENCY RESPONSE SIMULATION" />
    <div className="menu-content"><span className="screen-eyebrow">Beyond the last tower</span><h1 className="menu-title">SIGNAL<span>ZERO</span></h1><p className="menu-tagline">No signal. No connection.<br />No one left behind.</p>
      <nav className="menu-nav" aria-label="Game navigation" onKeyDown={event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
        const next = menuFocusIndex(event.key, buttons.findIndex(button => button === event.target), buttons.length)
        if (next === null) return
        event.preventDefault()
        buttons[next]?.focus()
      }}><button className="sz-button--primary" onClick={onBegin}>Begin Operation <span aria-hidden="true">↗</span></button><div className="menu-secondary"><button onClick={onSettings}>Settings</button><button onClick={onControls}>Controls</button><button onClick={onAbout}>About & Credits</button></div></nav>
    </div>
    <div className="menu-standby"><span className="standby-mark" aria-hidden="true">◎</span><div>AURA Onboard Intelligence · Standby<small className="screen-mono">DRONE UNIT SZ-01 / AWAITING DISPATCH</small></div></div><ScreenFooter />
  </section>
}
