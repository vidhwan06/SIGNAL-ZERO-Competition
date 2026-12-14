import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { deployRelay, FLIGHT, getMission, restartMission, retrieveRelay, scanVillage, startMission, terrainHeight, tickMission, type MissionState } from '../mission'
import { advanceDroneAnimation, createDroneAnimation } from './animation'
import { createDroneModel, DRONE_PALETTE, ROTORS } from './model'

const still = Object.freeze({ x: 0, y: 0, z: 0 })
const moving = Object.freeze({ x: FLIGHT.sidewaysSpeed, y: 0, z: -FLIGHT.forwardSpeed })
function active(): MissionState { return { ...getMission(), status: 'active', battery: 100, scans: 0, totalDeployments: 0 } }
const models: ReturnType<typeof createDroneModel>[] = []
function model() { const result = createDroneModel(); models.push(result); return result }
afterEach(() => { models.splice(0).forEach(item => item.dispose()); restartMission() })

describe('SZ-04B visual animation and lifecycle', () => {
  it('starts level with no stale acknowledgement or rotor phase', () => {
    const state = createDroneAnimation({ ...active(), scans: 7, totalDeployments: 2 })
    expect(state).toMatchObject({ pitch: 0, roll: 0, phase: 0, rotorSpeed: 0, scanRemaining: 0, relayRemaining: 0, scans: 7, deployments: 2 })
  })
  it('pitches forward and rolls into lateral flight, with bounded boost', () => {
    const mission = active(), state = createDroneAnimation(mission)
    for (let i = 0; i < 100; i++) advanceDroneAnimation(state, mission, moving, 0, true, false, .02)
    expect(state.pitch).toBeCloseTo(-.1512, 4); expect(state.roll).toBeCloseTo(-.1728, 4)
    expect(state.rotorSpeed).toBeGreaterThan(171)
  })
  it('banks using local rather than world velocity after yaw', () => {
    const mission = active(), a = createDroneAnimation(mission), b = createDroneAnimation(mission)
    advanceDroneAnimation(a, mission, { x: 0, y: 0, z: -10 }, 0, false, false, .02)
    advanceDroneAnimation(b, mission, { x: -10, y: 0, z: 0 }, Math.PI / 2, false, false, .02)
    expect(a.pitch).toBeCloseTo(b.pitch, 10); expect(b.roll).toBeCloseTo(0, 10)
  })
  it('gently stabilises without synthetic bobbing or vertical-flight tilt', () => {
    const mission = active(), state = createDroneAnimation(mission)
    advanceDroneAnimation(state, mission, moving, 0, false, false, .1)
    const pitch = state.pitch
    advanceDroneAnimation(state, mission, still, 0, false, false, .02)
    expect(Math.abs(state.pitch)).toBeLessThan(Math.abs(pitch)); expect(state.pitch).not.toBe(0)
    for (let i = 0; i < 150; i++) advanceDroneAnimation(state, mission, { x: 0, y: 7, z: 0 }, 0, false, false, .02)
    expect(Math.abs(state.pitch)).toBeLessThan(.000001); expect(Math.abs(state.roll)).toBeLessThan(.000001)
  })
  it('has frame-rate-independent tilt, spool-up and phase at 30/60/144 Hz', () => {
    const mission = active()
    const states = [30, 60, 144].map(hz => {
      const state = createDroneAnimation(mission)
      for (let i = 0; i < hz; i++) advanceDroneAnimation(state, mission, moving, .4, false, false, 1 / hz)
      return state
    })
    for (const state of states.slice(1)) {
      expect(state.pitch).toBeCloseTo(states[0].pitch, 10); expect(state.roll).toBeCloseTo(states[0].roll, 10)
      expect(state.phase).toBeCloseTo(states[0].phase, 10); expect(state.rotorSpeed).toBeCloseTo(states[0].rotorSpeed, 10)
    }
  })
  it('freezes every visual timer and transform during pause and resumes without catch-up', () => {
    const mission = active(), state = createDroneAnimation(mission)
    advanceDroneAnimation(state, { ...mission, scans: 1 }, moving, 0, false, false, .1)
    const paused = { ...state }
    advanceDroneAnimation(state, { ...mission, status: 'paused' }, moving, 1, true, false, 60)
    expect(state).toEqual(paused)
    advanceDroneAnimation(state, { ...mission, scans: 1 }, still, 0, false, false, .016)
    expect(state.scanRemaining).toBeCloseTo(1.384)
  })
  it('reduced motion removes tilt, rotation and blur, not truthful steady feedback', () => {
    const mission = active(), state = createDroneAnimation(mission), drone = model()
    advanceDroneAnimation(state, mission, moving, 0, true, false, .1)
    const phase = state.phase
    advanceDroneAnimation(state, { ...mission, battery: 20 }, moving, 0, true, true, .1); drone.apply(state)
    expect(state).toMatchObject({ pitch: 0, roll: 0, phase, rotorSpeed: 0, signal: 'low-battery' })
    expect(drone.rotors.every(({ blur }) => !blur.visible)).toBe(true)
  })
  it('uses real scan and successful-deployment counters, including retrieval/redeploy', () => {
    startMission(terrainHeight)
    const state = createDroneAnimation(getMission()), p = { x: -5, y: terrainHeight(-5, 4) + 2, z: 4 }
    scanVillage(p, terrainHeight)
    advanceDroneAnimation(state, getMission(), still, 0, false, false, .02)
    expect(state.signal).toBe('scan')
    expect(deployRelay(p, terrainHeight).ok).toBe(true)
    advanceDroneAnimation(state, getMission(), still, 0, false, false, .02)
    expect(state.signal).toBe('relay'); expect(state.relayRemaining).toBe(2)
    deployRelay(p, terrainHeight) // rejected duplicate must not extend the lamp
    advanceDroneAnimation(state, getMission(), still, 0, false, false, .1)
    expect(state.relayRemaining).toBeCloseTo(1.9)
    expect(retrieveRelay(p, terrainHeight).ok).toBe(true)
    advanceDroneAnimation(state, getMission(), still, 0, false, false, .1)
    expect(state.relayRemaining).toBeCloseTo(1.8) // recovery alone is not deployment
    expect(deployRelay(p, terrainHeight).ok).toBe(true)
    advanceDroneAnimation(state, getMission(), still, 0, false, false, .02)
    expect(state.relayRemaining).toBe(2)
  })
  it('expires acknowledgements in active time and prioritises the HUD low-battery threshold', () => {
    const mission = active(), state = createDroneAnimation(mission), scanned = { ...mission, scans: 1 }
    advanceDroneAnimation(state, scanned, still, 0, false, false, .02)
    for (let i = 0; i < 20; i++) advanceDroneAnimation(state, scanned, still, 0, false, false, .1)
    expect(state.signal).toBe('normal')
    advanceDroneAnimation(state, { ...scanned, totalDeployments: 1, battery: 25 }, still, 0, false, false, .02)
    expect(state.signal).toBe('low-battery')
  })
  it('handles ready, completion and failure without fabricated battery telemetry', () => {
    const mission = active(), state = createDroneAnimation(mission)
    for (const status of ['ready', 'completed', 'failed'] as const) {
      advanceDroneAnimation(state, { ...mission, status }, moving, 0, true, false, .1)
      expect(state.rotorSpeed).toBe(0); expect(state.signal).toBe(status === 'completed' ? 'complete' : 'off')
    }
    advanceDroneAnimation(state, { ...mission, status: 'failed', battery: 0 }, still, 0, false, false, .1)
    expect(state.signal).toBe('low-battery')
  })
  it('restart resets visual counters and phases without replaying old events', () => {
    startMission(terrainHeight); scanVillage({ x: 0, y: 2, z: 0 }, terrainHeight)
    const old = createDroneAnimation(getMission())
    advanceDroneAnimation(old, getMission(), moving, 0, true, false, .1)
    restartMission(); startMission(terrainHeight)
    const fresh = createDroneAnimation(getMission())
    expect(fresh.phase).toBe(0); expect(fresh.scans).toBe(0); expect(fresh.scanRemaining).toBe(0)
  })
  it('never mutates mission, velocity, or battery while animating', () => {
    startMission(terrainHeight); tickMission(.1, 10, false)
    const before = JSON.stringify(getMission()), mission = Object.freeze({ ...getMission() }), state = createDroneAnimation(mission)
    for (let i = 0; i < 500; i++) advanceDroneAnimation(state, mission, moving, .7, true, false, .02)
    expect(JSON.stringify(getMission())).toBe(before); expect(moving).toEqual({ x: 8, y: 0, z: -10 })
  })
  it('bounds long/invalid animation deltas', () => {
    const mission = active(), a = createDroneAnimation(mission), b = createDroneAnimation(mission)
    advanceDroneAnimation(a, mission, moving, 0, false, false, 10)
    advanceDroneAnimation(b, mission, moving, 0, false, false, .1)
    expect(a).toEqual(b)
    for (const dt of [NaN, Infinity, -10]) advanceDroneAnimation(a, mission, moving, 0, false, false, dt)
    expect(a).toEqual(b)
  })
})

describe('SZ-04B deterministic procedural airframe and gameplay isolation', () => {
  it('has deterministic finite geometry, exact palette and bounded resource complexity', () => {
    const a = model(), b = model()
    expect(DRONE_PALETTE).toEqual({ obsidian: '#101B19', forest: '#29483C', graphite: '#26312F', titanium: '#899895', turquoise: '#62D9C5', amber: '#E7B96B' })
    expect(a.geometries.length).toBe(10)
    a.geometries.forEach((geometry, i) => {
      const positions = geometry.getAttribute('position').array
      expect(Array.from(positions).every(Number.isFinite)).toBe(true)
      expect(positions).toEqual(b.geometries[i].getAttribute('position').array)
    })
    let meshes = 0, triangles = 0, casters = 0
    a.root.traverse(object => {
      if (object instanceof THREE.Mesh) {
        meshes++; triangles += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3
        if (object.castShadow) casters++
      }
    })
    expect(meshes).toBe(16); expect(casters).toBe(3); expect(triangles).toBeLessThan(10000)
    console.log('SZ04B_MODEL_COUNTS', { meshes, triangles, casters, geometries: a.geometries.length, scope: 'CPU geometry/mesh counts, not measured GPU draw calls or FPS' })
  })
  it('has blade pairs with opposite diagonal rotation directions and shared resources', () => {
    const drone = model(), state = createDroneAnimation(active())
    state.phase = 1; state.rotorSpeed = 142; drone.apply(state)
    expect(ROTORS.map(rotor => rotor.direction)).toEqual([1, -1, -1, 1])
    drone.rotors.forEach(({ rotor, blur }, i) => {
      expect(rotor.geometry).toBe(drone.rotors[0].rotor.geometry)
      expect(rotor.rotation.y).toBe(ROTORS[i].direction + ROTORS[i].phase)
      expect(blur.geometry).toBe(drone.rotors[0].blur.geometry); expect(blur.visible).toBe(true)
    })
    const bounds = new THREE.Box3().setFromBufferAttribute(drone.rotors[0].rotor.geometry.getAttribute('position') as THREE.BufferAttribute)
    expect(bounds.min.x).toBeCloseTo(-.52); expect(bounds.max.x).toBeCloseTo(.52)
    expect(bounds.max.z - bounds.min.z).toBeLessThan(.15) // blades, not opaque disks
  })
  it('isolates all banking below the gameplay parent, without cameras or light leakage', () => {
    const drone = model(), parent = new THREE.Group(), state = createDroneAnimation(active())
    parent.position.set(12, 8, -21); parent.rotation.y = 1.2; parent.add(drone.root); parent.updateMatrixWorld(true)
    const matrix = parent.matrixWorld.clone(), rootMatrix = drone.root.matrixWorld.clone()
    advanceDroneAnimation(state, active(), moving, 1.2, true, false, .1); drone.apply(state); parent.updateMatrixWorld(true)
    expect(parent.matrixWorld.equals(matrix)).toBe(true); expect(drone.root.matrixWorld.equals(rootMatrix)).toBe(true)
    expect(drone.tilt.rotation.x).not.toBe(0)
    drone.root.traverse(object => { expect(object instanceof THREE.Camera || object instanceof THREE.Light).toBe(false) })
  })
  it('keeps every component capture-excluded by ancestry in both capture modes', () => {
    const drone = model()
    drone.root.traverse(object => {
      let excluded = false
      for (let current: THREE.Object3D | null = object; current; current = current.parent) excluded ||= current.userData.auraCaptureExclude === true
      expect(excluded).toBe(true); expect(object.userData.auraBuilding).toBeUndefined(); expect(object.userData.auraOccluder).toBeUndefined()
    })
    // The existing CaptureBridge traversals hide this root, including its shadow casters.
    drone.root.traverse(object => { if (object.userData.auraCaptureExclude) object.visible = false })
    let renderedMeshes = 0
    drone.root.traverseVisible(object => { if (object instanceof THREE.Mesh) renderedMeshes++ })
    expect(renderedMeshes).toBe(0)
  })
  it('fits the accepted rotor envelope, with landing clearance at maximum banking', () => {
    const drone = model(), state = createDroneAnimation(active())
    let bounds = new THREE.Box3().setFromObject(drone.root)
    expect(bounds.min.x).toBeGreaterThanOrEqual(-1.71); expect(bounds.max.x).toBeLessThanOrEqual(1.71)
    expect(bounds.min.z).toBeGreaterThanOrEqual(-1.43); expect(bounds.max.z).toBeLessThanOrEqual(1.43)
    for (const pitch of [-.1512, .1512]) for (const roll of [-.1728, .1728]) {
      state.pitch = pitch; state.roll = roll; drone.apply(state)
      bounds = new THREE.Box3().setFromObject(drone.root, true)
      expect(bounds.min.y + 1.1).toBeGreaterThan(.15)
    }
  })
  it('bounds screen occupancy using the unchanged chase offset/FOV at common viewports', () => {
    const drone = model(), state = createDroneAnimation(active())
    state.pitch = -.1512; state.roll = -.1728; drone.apply(state)
    drone.root.updateMatrixWorld(true)
    for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080]]) {
      const camera = new THREE.PerspectiveCamera(52, width / height, .1, 1000)
      camera.position.set(0, 5.2, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true)
      const projected = new THREE.Box3()
      drone.root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        const vertices = object.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < vertices.count; i++) projected.expandByPoint(new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(object.matrixWorld).project(camera))
      })
      expect((projected.max.x - projected.min.x) / 2).toBeLessThan(.23)
      expect((projected.max.y - projected.min.y) / 2).toBeLessThan(.29)
    }
  })
  it('retains controller, chase camera and both capture-exclusion integration contracts', () => {
    const source = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
    expect(source).toContain('velocity.current.lerp(targetVelocity, 1 - Math.exp(-2.6 * dt)); position.current.addScaledVector(velocity.current, dt)')
    expect(source).toContain('group.current.rotation.set(0, yaw.current, 0)')
    expect(source).toContain('new THREE.Vector3(0, 5.2, 10).applyAxisAngle(upAxis, yaw.current)')
    expect(source).toContain('camera.lookAt(position.current)')
    expect(source.match(/if \(object.userData.auraCaptureExclude\) \{ excluded.push/g)).toHaveLength(2)
    expect(source).toContain('deployRelay(drone.current, heightAt)')
    expect(source).toContain('<primitive object={model.root} dispose={null} />')
  })
  it('explicitly disposes every shared resource once per model teardown', () => {
    const drone = createDroneModel(), geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>()
    drone.root.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); materials.add(object.material as THREE.Material) } })
    let disposedGeometries = 0, disposedMaterials = 0
    geometries.forEach(geometry => geometry.addEventListener('dispose', () => disposedGeometries++))
    materials.forEach(material => material.addEventListener('dispose', () => disposedMaterials++))
    drone.dispose()
    expect(disposedGeometries).toBe(geometries.size); expect(disposedMaterials).toBe(materials.size)
  })
})
