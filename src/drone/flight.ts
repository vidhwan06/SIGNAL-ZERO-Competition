// Run the existing flight controller at a fixed cadence independent of presentation.
export const FLIGHT_STEP = 1 / 120
export const MAX_FLIGHT_CATCHUP = .25

export function advanceFlightClock(remainder: number, seconds: number, step: (dt: number) => boolean) {
  let pending = remainder + Math.min(seconds, MAX_FLIGHT_CATCHUP)
  while (pending + 1e-10 >= FLIGHT_STEP) {
    if (!step(FLIGHT_STEP)) return 0
    pending -= FLIGHT_STEP
  }
  return Math.max(0, pending)
}
