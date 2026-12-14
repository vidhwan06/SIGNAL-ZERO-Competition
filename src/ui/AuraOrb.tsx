export function AuraOrb({ state }: { state: 'observing' | 'recommendation' | 'warning' | 'standby' }) {
  return <svg className={`hud-orb hud-orb--${state}`} viewBox="0 0 48 48" aria-hidden="true">
    <path className="hud-orb-shell" d="M24 4C35 3 43 14 42 25S33 44 21 42 5 34 6 22 14 5 24 4Z" />
    <ellipse cx="24" cy="24" rx="12" ry="16" transform="rotate(36 24 24)" />
    <ellipse cx="24" cy="24" rx="16" ry="10" transform="rotate(-24 24 24)" />
    <circle className="hud-orb-core" cx="24" cy="24" r="5" />
    <circle cx="24" cy="24" r="1.8" className="hud-orb-light" />
    <circle cx="16" cy="16" r="1.1" /><circle cx="33" cy="22" r="1" /><circle cx="20" cy="34" r="1" />
  </svg>
}
