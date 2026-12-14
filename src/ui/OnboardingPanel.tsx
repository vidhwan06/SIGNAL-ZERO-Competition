import { onboardingLesson, type Onboarding } from './onboarding'
import type { MissionGuidance } from './guidance'

export function OnboardingPanel({ state, guidance, onSkip }: { state: Onboarding; guidance: MissionGuidance; onSkip: () => void }) {
  const lesson = onboardingLesson(state, guidance)
  return <section className="hud-onboarding" aria-label="First-flight guidance">
    <div><span className="hud-label">First flight · learn by doing</span><button onClick={event => { event.currentTarget.blur(); onSkip() }}>Skip guidance</button></div>
    <h2>{lesson.title}</h2><p>{lesson.text}</p>
    <small>Replay from Pause → Replay onboarding. Mission clock stays live.</small>
  </section>
}
