import { FLIGHT, type MissionState, type Vec3 } from '../mission'

export type NavigationSignal = 'off' | 'normal' | 'low-battery' | 'scan' | 'relay' | 'complete'
export type DroneAnimation = {
  pitch: number; roll: number; phase: number; rotorSpeed: number
  scanRemaining: number; relayRemaining: number; scans: number; deployments: number
  signal: NavigationSignal
}

export function createDroneAnimation(mission: MissionState): DroneAnimation {
  return { pitch: 0, roll: 0, phase: 0, rotorSpeed: 0, scanRemaining: 0, relayRemaining: 0, scans: mission.scans, deployments: mission.totalDeployments, signal: 'off' }
}

/** Mutates visual state only. Velocity and mission are read-only inputs; no gameplay writes. */
export function advanceDroneAnimation(state: DroneAnimation, mission: MissionState, velocity: Readonly<Vec3>, yaw: number, boost: boolean, reducedMotion: boolean, delta: number) {
  if (mission.status === 'paused') return
  if (mission.status !== 'active') {
    state.rotorSpeed = 0; state.scanRemaining = 0; state.relayRemaining = 0
    state.scans = mission.scans; state.deployments = mission.totalDeployments
    state.signal = mission.status === 'completed' ? 'complete' : mission.status === 'failed' && mission.battery <= 25 ? 'low-battery' : 'off'
    return
  }
  const dt = Number.isFinite(delta) ? Math.max(0, Math.min(delta, .1)) : 0
  state.scanRemaining = Math.max(0, state.scanRemaining - dt)
  state.relayRemaining = Math.max(0, state.relayRemaining - dt)
  // Counters represent accepted transactions, unlike key presses or toast text.
  if (mission.scans > state.scans) state.scanRemaining = 1.4
  if (mission.totalDeployments > state.deployments) state.relayRemaining = 2
  state.scans = mission.scans; state.deployments = mission.totalDeployments
  state.signal = mission.battery <= 25 ? 'low-battery' : state.relayRemaining > 0 ? 'relay' : state.scanRemaining > 0 ? 'scan' : 'normal'
  if (reducedMotion) {
    state.pitch = 0; state.roll = 0; state.rotorSpeed = 0
    return
  }
  // World velocity -> drone-local velocity. Banking cannot feed back into the controller.
  const forward = -velocity.x * Math.sin(yaw) - velocity.z * Math.cos(yaw)
  const lateral = velocity.x * Math.cos(yaw) - velocity.z * Math.sin(yaw)
  const response = boost ? 1.08 : 1, blend = 1 - Math.exp(-5 * dt)
  const pitch = -Math.max(-1, Math.min(1, forward / FLIGHT.forwardSpeed)) * .14 * response
  const roll = -Math.max(-1, Math.min(1, lateral / FLIGHT.sidewaysSpeed)) * .16 * response
  state.pitch += (pitch - state.pitch) * blend
  state.roll += (roll - state.roll) * blend
  const targetSpeed = boost ? 172 : 142, rotorBlend = 1 - Math.exp(-6 * dt)
  // Analytic integral of exponential spool-up: stable at different display refresh rates.
  state.phase = (state.phase + targetSpeed * dt + (state.rotorSpeed - targetSpeed) * rotorBlend / 6) % (Math.PI * 2)
  state.rotorSpeed += (targetSpeed - state.rotorSpeed) * rotorBlend
}
