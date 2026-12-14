import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from 'react'
import * as THREE from 'three'
import { deployRelay, FLIGHT, getAvailableBattery, getMission, launchPosition, liveRelayPlacementReason, MISSION, missionSnapshot, networkNodes, retrieveRelay, scanVillage, terrainHeight, tickMission, useMission, type Vec3 } from './mission'
import { WORLD } from './world'
import { getIntelligence, type IntelligenceResult } from './intelligence'
import { formatYoloBox, generateDatasetPlan, projectBoundingBox, retryPose, type NormalizedBox, type PlannedFrame, type Pose } from './vision-dataset'
import { ANNOTATION_POLICY, collectTrainingAnnotations, type TrainingAnnotations } from './vision-annotations'
import { createDatasetZip, type DatasetArchiveFrame, type DatasetManifest, type DatasetManifestFrame } from './vision-export'
import { AuraScanGate, checkAuraHealth, requestAuraDetection, type AuraScanState } from './aura-inference'
import { HOSTED_VISION_NOTICE, resolveRuntime } from './runtime'
import { Hud } from './ui/Hud'
import { DispatchLog } from './ui/dispatch'
import { deriveGuidance } from './ui/guidance'
import { advanceOnboarding, beginOnboarding, saveOnboarding, shouldOfferOnboarding, type Onboarding } from './ui/onboarding'
import { NavigationWaypoint } from './ui/NavigationWaypoint'
import { visibleNetwork, type DroneTelemetry } from './ui/tactical'
import { ScreenController } from './ui/screen-controller'
import { focusScreenEntry, keyboardYawDelta, screenKeyAction, suppressRepeatedActivation } from './ui/screen-input'
import { DEFAULT_PREFERENCES, readPreferences, savePreferences, type Preferences } from './ui/preferences'
import { MainMenu } from './ui/MainMenu'
import { MissionBriefing } from './ui/MissionBriefing'
import { PauseMenu } from './ui/PauseMenu'
import { SettingsPanel } from './ui/SettingsPanel'
import { MissionResults } from './ui/MissionResults'
import { AbandonConfirmation, ControlsPanel, Modal } from './ui/ScreenPrimitives'
import { EnvironmentAssetBoundary, EnvironmentAssets, EnvironmentFallback, ENVIRONMENT_REVIEW_POSES, LifelineScenery } from './environment/Environment'
import { backdropHeight, WORLD_LIGHTING } from './environment/atmosphere'
import { WorldAtmosphere, useReducedMotion, type SuspendWeather } from './environment/WorldAtmosphere'
import { BaseDetails, SettlementDetails, useHouseFinish } from './environment/SettlementDetails'
import { housePlan } from './environment/settlement'
import { createDroneModel } from './drone/model'
import { advanceDroneAnimation, createDroneAnimation } from './drone/animation'
import { advanceFlightClock } from './drone/flight'
import ForestAmbiencePlayer from './ForestAmbiencePlayer'
import UIButtonAudioPlayer from './UIButtonAudioPlayer'
import RainAmbiencePlayer from './RainAmbiencePlayer'
import DronePropellerPlayer, { createDroneFlightState, resetDroneFlightState, updateDroneFlightState, type DroneFlightState } from './DronePropellerPlayer'
import { ambienceActive, gameplayAudioActive, missionEndCue, scanSoundDue } from './audio-cues'
import './aura-vision.css'
import './ui/screens.css'

const heightAt = terrainHeight
const v3 = (p: THREE.Vector3): Vec3 => ({ x: p.x, y: p.y, z: p.z })
const launch = launchPosition()
const markerHeights = MISSION.villages.map((_, index) => 2.58 + housePlan(index).wallLift)
const upAxis = new THREE.Vector3(0, 1, 0)
const SCAN_SOUND_SRC = '/assets/audio/gameplay/scan.mp3'
const RELAY_PLACED_SOUND_SRC = '/assets/audio/gameplay/relayplacing.mp3'
const RELAY_RETRIEVAL_SOUND_SRC = '/assets/audio/gameplay/relay_retrieval.mp3'
const MISSION_SUCCESS_SOUND_SRC = '/assets/audio/music/mission_success.mp3'
const MISSION_FAILURE_SOUND_SRC = '/assets/audio/gameplay/mission_fail.mp3'

/** One-shots never overlap themselves; failures are swallowed so audio cannot block input. */
function playOneShot(audio: HTMLAudioElement | null, skipIfPlaying = false) {
  if (!audio) return
  try {
    if (skipIfPlaying && !audio.paused) return
    audio.currentTime = 0
    void audio.play()?.catch(() => undefined)
  } catch { /* Audio is best-effort. */ }
}

type BrowserWritable = { write(data: Blob | string): Promise<void>; close(): Promise<void> }
type BrowserFile = { createWritable(): Promise<BrowserWritable>; getFile(): Promise<File> }
type BrowserDirectory = { getDirectoryHandle(name: string, options: { create: boolean }): Promise<BrowserDirectory>; getFileHandle(name: string, options: { create: boolean }): Promise<BrowserFile> }
async function writeDatasetFile(directory: BrowserDirectory, name: string, data: Blob | string) {
  const file = await directory.getFileHandle(name, { create: true }), writer = await file.createWritable()
  try { await writer.write(data) } finally { await writer.close() }
}
async function readDatasetFile(directory: BrowserDirectory, path: string) {
  const parts = path.split('/'), filename = parts.pop()
  if (!filename || parts.some(part => !part || part === '.' || part === '..')) throw new Error(`Invalid dataset path: ${path}`)
  let current = directory
  for (const part of parts) current = await current.getDirectoryHandle(part, { create: false })
  return current.getFileHandle(filename, { create: false }).then(handle => handle.getFile())
}
function downloadDatasetZip(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), link = document.createElement('a')
  link.href = url; link.download = filename; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 3000)
}

type ReviewPose = { name: string; position: [number, number, number]; target: [number, number, number]; fov: number; yaw: number; distance: number; height: number }
type ReviewCameraControl = { pose: ReviewPose | null }
function Drone({ keys, onPosition, onTelemetry, resetToken, livePosition, flightState, reducedMotion, reviewCamera, sceneReady }: { keys: Set<string>; onPosition: (p: Vec3) => void; onTelemetry: (telemetry: DroneTelemetry) => void; resetToken: number; livePosition: MutableRefObject<Vec3>; flightState: MutableRefObject<DroneFlightState>; reducedMotion: boolean; reviewCamera: MutableRefObject<ReviewCameraControl>; sceneReady: MutableRefObject<boolean> }) {
  const group = useRef<THREE.Group>(null), position = useRef(new THREE.Vector3(launch.x, launch.y, launch.z)), velocity = useRef(new THREE.Vector3()), yaw = useRef(0), cameraPos = useRef(new THREE.Vector3()), lastReset = useRef(-1), elapsed = useRef(0), lastPublish = useRef(0)
  const remainder = useRef(0), targetVelocity = useMemo(() => new THREE.Vector3(), [])
  const lastPlacementReason = useRef<string | null>(null)
  const model = useMemo(createDroneModel, []), animation = useRef(createDroneAnimation(getMission()))
  useEffect(() => () => model.dispose(), [model])
  useFrame(({ camera }, delta) => {
    if (!group.current) return
    const inactive = getMission().status !== 'active'
    if (lastReset.current !== resetToken) { resetDroneFlightState(flightState.current); lastReset.current = resetToken; position.current.set(launch.x, launch.y, launch.z); velocity.current.set(0, 0, 0); remainder.current = 0; elapsed.current = 0; lastPublish.current = 0; yaw.current = 0; cameraPos.current.copy(position.current).add(new THREE.Vector3(0, 5.2, 10)); animation.current = createDroneAnimation(getMission()); group.current.position.copy(position.current); group.current.rotation.set(0, 0, 0) }
    else if (inactive) resetDroneFlightState(flightState.current)
    if (!sceneReady.current) return
    if (import.meta.env.DEV && reviewCamera.current.pose) { const pose = reviewCamera.current.pose; camera.position.set(...pose.position); camera.lookAt(...pose.target); if (camera instanceof THREE.PerspectiveCamera) { camera.fov = pose.fov; camera.updateProjectionMatrix() } return }
    if (inactive) { advanceDroneAnimation(animation.current, getMission(), velocity.current, yaw.current, false, reducedMotion, delta); model.apply(animation.current); return }
    const f = Number(keys.has('w')) - Number(keys.has('s')), side = Number(keys.has('d')) - Number(keys.has('a')), vertical = Number(keys.has(' ')) - Number(keys.has('control'))
    const boost = keys.has('shift') && (f !== 0 || side !== 0 || vertical !== 0)
    remainder.current = advanceFlightClock(remainder.current, delta, dt => {
      yaw.current += keyboardYawDelta(keys, dt)
      targetVelocity.set(side * FLIGHT.sidewaysSpeed, vertical * FLIGHT.verticalSpeed, -f * FLIGHT.forwardSpeed).multiplyScalar(boost ? FLIGHT.boostMultiplier : 1).applyAxisAngle(upAxis, yaw.current)
      velocity.current.lerp(targetVelocity, 1 - Math.exp(-2.6 * dt)); position.current.addScaledVector(velocity.current, dt)
      position.current.x = THREE.MathUtils.clamp(position.current.x, -WORLD.bounds, WORLD.bounds)
      position.current.z = THREE.MathUtils.clamp(position.current.z, -WORLD.bounds, WORLD.bounds)
      const ground = heightAt(position.current.x, position.current.z); position.current.y = THREE.MathUtils.clamp(position.current.y, ground + 1.1, ground + 48)
      elapsed.current += dt
      tickMission(dt, velocity.current.length(), boost)
      return getMission().status === 'active'
    })
    // The propeller reads this ref per animation frame. Publish once per rendered
    // frame from the settled fixed-step velocity, and clear it when the run ends.
    if (getMission().status === 'active') updateDroneFlightState(flightState.current, velocity.current, yaw.current, boost, true)
    else resetDroneFlightState(flightState.current)
    livePosition.current = v3(position.current)
    const placementReason = liveRelayPlacementReason(livePosition.current, heightAt)
    // Keep telemetry throttled during ordinary flight. Publish a rule
    // boundary immediately so the preview cannot lag a rejected action.
    if (placementReason !== lastPlacementReason.current || elapsed.current - lastPublish.current > .12) {
      lastPlacementReason.current = placementReason
      onPosition(livePosition.current)
      onTelemetry({ speed: velocity.current.length(), yaw: yaw.current, boost })
      lastPublish.current = elapsed.current
    }
    const dt = Math.min(delta, .04)
    // Authoritative translation/yaw stay outside the visual banking hierarchy.
    group.current.position.copy(position.current); group.current.rotation.set(0, yaw.current, 0)
    advanceDroneAnimation(animation.current, getMission(), velocity.current, yaw.current, boost, reducedMotion, dt); model.apply(animation.current)
    const desired = position.current.clone().add(new THREE.Vector3(0, 5.2, 10).applyAxisAngle(upAxis, yaw.current))
    desired.y = Math.max(desired.y, backdropHeight(desired.x, desired.z) + 1.1)
    cameraPos.current.lerp(desired, 1 - Math.exp(-2.1 * dt))
    cameraPos.current.y = Math.max(cameraPos.current.y, backdropHeight(cameraPos.current.x, cameraPos.current.z) + 1.1)
    camera.position.copy(cameraPos.current); camera.lookAt(position.current)
  })
  return <group ref={group} userData={{ auraCaptureExclude: true }}><primitive object={model.root} dispose={null} /></group>
}
function Nodes({ reducedMotion, paused, resetToken }: { reducedMotion: boolean; paused: boolean; resetToken: number }) {
  const mission = useMission()
  const finish = useHouseFinish()
  const links = visibleNetwork(mission).links
  const antennas = links.length ? networkNodes(mission.relays, terrainHeight, mission.villages) : []
  return <>
    <BaseDetails />
    <group position={[MISSION.base.position.x, heightAt(MISSION.base.position.x, MISSION.base.position.z), MISSION.base.position.z]} userData={{ auraCaptureExclude: true }}><mesh position={[0, 1, 0]}><cylinderGeometry args={[.18, .25, 2, 8]} /><meshStandardMaterial color="#e2c17d" /></mesh><pointLight position={[0, 2, 0]} color="#e2c17d" intensity={1.5} distance={8} /></group>
    {mission.villages.map((v, index) => <group key={v.id} position={[v.position.x, heightAt(v.position.x, v.position.z), v.position.z]}>
      <SettlementDetails index={index} finish={finish} />
      {v.discovered && <group userData={{ auraCaptureExclude: true }}><mesh position={[0, markerHeights[index] + 2.1, 0]}><sphereGeometry args={[.55, 12, 8]} /><meshBasicMaterial color={v.connected ? '#a8e0bb' : '#e8c77e'} /></mesh><pointLight position={[0, markerHeights[index] + 2, 0]} color="#e8c77e" intensity={1.8} distance={8} /></group>}
    </group>)}
    {mission.relays.map(r => <group key={r.id} position={[r.position.x, r.position.y, r.position.z]} userData={{ auraCaptureExclude: true }}><mesh position={[0, .8, 0]}><cylinderGeometry args={[.2, .3, 1.6, 8]} /><meshStandardMaterial color="#b3c5b1" metalness={.4} /></mesh><mesh position={[0, 1.8, 0]}><sphereGeometry args={[.24, 10, 8]} /><meshBasicMaterial color={mission.reachable.includes(r.id) ? '#8dd6b1' : '#e8c77e'} /></mesh></group>)}
    {links.map(({ from, to }) => {
      const a = antennas.find(n => n.id === from)?.position, b = antennas.find(n => n.id === to)?.position
      return a && b ? <LinkLine key={`${from}-${to}`} a={a} b={b} /> : null
    })}
    <LifelineScenery grain={finish.walls.map} reducedMotion={reducedMotion} paused={paused} resetToken={resetToken} />
  </>
}
function LinkLine({ a, b }: { a: Vec3; b: Vec3 }) {
  const points = useMemo(() => new Float32Array([a.x, a.y, a.z, b.x, b.y, b.z]), [a.x, a.y, a.z, b.x, b.y, b.z])
  return <group userData={{ auraCaptureExclude: true }}><line><bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} count={2} itemSize={3} /></bufferGeometry><lineBasicMaterial color="#a8e0bb" transparent opacity={.5} /></line></group>
}
const World = memo(function World({ keys, resetToken, onPosition, onTelemetry, livePosition, flightState, preferences, paused, suspendWeather, stormIntensity, reviewCamera, onEnvironmentReady, sceneReady }: { keys: Set<string>; resetToken: number; onPosition: (p: Vec3) => void; onTelemetry: (telemetry: DroneTelemetry) => void; livePosition: MutableRefObject<Vec3>; flightState: MutableRefObject<DroneFlightState>; preferences: Preferences; paused: boolean; suspendWeather: MutableRefObject<SuspendWeather | null>; stormIntensity: MutableRefObject<number>; reviewCamera: MutableRefObject<ReviewCameraControl>; onEnvironmentReady: () => void; sceneReady: MutableRefObject<boolean> }) {
  const reducedMotion = useReducedMotion(preferences.reducedMotion)
  return <>
    <color attach="background" args={[WORLD_LIGHTING.background]} />
    <EnvironmentAssetBoundary fallback={<EnvironmentFallback onReady={onEnvironmentReady} />}>
      <Suspense fallback={null}><EnvironmentAssets reducedMotion={preferences.reducedMotion} onReady={onEnvironmentReady} /></Suspense>
    </EnvironmentAssetBoundary>
    <Drone keys={keys} resetToken={resetToken} onPosition={onPosition} onTelemetry={onTelemetry} livePosition={livePosition} flightState={flightState} reducedMotion={preferences.reducedMotion} reviewCamera={reviewCamera} sceneReady={sceneReady} />
    <Nodes reducedMotion={reducedMotion} paused={paused} resetToken={resetToken} />
    <WorldAtmosphere resetToken={resetToken} paused={paused} sceneReady={sceneReady} quality={preferences.weatherQuality} reducedMotion={reducedMotion} suspendWeather={suspendWeather} stormIntensity={stormIntensity} />
  </>
})

type SceneLighting = PlannedFrame['scene']
type VisibleBuilding = { box: NormalizedBox; visibleSamples: number; totalSamples: number }
type CapturedFrame = { blob: Blob; buildings: VisibleBuilding[]; training?: TrainingAnnotations }
type CaptureApi = {
  render: (pose: Pose, width: number, height: number, lighting: SceneLighting, trainingAnnotations?: boolean) => Promise<CapturedFrame>
  captureLive: () => Promise<Blob>
  measure: () => Promise<RenderMeasurement>
  rendererInfo: () => { calls: number; triangles: number; textures: number; geometries: number }
  cameraInfo: () => { position: [number, number, number]; target: [number, number, number]; fov: number; width: number; height: number; dpr: number }
}
type RenderMeasurement = { warmupSeconds: 5; sampleSeconds: 15; frames: number; averageFps: number; medianFrameTimeMs: number; p95FrameTimeMs: number; drawCalls: number; renderedTriangles: number; textures: number; geometries: number; canvasResolution: { width: number; height: number }; dpr: number; browserUserAgent: string; frameIntervalNote: string }

async function pixelsToPngBlob(pixels: Uint8Array, width: number, height: number) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not allocate image canvas')
  const image = context.createImageData(width, height), rowSize = width * 4
  for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * rowSize, (height - y) * rowSize), y * rowSize)
  context.putImageData(image, 0, 0)
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Browser could not encode the captured PNG')), 'image/png'))
}

function ownerBuilding(object: THREE.Object3D) {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) if (current.userData.auraBuilding) return current
  return null
}

function sampleVisibility(camera: THREE.Camera, building: THREE.Object3D, occluders: THREE.Object3D[]) {
  const candidates: THREE.Vector3[] = []
  building.traverse(object => {
    const mesh = object as THREE.Mesh, positions = mesh.geometry?.getAttribute?.('position') as THREE.BufferAttribute | undefined
    if (!mesh.isMesh || !positions?.count) return
    const stride = Math.max(1, Math.ceil(positions.count / 24))
    for (let i = 0; i < positions.count; i += stride) candidates.push(new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld))
  })
  const samples = candidates.filter(point => { const projected = point.clone().project(camera); return projected.z >= -1 && projected.z <= 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 })
  const raycaster = new THREE.Raycaster(), origin = camera.getWorldPosition(new THREE.Vector3())
  let visibleSamples = 0
  for (const point of samples) {
    const direction = point.clone().sub(origin), distance = direction.length()
    if (distance <= 0) continue
    raycaster.set(origin, direction.normalize()); raycaster.near = 0; raycaster.far = distance + .02
    let terrainBlocked = false
    const steps = Math.ceil(distance / 2)
    for (let step = 1; step < steps; step++) {
      const t = step / steps, x = origin.x + direction.x * distance * t, z = origin.z + direction.z * distance * t, y = origin.y + direction.y * distance * t
      if (Math.abs(x) <= WORLD.terrainHalfSize && Math.abs(z) <= WORLD.terrainHalfSize && terrainHeight(x, z) + .2 > y) { terrainBlocked = true; break }
    }
    if (terrainBlocked) continue
    const nearest = raycaster.intersectObjects(occluders, true).find(hit => {
      for (let current: THREE.Object3D | null = hit.object; current; current = current.parent) if (!current.visible) return false
      return true
    })
    if (nearest && ownerBuilding(nearest.object) === building) visibleSamples++
  }
  return { visibleSamples, totalSamples: samples.length }
}

function CaptureBridge({ onReady, awaitSceneAssets, suspendWeather }: { onReady: (api: CaptureApi) => void; awaitSceneAssets: () => Promise<void>; suspendWeather: MutableRefObject<SuspendWeather | null> }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    onReady({
      rendererInfo: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries }),
      cameraInfo: () => {
        const direction = camera.getWorldDirection(new THREE.Vector3()), target = camera.position.clone().add(direction)
        return { position: camera.position.toArray() as [number, number, number], target: target.toArray() as [number, number, number], fov: camera instanceof THREE.PerspectiveCamera ? camera.fov : 0, width: gl.domElement.width, height: gl.domElement.height, dpr: window.devicePixelRatio }
      },
      measure: async () => {
        await awaitSceneAssets()
        const frameTimes: number[] = [], totals = { calls: 0, triangles: 0, textures: 0, geometries: 0 }
        let phase: 'warmup' | 'sample' = 'warmup', started = performance.now(), previous: number | null = null, frames = 0
        await new Promise<void>(resolve => {
          const poll = () => {
            const now = performance.now(), elapsed = now - started
            if (phase === 'warmup' && elapsed >= 5000) { phase = 'sample'; started = now; previous = now }
            else if (phase === 'sample' && elapsed >= 15000) { resolve(); return }
            else if (phase === 'sample') {
              const dt = previous === null ? 0 : now - previous
              if (dt > 0) { frameTimes.push(dt); frames++ }
              totals.calls = gl.info.render.calls; totals.triangles = gl.info.render.triangles
              totals.textures = gl.info.memory.textures; totals.geometries = gl.info.memory.geometries
            }
            previous = now
            requestAnimationFrame(poll)
          }
          requestAnimationFrame(poll)
        })
        const sorted = [...frameTimes].sort((a, b) => a - b), percentile = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] ?? 0
        return { warmupSeconds: 5, sampleSeconds: 15, frames, averageFps: frameTimes.length ? 1000 / (frameTimes.reduce((sum, value) => sum + value, 0) / frameTimes.length) : 0, medianFrameTimeMs: percentile(.5), p95FrameTimeMs: percentile(.95), drawCalls: totals.calls, renderedTriangles: totals.triangles, textures: totals.textures, geometries: totals.geometries, canvasResolution: { width: gl.domElement.width, height: gl.domElement.height }, dpr: window.devicePixelRatio, browserUserAgent: navigator.userAgent, frameIntervalNote: 'Browser requestAnimationFrame intervals, not GPU execution time. Renderer counters are the latest completed render counters during the sample.' }
      },
      render: async (pose, width, height, lighting, trainingAnnotations = false) => {
        await awaitSceneAssets()
        const excluded: Array<[THREE.Object3D, boolean]> = [], lights: Array<{ light: THREE.Light; intensity: number; position?: THREE.Vector3 }> = []
        const previousTarget = gl.getRenderTarget(), target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, stencilBuffer: false })
        target.texture.colorSpace = gl.outputColorSpace
        let pixels: Uint8Array, buildings: VisibleBuilding[], training: TrainingAnnotations | undefined
        const restoreWeather = suspendWeather.current?.()
        try {
          scene.traverse(object => {
            if (object.userData.auraCaptureExclude) { excluded.push([object, object.visible]); object.visible = false }
            if (object instanceof THREE.AmbientLight) { lights.push({ light: object, intensity: object.intensity }); object.intensity = lighting.ambient }
            if (object instanceof THREE.DirectionalLight) { lights.push({ light: object, intensity: object.intensity, position: object.position.clone() }); object.intensity = lighting.directional; object.position.set(...lighting.direction) }
          })
          const occluders: THREE.Object3D[] = []
          scene.traverse(object => { if (object.userData.auraOccluder || object.userData.auraBuilding) occluders.push(object) })
          const reconCamera = camera.clone()
          if (!(reconCamera instanceof THREE.PerspectiveCamera)) throw new Error('Recon capture requires a perspective camera')
          reconCamera.aspect = width / height; reconCamera.fov = pose.fov; reconCamera.updateProjectionMatrix()
          reconCamera.position.set(...pose.position); reconCamera.lookAt(...pose.target); reconCamera.updateMatrixWorld(true)
          scene.updateMatrixWorld(true)
          gl.setRenderTarget(target); gl.render(scene, reconCamera)
          pixels = new Uint8Array(width * height * 4); gl.readRenderTargetPixels(target, 0, 0, width, height, pixels)
          // Opt-in training contract. Historical `buildings` and gameplay scans
          // retain their original bounds/visibility contract below.
          if (trainingAnnotations) training = collectTrainingAnnotations(scene, reconCamera, width, height)
          buildings = []
          scene.traverse(object => {
            if (!object.userData.auraBuilding) return
            const bounds = new THREE.Box3().setFromObject(object), box = projectBoundingBox(bounds, reconCamera, width, height)
            if (!box) return
            const visibility = sampleVisibility(reconCamera, object, occluders)
            if (visibility.visibleSamples > 0) buildings.push({ box, ...visibility })
          })
        } finally {
          try { gl.setRenderTarget(previousTarget) } finally {
            target.dispose()
            lights.forEach(({ light, intensity, position }) => { light.intensity = intensity; if (position) light.position.copy(position) })
            excluded.forEach(([object, visible]) => { object.visible = visible })
            restoreWeather?.()
            gl.render(scene, camera)
          }
        }
        const blob = await pixelsToPngBlob(pixels!, width, height)
        return { blob, buildings: buildings!, ...(training ? { training } : {}) }
      },
      captureLive: async () => {
        await awaitSceneAssets()
        const width = gl.domElement.width, height = gl.domElement.height
        if (!width || !height) throw new Error('Renderer canvas has no drawable size yet')
        const excluded: Array<[THREE.Object3D, boolean]> = []
        const previousTarget = gl.getRenderTarget(), target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, stencilBuffer: false })
        target.texture.colorSpace = gl.outputColorSpace
        let pixels: Uint8Array | null = null
        const restoreWeather = suspendWeather.current?.()
        try {
          scene.traverse(object => {
            if (object.userData.auraCaptureExclude) { excluded.push([object, object.visible]); object.visible = false }
          })
          scene.updateMatrixWorld(true)
          gl.setRenderTarget(target); gl.render(scene, camera)
          pixels = new Uint8Array(width * height * 4); gl.readRenderTargetPixels(target, 0, 0, width, height, pixels)
        } finally {
          try { gl.setRenderTarget(previousTarget) } finally {
            target.dispose()
            excluded.forEach(([object, visible]) => { object.visible = visible })
            restoreWeather?.()
            gl.render(scene, camera)
          }
        }
        return pixelsToPngBlob(pixels!, width, height)
      }
    })
  }, [camera, gl, onReady, scene, awaitSceneAssets, suspendWeather])
  return null
}

type LiveCategory = 'negative' | 'single' | 'multiple' | 'challenging'
const liveCategories: Array<{ id: LiveCategory; label: string }> = [
  { id: 'negative', label: 'No building' },
  { id: 'single', label: 'Single building' },
  { id: 'multiple', label: 'Multiple buildings' },
  { id: 'challenging', label: 'Challenging' },
]

function LiveFeasibilityPanel({ capture, ready }: { capture: MutableRefObject<CaptureApi | null>; ready: boolean }) {
  const [category, setCategory] = useState<LiveCategory>('negative')
  const [counts, setCounts] = useState<Record<LiveCategory, number>>({ negative: 0, single: 0, multiple: 0, challenging: 0 })
  const [status, setStatus] = useState('Select the ignored live-feasibility folder, then capture the live gameplay camera.')
  const [busy, setBusy] = useState(false)
  const directory = useRef<BrowserDirectory | null>(null)
  const chooseFolder = async () => {
    const picker = (window as Window & { showDirectoryPicker?: (options: { mode: 'readwrite'; id?: string }) => Promise<BrowserDirectory> }).showDirectoryPicker
    if (!picker) { setStatus('Folder save is unavailable in this browser; captures will download instead.'); return }
    try {
      directory.current = await picker.call(window, { mode: 'readwrite', id: 'signal-zero-live-feasibility' })
      setStatus('Output folder selected. Fly the game camera, then capture.')
    } catch (error) {
      if ((error as DOMException).name !== 'AbortError') setStatus(error instanceof Error ? error.message : String(error))
    }
  }
  const captureFrame = async () => {
    if (!capture.current) { setStatus('Renderer is not ready yet.'); return }
    setBusy(true)
    try {
      const blob = await capture.current.captureLive()
      const number = counts[category] + 1, name = `${category}-${String(number).padStart(2, '0')}.png`
      if (directory.current) {
        await writeDatasetFile(directory.current, name, blob)
        setStatus(`Saved ${name} from the live gameplay camera.`)
      } else {
        const url = URL.createObjectURL(blob), link = document.createElement('a')
        link.href = url; link.download = name; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        setStatus(`Downloaded ${name}; move it into the ignored live-feasibility folder.`)
      }
      setCounts({ ...counts, [category]: number })
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)) } finally { setBusy(false) }
  }
  return <aside className="vision-capture">
    <b>AURA VISION · LIVE FEASIBILITY</b>
    <small>Current game camera only; HUD, drone and markers are excluded. Target: 2 frames per category.</small>
    <label>Category <select value={category} disabled={busy} onChange={event => setCategory(event.target.value as LiveCategory)}>{liveCategories.map(item => <option key={item.id} value={item.id}>{item.label} ({counts[item.id]}/2)</option>)}</select></label>
    <button onClick={() => void chooseFolder()}>SELECT OUTPUT FOLDER</button>
    <button disabled={busy || !ready} onClick={() => void captureFrame()}>{busy ? 'CAPTURING…' : 'CAPTURE LIVE FRAME'}</button>
    <small>{status}</small>
  </aside>
}

export default function App() {
  const [runtime] = useState(() => resolveRuntime({ search: window.location.search, hostname: window.location.hostname, configured: import.meta.env.VITE_SIGNAL_ZERO_RUNTIME, development: import.meta.env.DEV }))
  const keys = useRef(new Set<string>()), drone = useRef<Vec3>(launchPosition())
  const scanAudioRef = useRef<HTMLAudioElement>(null), relayPlacedAudioRef = useRef<HTMLAudioElement>(null)
  const relayRetrievalAudioRef = useRef<HTMLAudioElement>(null)
  const stormIntensity = useRef(0), cueUntil = useRef(0)
  const missionSuccessAudioRef = useRef<HTMLAudioElement>(null), missionFailureAudioRef = useRef<HTMLAudioElement>(null)
  const flightState = useRef<DroneFlightState>(createDroneFlightState())
  const mission = useMission(), [position, setPosition] = useState(drone.current), [toast, setToast] = useState(''), [resetToken, setResetToken] = useState(0)
  const previousMissionStatusRef = useRef(mission.status)
  const [telemetry, setTelemetry] = useState<DroneTelemetry>({ speed: 0, yaw: 0, boost: false })
  const [intelligence, setIntelligence] = useState<IntelligenceResult | null>(null)
  const guidance = useMemo(() => {
    if (mission.status !== 'active') return deriveGuidance(mission, position, intelligence)
    // Flight drains accumulate between mission snapshots. Use the same live
    // position and charge as the R key, including during the telemetry interval.
    return deriveGuidance({ ...mission, battery: getAvailableBattery() }, drone.current, intelligence)
  }, [mission, position, intelligence])
  const dispatch = useMemo(() => new DispatchLog(), [resetToken])
  const [transmission, setTransmission] = useState('')
  const [onboardingEnabled, setOnboardingEnabled] = useState(() => { try { return shouldOfferOnboarding(window.localStorage) } catch { return true } })
  const onboardingEnabledRef = useRef(onboardingEnabled)
  const [onboarding, setOnboarding] = useState<Onboarding | null>(null)
  const setOnboardingStatus = useCallback((status: 'active' | 'skipped' | 'completed') => {
    const enabled = status === 'active'; onboardingEnabledRef.current = enabled; setOnboardingEnabled(enabled)
    try { saveOnboarding(window.localStorage, status) } catch { /* Guidance still works without persistent storage. */ }
  }, [])
  const capture = useRef<CaptureApi | null>(null), batchAbort = useRef<AbortController | null>(null), batchRunningRef = useRef(false), previewUrlRef = useRef<string | null>(null), lastZipRef = useRef<Blob | null>(null), lastZipFilenameRef = useRef('signal-zero-aura-dataset.zip')
  const reviewCamera = useRef<ReviewCameraControl>({ pose: null })
  const suspendWeather = useRef<SuspendWeather | null>(null)
  const [cameraHeight, setCameraHeight] = useState(12), [cameraDistance, setCameraDistance] = useState(28), [cameraYaw, setCameraYaw] = useState(0)
  const [datasetCount, setDatasetCount] = useState(100), [datasetResolution, setDatasetResolution] = useState(640), [datasetSeed, setDatasetSeed] = useState(20261211)
  const [captureReady, setCaptureReady] = useState(false), [sceneAssetsReady, setSceneAssetsReady] = useState(false), [batchRunning, setBatchRunning] = useState(false), [batchProgress, setBatchProgress] = useState({ done: 0, total: 100, detail: 'Idle' }), [batchError, setBatchError] = useState('')
  const sceneAssetsReadyRef = useRef(false), sceneAssetWaiters = useRef<Array<() => void>>([])
  const [hasReusableZip, setHasReusableZip] = useState(false)
  const [reviewIndex, setReviewIndex] = useState(0), [reviewActive, setReviewActive] = useState(false), [diagnosticStatus, setDiagnosticStatus] = useState('Idle')
  const [renderMeasurement, setRenderMeasurement] = useState<RenderMeasurement | null>(null)
  const [auraDiagnostic, setAuraDiagnostic] = useState<{ imageUrl: string; width: number; height: number; detections: Array<{ class_name: string; confidence: number; bbox_xyxy: [number, number, number, number] }>; meta: Record<string, unknown> } | null>(null)
  const measurementBusy = useRef(false)
  useEffect(() => () => { if (auraDiagnostic) URL.revokeObjectURL(auraDiagnostic.imageUrl) }, [auraDiagnostic])
  const devToolsEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).get('devtools') === '1'
  const [snapshotExpanded, setSnapshotExpanded] = useState(false)
  const initialAuraState: AuraScanState = runtime.localVision ? { status: 'Unavailable' } : { status: 'Unavailable', message: HOSTED_VISION_NOTICE }
  const auraGate = useRef(new AuraScanGate()), auraStateRef = useRef<AuraScanState>(initialAuraState)
  const serviceReady = useRef(false)
  const [auraState, setAuraState] = useState<AuraScanState>(initialAuraState)
  const [preview, setPreview] = useState<{ url: string; boxes: NormalizedBox[] } | null>(null)
  const inferenceAbort = useRef<AbortController | null>(null)
  const healthAbort = useRef<AbortController | null>(null)
  const publishVision = useCallback((next: AuraScanState) => {
    const previous = auraStateRef.current
    if (previous.imageUrl && previous.imageUrl !== next.imageUrl) URL.revokeObjectURL(previous.imageUrl)
    auraStateRef.current = next; setAuraState(next)
  }, [])
  const clearVision = useCallback(() => {
    auraGate.current.invalidate(); inferenceAbort.current?.abort(); inferenceAbort.current = null
    const reset: AuraScanState = runtime.localVision
      ? { status: serviceReady.current ? 'Ready' : 'Unavailable' }
      : { status: 'Unavailable', message: HOSTED_VISION_NOTICE }
    publishVision(reset); setSnapshotExpanded(false)
  }, [runtime.localVision, publishVision])
  const probeVision = useCallback(async () => {
    const previous = auraStateRef.current
    if (!runtime.localVision || healthAbort.current || previous.status === 'Scanning') return
    const controller = new AbortController()
    healthAbort.current = controller
    const deadline = window.setTimeout(() => controller.abort(), 2500)
    let ready = false
    try { ready = await checkAuraHealth(runtime.endpoint, controller.signal) }
    catch { /* A refused, blocked or timed-out health request leaves local Vision offline. */ }
    finally { clearTimeout(deadline) }
    if (healthAbort.current !== controller) return
    healthAbort.current = null
    // A newer mission or scan owns the panel if it changed while the probe was in flight.
    if (auraStateRef.current !== previous) return
    serviceReady.current = ready
    if (!ready && previous.status !== 'Unavailable') publishVision({ status: 'Unavailable' })
    if (ready && previous.status === 'Unavailable') publishVision({ status: 'Ready' })
  }, [runtime, publishVision])
  const playScanSound = useCallback(() => {
    cueUntil.current = performance.now() + 850
    playOneShot(scanAudioRef.current, true)
  }, [])
  const playRelayPlacedSound = useCallback(() => {
    cueUntil.current = performance.now() + 550
    playOneShot(relayPlacedAudioRef.current)
  }, [])
  const playRelayRetrievalSound = useCallback(() => {
    cueUntil.current = performance.now() + 550
    playOneShot(relayRetrievalAudioRef.current)
  }, [])
  const playMissionSuccessSound = useCallback(() => playOneShot(missionSuccessAudioRef.current), [])
  const playMissionFailureSound = useCallback(() => playOneShot(missionFailureAudioRef.current), [])
  const stopMissionEndSounds = useCallback(() => {
    for (const audio of [missionSuccessAudioRef.current, missionFailureAudioRef.current]) {
      if (!audio) continue
      try { audio.pause(); audio.currentTime = 0 } catch { /* Audio is best-effort. */ }
    }
  }, [])
  const stopTacticalSounds = useCallback(() => {
    cueUntil.current = 0
    for (const audio of [scanAudioRef.current, relayPlacedAudioRef.current, relayRetrievalAudioRef.current]) {
      audio?.pause()
    }
  }, [])
  // Edge-triggered on mission status. The ref is updated before playing so
  // re-renders and StrictMode effect re-runs cannot duplicate the one-shot.
  useEffect(() => {
    const previous = previousMissionStatusRef.current
    if (previous === mission.status) return
    previousMissionStatusRef.current = mission.status
    const cue = missionEndCue(previous, mission.status)
    if (cue === 'success' || cue === 'failure' || mission.status === 'paused') stopTacticalSounds()
    if (cue === 'success') playMissionSuccessSound()
    else if (cue === 'failure') playMissionFailureSound()
    else if (cue === 'stop') stopMissionEndSounds()
  }, [mission.status, playMissionSuccessSound, playMissionFailureSound, stopMissionEndSounds, stopTacticalSounds])
  const resetRuntime = useCallback(() => {
    setTransmission('')
    clearVision(); keys.current.clear(); setToast(''); setIntelligence(null); setOnboarding(null)
    resetDroneFlightState(flightState.current); stopMissionEndSounds(); stopTacticalSounds()
    drone.current = launchPosition(); setPosition(drone.current)
    setTelemetry({ speed: 0, yaw: 0, boost: false }); setResetToken(value => value + 1)
  }, [clearVision, stopMissionEndSounds, stopTacticalSounds])
  const [flow] = useState(() => new ScreenController(resetRuntime))
  const { screen, debrief } = useSyncExternalStore(flow.subscribe, flow.getSnapshot, flow.getSnapshot)
  const [overlay, setOverlay] = useState<'settings' | 'controls' | 'about' | null>(null)
  const [confirmation, setConfirmation] = useState<'restart' | 'menu' | null>(null)
  const [pausePanel, setPausePanel] = useState<'settings' | 'controls'>('settings')
  const [preferences, setPreferences] = useState(() => { try { return readPreferences(window.localStorage) } catch { return DEFAULT_PREFERENCES } })
  const { masterVolume, environmentVolume, muted } = preferences
  const environmentalGain = masterVolume * environmentVolume
  useEffect(() => {
    for (const audio of [missionSuccessAudioRef.current, missionFailureAudioRef.current, scanAudioRef.current, relayPlacedAudioRef.current, relayRetrievalAudioRef.current]) {
      if (audio) audio.volume = masterVolume
    }
  }, [masterVolume])
  const [storageAvailable, setStorageAvailable] = useState(true)
  const screenFocus = useRef<HTMLElement>(null)
  const closeOverlay = useCallback(() => setOverlay(null), [])
  const closeConfirmation = useCallback(() => setConfirmation(null), [])
  const requestAbandon = useCallback((action: 'restart' | 'menu') => {
    if (batchRunningRef.current) return
    keys.current.clear(); flow.pause(); setConfirmation(action)
  }, [flow])
  useEffect(flow.connect, [flow])
  useEffect(() => {
    if (!sceneAssetsReady || screen !== 'gameplay') return
    const next = dispatch.update(mission, position, guidance.waypoint)
    if (next !== transmission) setTransmission(next)
  }, [dispatch, mission, position, guidance.waypoint, sceneAssetsReady, screen, transmission])
  useEffect(() => {
    if (!onboardingEnabledRef.current || (screen !== 'gameplay' && screen !== 'results')) return
    const current = onboarding ?? beginOnboarding(mission, position)
    const next = advanceOnboarding(current, mission, position, guidance)
    if (next !== onboarding) setOnboarding(next)
    if (next.done) setOnboardingStatus('completed')
  }, [screen, mission, position, guidance, onboarding, onboardingEnabled, setOnboardingStatus])
  useEffect(() => {
    try { setStorageAvailable(savePreferences(window.localStorage, preferences)) } catch { setStorageAvailable(false) }
  }, [preferences])
  useLayoutEffect(() => {
    if (screenFocus.current && !screenFocus.current.querySelector('[role="dialog"]')) focusScreenEntry(screenFocus.current, screen)
  }, [screen])
  useEffect(() => {
    keys.current.clear(); setOverlay(null); if (screen !== 'pause') setConfirmation(null)
    if (screen === 'menu' || screen === 'briefing' || screen === 'results') { capture.current = null; setCaptureReady(false); sceneAssetsReadyRef.current = false; setSceneAssetsReady(false) }
    if (screen === 'results') clearVision()
  }, [screen, clearVision])
  // Pause, results, menu and restart all bypass the Canvas frame loop; clear the
  // propeller snapshot immediately so stale flight data is never reused.
  useEffect(() => {
    if (screen !== 'gameplay' || mission.status !== 'active') resetDroneFlightState(flightState.current)
  }, [screen, mission.status])
  useEffect(() => {
    if (!runtime.localVision) return
    void probeVision()
    const interval = window.setInterval(() => void probeVision(), 5000)
    return () => { clearInterval(interval); healthAbort.current?.abort(); healthAbort.current = null }
  }, [runtime.localVision, probeVision])
  useEffect(() => () => { if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current); if (auraStateRef.current.imageUrl) URL.revokeObjectURL(auraStateRef.current.imageUrl); auraGate.current.invalidate(); inferenceAbort.current?.abort(); batchAbort.current?.abort() }, [])
  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(''), 6000); return () => clearTimeout(timeout) }, [toast])
  useEffect(() => {
    if (screen !== 'gameplay' || mission.status !== 'active' || !sceneAssetsReady) return
    const update = () => { if (getMission().status === 'active') setIntelligence(getIntelligence(getMission(), drone.current)) }
    update()
    const interval = window.setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [screen, mission.status, mission.villages, mission.relays, mission.relayInventory, mission.scanHistory, sceneAssetsReady])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      const k = e.key.toLowerCase(), target = e.target instanceof HTMLElement ? e.target : null
      if (suppressRepeatedActivation(k, e.repeat, Boolean(target?.closest('button')))) { e.preventDefault(); return }
      const editing = Boolean(target?.closest('input, select, textarea, button, a[href], summary, [contenteditable]:not([contenteditable="false"]), [role="dialog"]'))
      const action = screenKeyAction(k, flow.getSnapshot().screen, e.repeat, Boolean(overlay || confirmation), editing)
      if (!action) return
      if (batchRunningRef.current) { e.preventDefault(); return }
      if (action === 'pause' || action === 'resume' || action === 'back') { e.preventDefault(); keys.current.clear(); flow[action](); return }
      if (getMission().status !== 'active' || !sceneAssetsReadyRef.current) return
      if (k === ' ') e.preventDefault()
      if (action === 'scan') {
        const before = getMission().scans, result = scanVillage(drone.current, heightAt)
        // Rejected scans (inactive mission or insufficient battery) spend nothing and stay silent.
        if (scanSoundDue(before, getMission().scans)) playScanSound()
        const found = result.found ? getMission().villages.find(v => v.discovered && v.name === result.found) : null
        setToast(result.reason + (found ? found.connected ? ' · Communication restored: path to base is clear.' : ' · Communication still blocked. Follow AURA’s relay marker.' : ''))
        const api = capture.current, endpoint = runtime.localVision ? runtime.endpoint : null
        if (getMission().status === 'active' && getMission().scans > before && api && endpoint && serviceReady.current) {
          void auraGate.current.run(() => api.captureLive(), image => {
            const controller = new AbortController(); inferenceAbort.current = controller
            const timeout = window.setTimeout(() => controller.abort(), 20000)
            return requestAuraDetection(endpoint, image, controller.signal).finally(() => { clearTimeout(timeout); if (inferenceAbort.current === controller) inferenceAbort.current = null })
          }, next => {
            if (next.result) serviceReady.current = true
            else if (next.status === 'Unavailable') serviceReady.current = false
            publishVision(next)
          })
        }
        return
      }
      if (action === 'deploy') {
        const before = getMission().villages.filter(v => v.discovered && v.connected).map(v => v.id)
        const result = deployRelay(drone.current, heightAt), after = getMission()
        if (result.ok) playRelayPlacedSound()
        const restored = after.villages.filter(v => v.discovered && v.connected && !before.includes(v.id))
        const relay = after.relays[after.relays.length - 1]
        setToast(result.ok
          ? result.reason + (restored.length ? ` · Communication restored to ${restored.length} settlement(s).` : relay && after.reachable.includes(relay.id) ? after.villages.some(v => v.discovered) ? ' · Base reachable; no new settlement restored yet.' : ' · Base reachable. Scan for a settlement before placing another relay.' : ' · Isolated from base. Fly within 5 m and press G to recover.')
          : `Deployment rejected · ${result.reason.toLowerCase()}`)
        return
      }
      if (action === 'retrieve') { const result = retrieveRelay(drone.current, heightAt); if (result.ok) playRelayRetrievalSound(); setToast(result.reason); return }
      if (action === 'flight') keys.current.add(k)
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase())
    const blur = () => { keys.current.clear(); flow.pause() }
    const visibility = () => { if (document.hidden) blur() }
    const focus = (e: FocusEvent) => { if (e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea, summary')) keys.current.clear() }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility); document.addEventListener('focusin', focus)
    return () => { keys.current.clear(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility); document.removeEventListener('focusin', focus) }
  }, [screen, overlay, confirmation, flow, runtime, publishVision, playScanSound, playRelayPlacedSound, playRelayRetrievalSound])
  const onPosition = useCallback((p: Vec3) => { drone.current = p; setPosition(p) }, [])
  const onCaptureReady = useCallback((api: CaptureApi) => { capture.current = api; setCaptureReady(true) }, [])
  const onEnvironmentReady = useCallback(() => {
    sceneAssetsReadyRef.current = true; setSceneAssetsReady(true)
    sceneAssetWaiters.current.splice(0).forEach(resolve => resolve())
  }, [])
  const awaitSceneAssets = useCallback(() => sceneAssetsReadyRef.current ? Promise.resolve() : new Promise<void>(resolve => sceneAssetWaiters.current.push(resolve)), [])
  const reviewPose = (index: number): ReviewPose => {
    const source = ENVIRONMENT_REVIEW_POSES[index]
    const position = [...source.position] as [number, number, number], target = [...source.target] as [number, number, number]
    const delta = new THREE.Vector3(...position).sub(new THREE.Vector3(...target))
    return { name: source.name, position, target, fov: 52, yaw: Math.atan2(delta.x, delta.z), distance: Math.hypot(delta.x, delta.z), height: delta.y }
  }
  const selectReviewPose = (index: number) => { setReviewIndex(index); reviewCamera.current.pose = reviewPose(index); setReviewActive(true); keys.current.clear() }
  const exitReviewMode = () => { reviewCamera.current.pose = null; setReviewActive(false); keys.current.clear() }
  const downloadJson = (value: unknown, filename: string) => downloadDatasetZip(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), filename)
  const captureReviewFrame = async (runVision: boolean) => {
    const api = capture.current
    if (!api || measurementBusy.current) return
    const pose = reviewPose(reviewIndex), width = Math.min(1920, window.screen.width), height = Math.round(width * 9 / 16)
    setDiagnosticStatus('Capturing…')
    try {
      const started = performance.now()
      const frame = await api.render(pose, width, height, { ambient: WORLD_LIGHTING.ambient, directional: WORLD_LIGHTING.directional, direction: WORLD_LIGHTING.direction, foliageSeed: 1729 })
      const capturedAt = performance.now(), url = URL.createObjectURL(frame.blob)
      if (runVision) downloadDatasetZip(frame.blob, `aura-${pose.name}.png`)
      if (!runVision) {
        const metadata = { kind: 'fixed-review-render', pose: { name: pose.name, position: pose.position, target: pose.target, fov: pose.fov }, resolution: { width, height }, dpr: window.devicePixelRatio, browserUserAgent: navigator.userAgent, lighting: WORLD_LIGHTING, groundTruthVisibleBuildingCount: frame.buildings.length, visibleBuildings: frame.buildings.map(building => ({ box: building.box, visibleSamples: building.visibleSamples, totalSamples: building.totalSamples })), note: 'CaptureBridge offscreen rendered RGB; ground truth is existing tagged geometry projection, not model output. Hardware/adapter must be recorded from the operator system.' }
        downloadDatasetZip(frame.blob, `review-${pose.name}.png`); downloadJson(metadata, `review-${pose.name}.json`)
        setDiagnosticStatus(`Saved review-${pose.name}.png and metadata.`)
        URL.revokeObjectURL(url)
        return
      }
      setDiagnosticStatus('Running local AURA inference…')
      if (!runtime.localVision) throw new Error('Local OpenVINO Vision is unavailable in this runtime.')
      const healthResponse = await fetch(`${runtime.endpoint}/health`), health = await healthResponse.json() as { model?: string; execution_devices?: string[] }
      const controller = new AbortController(), timeout = window.setTimeout(() => controller.abort(), 20000)
      const result = await requestAuraDetection(runtime.endpoint, frame.blob, controller.signal).finally(() => window.clearTimeout(timeout))
      const ended = performance.now()
      const meta = { captureKind: 'fixed-review-render', pose: { name: pose.name, position: pose.position, target: pose.target, fov: pose.fov }, resolution: { width, height }, dpr: window.devicePixelRatio, browserUserAgent: navigator.userAgent, lighting: WORLD_LIGHTING, captureLatencyMs: capturedAt - started, inferenceLatencyMs: result.inference_latency_ms, serviceProcessingLatencyMs: result.processing_latency_ms, endToEndLatencyMs: ended - started, modelIdentity: health.model ?? 'service did not report model identity', executionDevices: result.execution_devices, confidenceThreshold: 0.25, nmsIouThreshold: 0.5, detections: result.detections, geometryProjectedVisibleBuildings: frame.buildings.map(building => ({ box: building.box, visibleSamples: building.visibleSamples, totalSamples: building.totalSamples })), groundTruth: 'geometry-projected candidate labels; requires human image review', precisionRecallIoU: 'pending; valid reviewed matching boxes are required' }
      downloadJson(meta, `aura-${pose.name}.json`)
      setAuraDiagnostic({ imageUrl: url, width, height, detections: result.detections, meta })
      setDiagnosticStatus(`AURA complete · ${result.detections.length} detection(s) · ${result.inference_latency_ms.toFixed(1)} ms inference`)
    } catch (error) { setDiagnosticStatus(error instanceof Error ? error.message : String(error)) }
  }
  const measureRendering = async () => {
    if (!capture.current || measurementBusy.current) return
    measurementBusy.current = true; setDiagnosticStatus('Warm-up 5 s, then sampling 15 s…')
    try { const result = await capture.current.measure(); setRenderMeasurement(result); setDiagnosticStatus('Rendering measurement complete.') }
    catch (error) { setDiagnosticStatus(error instanceof Error ? error.message : String(error)) }
    finally { measurementBusy.current = false }
  }
  const saveReconFrame = async () => {
    if (!import.meta.env.DEV) return
    if (!capture.current) return
    const radians = THREE.MathUtils.degToRad(cameraYaw), target = new THREE.Vector3(position.x, position.y, position.z)
    const pose: Pose = { target: target.toArray() as [number, number, number], position: target.clone().add(new THREE.Vector3(Math.sin(radians) * cameraDistance, cameraHeight, Math.cos(radians) * cameraDistance)).toArray() as [number, number, number], fov: 52, yaw: radians, distance: cameraDistance, height: cameraHeight }
    try {
      const frame = await capture.current.render(pose, 640, 640, { ambient: .75, directional: 2.2, direction: [35, 55, -25], foliageSeed: 1729 })
      const url = URL.createObjectURL(frame.blob), link = document.createElement('a'); link.href = url; link.download = `aura-vision-${new Date().toISOString().replace(/[:.]/g, '-')}.png`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) { setBatchError(error instanceof Error ? error.message : String(error)) }
  }
  const startDataset = async () => {
    if (!import.meta.env.DEV) return
    if (batchRunning) return
    setBatchError('')
    if (!capture.current) { setBatchError('Renderer is not ready yet.'); return }
    if (getMission().status === 'active') { setBatchError('Pause or restart the mission before generating a dataset; the generator must not compete with active gameplay.'); return }
    const controller = new AbortController(); batchAbort.current = controller; batchRunningRef.current = true; setBatchRunning(true); setBatchProgress({ done: 0, total: datasetCount, detail: 'Preparing deterministic capture plan…' })
    const records: DatasetManifestFrame[] = [], archiveFrames: DatasetArchiveFrame[] = []
    let finalStatus: 'complete' | 'cancelled' | 'failed' = 'failed'
    try {
      const plan = generateDatasetPlan(datasetSeed, datasetCount)
      for (const item of plan) {
        if (controller.signal.aborted) throw new DOMException('Dataset generation cancelled', 'AbortError')
        const attempts = 40
        let pose = item.pose, frame: CapturedFrame | null = null, accepted = false, attempt = 0
        for (; attempt < attempts; attempt++) {
          if (controller.signal.aborted) throw new DOMException('Dataset generation cancelled', 'AbortError')
          setBatchProgress({ done: records.length, total: plan.length, detail: `${item.role} · ${item.split} · testing deterministic pose ${attempt + 1}/${attempts}` })
          await new Promise<void>(resolve => window.setTimeout(resolve, 0))
          if (controller.signal.aborted) throw new DOMException('Dataset generation cancelled', 'AbortError')
          if (attempt > 0) pose = retryPose(item, attempt)
          frame = await capture.current!.render(pose, datasetResolution, datasetResolution, item.scene, true)
          const annotations = frame.training
          if (!annotations || annotations.status === 'ambiguous') continue
          if (item.role === 'negative') accepted = annotations.status === 'negative'
          else if (item.role === 'multiple') accepted = annotations.labels.length >= 2
          else if (item.role === 'clipped') accepted = annotations.labels.some(building => building.box.clipped)
          else if (item.role === 'occlusion') accepted = annotations.labels.some(building => building.occludedSamples > 0)
          else accepted = true
          if (accepted) break
        }
        if (!accepted || !frame) throw new Error(`Could not produce required ${item.role} example for image ${item.index + 1} after ${attempts} deterministic attempts.`)
        const imageFilename = `image-${String(item.index).padStart(4, '0')}.png`, annotationFilename = `image-${String(item.index).padStart(4, '0')}.txt`
        const annotations = frame.training!
        const rows = annotations.labels.map(building => formatYoloBox(building.box, 0))
        const annotationPath = `labels/${item.split}/${annotationFilename}`, imagePath = `images/${item.split}/${imageFilename}`
        archiveFrames.push({ imagePath, annotationPath, image: frame.blob, annotation: rows.join('\n') })
        records.push({ image: imagePath, annotation: annotationPath, captureSeed: item.seed, split: item.split, sceneGroup: item.group, requestedComposition: item.role, retry: attempt, resolution: { width: datasetResolution, height: datasetResolution }, camera: pose, scene: item.scene, annotationPolicy: ANNOTATION_POLICY, annotationStatus: annotations.status, visibleBuildingCount: annotations.labels.length, labels: annotations.labels.map(({ box, visibleSamples, totalSamples }) => ({ class: 'building', yolo: [box.x, box.y, box.width, box.height], clipped: box.clipped, visibleSampleFraction: totalSamples ? visibleSamples / totalSamples : 0 })) })
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = URL.createObjectURL(frame.blob); setPreview({ url: previewUrlRef.current, boxes: annotations.labels.map(building => building.box) })
        setBatchProgress({ done: records.length, total: plan.length, detail: `${item.role} · ${item.split} · retry ${attempt} · ${annotations.labels.length} visible building(s)` })
        await new Promise<void>(resolve => window.setTimeout(resolve, 0))
        if (controller.signal.aborted) throw new DOMException('Dataset generation cancelled', 'AbortError')
      }
      if (controller.signal.aborted) throw new DOMException('Dataset generation cancelled', 'AbortError')
      finalStatus = 'complete'
    } catch (error) {
      finalStatus = error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed'
      setBatchError(finalStatus === 'cancelled' ? 'Dataset generation cancelled; no incomplete ZIP was exported.' : error instanceof Error ? error.message : String(error))
    } finally {
      if (finalStatus === 'complete') {
        setBatchProgress(progress => ({ ...progress, detail: 'Validating images, annotations, splits and ZIP contents…' }))
        try {
          const manifest: DatasetManifest = { format: 'SIGNAL-ZERO-AURA-VISION-v1', status: 'complete', task: 'settlement/building detection', classNames: ['building'], inferenceInputs: 'RGB PNG files only; annotations and scene/camera metadata are ground truth and must not be passed to inference.', seed: datasetSeed, requestedImageCount: datasetCount, completedImageCount: records.length, resolution: { width: datasetResolution, height: datasetResolution }, splitPolicy: '10-frame scene-configuration groups assigned wholly to one split: first floor(70%) groups train, next floor(20%) validation, remainder test; exact 70/20/10 at 100 frames.', compositionCoverage: records.reduce<Record<string, number>>((coverage, record) => { const role = record.requestedComposition; coverage[role] = (coverage[role] ?? 0) + 1; return coverage }, {}), frames: records }
          lastZipRef.current = await createDatasetZip(archiveFrames, manifest)
          lastZipFilenameRef.current = `signal-zero-aura-${datasetSeed}.zip`
          setHasReusableZip(true)
        } catch (error) { finalStatus = 'failed'; setBatchError(`ZIP validation/export failed; it was not marked successful: ${error instanceof Error ? error.message : String(error)}`) }
      }
      batchAbort.current = null; batchRunningRef.current = false; setBatchRunning(false)
      setBatchProgress(progress => ({ ...progress, detail: finalStatus === 'complete' ? 'Complete · validated ZIP ready to download.' : finalStatus === 'cancelled' ? 'Cancelled · incomplete ZIP discarded.' : 'Failed · no successful ZIP exported.' }))
    }
  }
  const reexportExistingDataset = async () => {
    setBatchError('')
    const picker = (window as Window & { showDirectoryPicker?: (options: { mode: 'readwrite'; id?: string }) => Promise<BrowserDirectory> }).showDirectoryPicker
    if (!picker) { setBatchError('Folder re-export requires Chrome or Edge desktop with the File System Access API.'); return }
    try {
      const root = await picker.call(window, { mode: 'readwrite', id: 'signal-zero-existing-dataset' })
      const manifestFile = await readDatasetFile(root, 'manifest.json'), original = JSON.parse(await manifestFile.text()) as DatasetManifest
      if (original.status !== 'complete') throw new Error('Selected dataset manifest is not complete.')
      const frames: DatasetManifestFrame[] = original.frames.map(frame => {
        const parts = frame.annotation.split('/'), filename = parts[parts.length - 1]
        return { ...frame, annotation: `labels/${frame.split}/${filename}` }
      })
      const manifest: DatasetManifest = { ...original, frames }
      const archiveFrames: DatasetArchiveFrame[] = []
      for (let index = 0; index < original.frames.length; index++) {
        const source = original.frames[index], normalized = frames[index]
        if (!source || !normalized) throw new Error('Manifest contains an invalid frame entry.')
        const image = await readDatasetFile(root, source.image), annotation = await readDatasetFile(root, source.annotation)
        archiveFrames.push({ imagePath: normalized.image, annotationPath: normalized.annotation, image, annotation: await annotation.text() })
      }
      const archive = await createDatasetZip(archiveFrames, manifest)
      lastZipRef.current = archive; lastZipFilenameRef.current = `signal-zero-aura-${original.seed}.zip`; setHasReusableZip(true); await writeDatasetFile(root, lastZipFilenameRef.current, archive); setBatchProgress(progress => ({ ...progress, detail: 'Existing images and labels validated; ZIP ready without recapture.' }))
      setBatchError('Existing dataset validated. Use DOWNLOAD ZIP; no images were recaptured.')
    } catch (error) { setBatchError(error instanceof Error ? error.message : String(error)) }
  }
  const settings = <SettingsPanel preferences={preferences} onChange={setPreferences} storageAvailable={storageAvailable} />
  return <main ref={screenFocus} tabIndex={-1} className="game sz-ui screen-focus" data-screen={screen} data-reduced-motion={preferences.reducedMotion} aria-label={`SIGNAL ZERO / ${screen}`}>
    {(screen === 'gameplay' || screen === 'pause') && <Canvas shadows frameloop={screen === 'gameplay' || (devToolsEnabled && screen === 'pause') ? 'always' : 'never'} dpr={[1, 1.5]} camera={{ position: [0, 8, 14], fov: 52 }}>
      <World keys={keys.current} resetToken={resetToken} onPosition={onPosition} onTelemetry={setTelemetry} livePosition={drone} flightState={flightState} preferences={preferences} paused={screen === 'pause'} suspendWeather={suspendWeather} stormIntensity={stormIntensity} reviewCamera={reviewCamera} onEnvironmentReady={onEnvironmentReady} sceneReady={sceneAssetsReadyRef} />
      {screen === 'gameplay' && <NavigationWaypoint target={guidance.waypoint} livePosition={drone} />}
      <CaptureBridge onReady={onCaptureReady} awaitSceneAssets={awaitSceneAssets} suspendWeather={suspendWeather} />
    </Canvas>}
    {screen === 'gameplay' && !sceneAssetsReady && <div className="hud-center-bottom"><div className="hud-feedback hud-glass" role="status">Preparing terrain and flight instruments…</div></div>}
    {screen === 'gameplay' && intelligence && <Hud mission={mission} position={position} telemetry={telemetry} intelligence={intelligence} guidance={guidance} transmission={transmission} onboarding={onboardingEnabled ? onboarding : null} onSkipOnboarding={() => setOnboardingStatus('skipped')} auraState={auraState} localVision={runtime.localVision} feedback={toast} snapshotExpanded={snapshotExpanded} onSnapshotToggle={() => setSnapshotExpanded(value => !value)} onVisionRetry={probeVision} onRestart={() => requestAbandon('restart')} />}
    {screen === 'menu' && <MainMenu onBegin={flow.begin} onSettings={() => setOverlay('settings')} onControls={() => setOverlay('controls')} onAbout={() => setOverlay('about')} />}
    {screen === 'briefing' && <MissionBriefing onBack={flow.back} onLaunch={flow.launch} />}
    {screen === 'pause' && <PauseMenu elapsed={mission.elapsed} busy={batchRunning} onResume={() => { if (!batchRunningRef.current) flow.resume() }} onReplayOnboarding={() => { if (batchRunningRef.current) return; keys.current.clear(); setOnboarding(beginOnboarding(getMission(), drone.current)); setOnboardingStatus('active'); flow.resume() }} onRestart={() => requestAbandon('restart')} onMenu={() => requestAbandon('menu')} onSettings={() => setPausePanel('settings')} onControls={() => setPausePanel('controls')}>{pausePanel === 'settings' ? settings : <ControlsPanel />}</PauseMenu>}
    {screen === 'results' && debrief && <MissionResults debrief={debrief} onReplay={flow.launch} onMenu={flow.returnToMenu} />}
    {overlay && <Modal title={overlay === 'about' ? 'About & Credits' : overlay === 'settings' ? 'Settings' : 'Controls'} onClose={closeOverlay}>{overlay === 'settings' ? settings : overlay === 'controls' ? <ControlsPanel /> : <section><span className="screen-eyebrow">Intel Game for Good · 2026</span><h2>SIGNAL ZERO</h2><p>Beyond the Last Tower — a humanitarian emergency communications simulation set in the Western Ghats.</p><p className="screen-muted">AURA combines terrain-aware gameplay advice with optional local structure detection using Intel OpenVINO on CPU in the local demonstration edition. Vision execution-device and latency readouts come from the actual inference service.</p><p className="screen-muted">Built with React, Three.js and React Three Fiber. Interface based on the approved SIGNAL ZERO AETHER design system. Locally rendered scenery; no external image or font downloads.</p></section>}</Modal>}
    {confirmation && <AbandonConfirmation action={confirmation} onCancel={closeConfirmation} onConfirm={() => { const action = confirmation; setConfirmation(null); if (action === 'restart') flow.launch(); else flow.returnToMenu() }} />}
    {devToolsEnabled && (screen === 'gameplay' || screen === 'pause') && <details className="hud-devtools sz-ui" onToggle={event => { if (!(event.currentTarget as HTMLDetailsElement).open) exitReviewMode() }}>
      <summary onClick={() => keys.current.clear()}>Development / capture tools</summary>
      <div className="hud-devtools-content">
        <aside className="vision-capture">
          <b>PRE-OVERHAUL VISUAL / RENDER BASELINE</b>
          <label>Review pose <select value={reviewIndex} onChange={event => selectReviewPose(Number(event.target.value))}>{ENVIRONMENT_REVIEW_POSES.map((pose, index) => <option key={pose.name} value={index}>{pose.name}</option>)}</select></label>
          <button onClick={() => selectReviewPose(reviewIndex)}>{reviewActive ? 'REAPPLY REVIEW POSE' : 'ENTER REVIEW MODE'}</button>
          <button onClick={() => void captureReviewFrame(false)} disabled={!captureReady || !sceneAssetsReady}>CAPTURE REVIEW PNG + JSON</button>
          <button onClick={exitReviewMode} disabled={!reviewActive}>EXIT REVIEW MODE / RESTORE GAME CAMERA</button>
          <small>{reviewActive ? `Review mode: ${ENVIRONMENT_REVIEW_POSES[reviewIndex].name}; mission/drone controls remain independent.` : 'Gameplay camera active.'}</small>
          <button onClick={() => void measureRendering()} disabled={!captureReady || !sceneAssetsReady || measurementBusy.current}>MEASURE RENDERING (5 s warm-up + 15 s)</button>
          {renderMeasurement && <><pre>{JSON.stringify(renderMeasurement, null, 2)}</pre><button onClick={() => downloadJson(renderMeasurement, 'render-measurement.json')}>EXPORT RENDER JSON</button><button onClick={() => void navigator.clipboard?.writeText(JSON.stringify(renderMeasurement, null, 2))}>COPY RENDER JSON</button></>}
          <button onClick={() => void captureReviewFrame(true)} disabled={!captureReady || !sceneAssetsReady}>CAPTURE FIXED-POSE AURA FRAME + INFER</button>
          <small>{diagnosticStatus}</small>
          {auraDiagnostic && <><div style={{ position: 'relative', width: '100%' }}><img alt="Captured AURA input" src={auraDiagnostic.imageUrl} style={{ width: '100%', display: 'block' }} /><svg viewBox={`0 0 ${auraDiagnostic.width} ${auraDiagnostic.height}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>{auraDiagnostic.detections.map((detection, index) => { const [x1, y1, x2, y2] = detection.bbox_xyxy; return <g key={index}><rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill="none" stroke="#ff453a" strokeWidth="4" /><text x={x1} y={Math.max(18, y1 - 4)} fill="white" stroke="#111" strokeWidth="1" fontSize="18">{detection.class_name} {detection.confidence.toFixed(3)}</text></g> })}</svg></div><pre>{JSON.stringify(auraDiagnostic.meta, null, 2)}</pre><button onClick={() => downloadJson(auraDiagnostic.meta, `aura-${ENVIRONMENT_REVIEW_POSES[reviewIndex].name}.json`)}>EXPORT AURA JSON</button></>}
        </aside>
        <LiveFeasibilityPanel capture={capture} ready={captureReady && sceneAssetsReady} />
        <aside className="vision-capture">
          <b>AURA VISION · DATASET PILOT</b>
          <label>Seed <input type="number" min="0" max="4294967295" value={datasetSeed} disabled={batchRunning} onChange={e => setDatasetSeed(Number(e.target.value))} /></label>
          <label>Images <input type="number" min="50" max="100" step="10" value={datasetCount} disabled={batchRunning} onChange={e => setDatasetCount(Number(e.target.value))} /></label>
          <label>Resolution <select value={datasetResolution} disabled={batchRunning} onChange={e => setDatasetResolution(Number(e.target.value))}><option value={320}>320 × 320</option><option value={640}>640 × 640</option><option value={960}>960 × 960</option></select></label>
          <progress max={batchProgress.total} value={batchProgress.done} /><small>{batchProgress.done}/{batchProgress.total} · {batchProgress.detail}</small>
          <button disabled={batchRunning || !captureReady || !sceneAssetsReady || datasetCount < 50 || datasetCount > 100 || datasetCount % 10 !== 0 || !Number.isInteger(datasetSeed)} onClick={() => void startDataset()}>GENERATE SEEDED DATASET</button>
          <button disabled={!batchRunning} onClick={() => batchAbort.current?.abort()}>CANCEL BATCH</button>
          {hasReusableZip && <button onClick={() => lastZipRef.current && downloadDatasetZip(lastZipRef.current, lastZipFilenameRef.current)}>DOWNLOAD ZIP</button>}
          <button disabled={batchRunning} onClick={() => void reexportExistingDataset()}>RE-EXPORT EXISTING FOLDER</button>
          {batchError && <small className="dataset-error">{batchError}</small>}
          {preview && <div className="dataset-preview"><img alt="Dataset bounding-box preview" src={preview.url} /><svg viewBox="0 0 1 1" preserveAspectRatio="none">{preview.boxes.map((box, i) => <rect key={i} x={box.x - box.width / 2} y={box.y - box.height / 2} width={box.width} height={box.height} />)}</svg></div>}
          <small>Bounding-box preview · RGB PNG is the only inference input.</small>
          <label>Recon elevation <input type="range" min="2" max="30" step="0.5" value={cameraHeight} onChange={e => setCameraHeight(Number(e.target.value))} /> {cameraHeight.toFixed(1)}</label>
          <label>Recon distance <input type="range" min="4" max="60" step="0.5" value={cameraDistance} onChange={e => setCameraDistance(Number(e.target.value))} /> {cameraDistance.toFixed(1)}</label>
          <label>Recon azimuth <input type="range" min="-180" max="180" step="5" value={cameraYaw} onChange={e => setCameraYaw(Number(e.target.value))} /> {cameraYaw}°</label>
          <button onClick={() => void saveReconFrame()}>DOWNLOAD SINGLE RGB FRAME</button>
        </aside>
      </div>
    </details>}
    <UIButtonAudioPlayer gain={masterVolume} muted={muted} />
    <ForestAmbiencePlayer active={ambienceActive(screen, sceneAssetsReady)} gain={environmentalGain} muted={muted} />
    <RainAmbiencePlayer active={gameplayAudioActive(screen, sceneAssetsReady, mission.status) && preferences.weatherQuality !== 'off'}
      stormIntensity={stormIntensity} cueUntil={cueUntil} gain={environmentalGain} muted={muted} />
    <DronePropellerPlayer
      active={gameplayAudioActive(screen, sceneAssetsReady, mission.status)}
      flightState={flightState}
      gain={masterVolume}
      muted={muted}
      fadeMode={mission.status === 'failed' ? 'failed' : mission.status === 'completed' ? 'complete' : screen === 'pause' ? 'pause' : 'inactive'}
    />
    <audio ref={scanAudioRef} src={SCAN_SOUND_SRC} preload="auto" muted={muted} />
    <audio ref={relayPlacedAudioRef} src={RELAY_PLACED_SOUND_SRC} preload="auto" muted={muted} />
    <audio ref={relayRetrievalAudioRef} src={RELAY_RETRIEVAL_SOUND_SRC} preload="auto" muted={muted} />
    <audio ref={missionSuccessAudioRef} src={MISSION_SUCCESS_SOUND_SRC} preload="auto" muted={muted} />
    <audio ref={missionFailureAudioRef} src={MISSION_FAILURE_SOUND_SRC} preload="auto" muted={muted} />
    {devToolsEnabled && <span className="snapshot" aria-hidden>{JSON.stringify(missionSnapshot(position))}</span>}
  </main>
}
