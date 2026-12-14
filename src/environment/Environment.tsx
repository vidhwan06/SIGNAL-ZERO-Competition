import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Component, memo, useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { TextureLoader } from 'three'
import { launchPosition, MISSION, terrainHeight, type Vec3 } from '../mission'
import { configureTerrainTexture, createBankMaterial, createCinematicTerrainMaterial, createGroundRibbon, createRiverBed, createRoadMaterial, createTerrainGeometry, createWaterMaterial, ROAD_TEXTURE_PATHS, TERRAIN_TEXTURE_PATHS } from './geometry'
import { FOOTPATHS, inProtectedArea, LANDSLIDES, RELAY_CLEARINGS, ROAD_PATHS, RIVER_PATH, valley, type Scatter } from './generation'
import { createBasaltGeometry, createBasaltMaterial, makeRocks, scree } from './scree'
import { createGroundCover } from './groundCover'
import { Vegetation } from './ForestVegetation'
import { createLifeline } from './lifeline'
import { createBackdropMaterial, createValleyBackdrop, WORLD_LIGHTING } from './atmosphere'

type Instance = { position: [number, number, number]; scale: [number, number, number]; rotation?: [number, number, number]; color?: string }
const captureOccluder = { auraOccluder: true }

const terrainRoot = '/assets/environment/textures/terrain/'
const texturePaths = [
  ...TERRAIN_TEXTURE_PATHS.grass.map(name => `${terrainRoot}grass/${name}`),
  ...TERRAIN_TEXTURE_PATHS.forest.map(name => `${terrainRoot}forest-ground/${name}`),
  ...TERRAIN_TEXTURE_PATHS.laterite.map(name => `${terrainRoot}laterite-soil/${name}`),
  ...TERRAIN_TEXTURE_PATHS.rock.map(name => `${terrainRoot}rock-ground/${name}`),
]
const roadTexturePaths = ROAD_TEXTURE_PATHS.map(name => `/assets/environment/textures/roads/gravel-road/${name}`)
const hdrPath = '/assets/environment/sky/kloofendal_overcast_puresky_1k.hdr'

export function isDecodedHdr(texture: THREE.DataTexture) {
  const data = texture.image?.data
  if (!data || texture.image.width < 2 || texture.image.height < 2 || data.length < texture.image.width * texture.image.height * 4) return false
  for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i])) return false
  return true
}

/** Loaded once through R3F's URL cache. Readiness follows complete RGBE pixel decoding. */
export function MonsoonSky({ onReady }: { onReady: () => void }) {
  const hdr = useLoader(RGBELoader, hdrPath)
  if (!isDecodedHdr(hdr)) throw new Error('Decoded HDR environment pixels are incomplete')
  useEffect(() => {
    hdr.mapping = THREE.EquirectangularReflectionMapping
    hdr.colorSpace = THREE.LinearSRGBColorSpace
    hdr.needsUpdate = true
  }, [hdr])
  const { scene } = useThree()
  useEffect(() => {
    const previous = scene.background, previousEnvironment = scene.environment, previousIntensity = scene.environmentIntensity
    const previousBackgroundIntensity = scene.backgroundIntensity, previousBlur = scene.backgroundBlurriness
    scene.background = hdr
    scene.environment = hdr
    scene.environmentIntensity = WORLD_LIGHTING.environmentIntensity
    scene.backgroundIntensity = WORLD_LIGHTING.backgroundIntensity
    scene.backgroundBlurriness = 0
    onReady()
    return () => { scene.background = previous; scene.environment = previousEnvironment; scene.environmentIntensity = previousIntensity; scene.backgroundIntensity = previousBackgroundIntensity; scene.backgroundBlurriness = previousBlur }
  }, [scene, hdr, onReady])
  return null
}

export class EnvironmentAssetBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export function DistantMountains({ weather, flash }: { weather: { value: number }; flash: { value: number } }) {
  const geometry = useMemo(createValleyBackdrop, [])
  const material = useMemo(() => createBackdropMaterial(weather, flash), [weather, flash])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  return <mesh geometry={geometry} material={material} renderOrder={1} frustumCulled={false} userData={{ decorativeLandscape: true }} />
}

export const LifelineScenery = memo(function LifelineScenery({ grain, reducedMotion, paused, resetToken }: {
  grain: THREE.Texture | null; reducedMotion: boolean; paused: boolean; resetToken: number
}) {
  const batch = useMemo(createLifeline, [])
  // Passing the shared linear grain as a JSX map prop lets Fiber change
  // its color space, darkening the original houses even in AURA captures.
  const surface = useMemo(() => new THREE.MeshLambertMaterial({
    map: grain, vertexColors: true, side: THREE.DoubleSide,
  }), [grain])
  const elapsed = useRef(0)
  useEffect(() => () => surface.dispose(), [surface])
  useEffect(() => () => batch.dispose(), [batch])
  useEffect(() => {
    elapsed.current = 0
    batch.flutter(0)
  }, [batch, resetToken])
  useFrame((_, delta) => {
    if (paused || reducedMotion) return
    elapsed.current += Math.min(delta, .05)
    batch.flutter(elapsed.current)
  })
  return <group name="Lifeline scenery" userData={{ auraCaptureExclude: true }}>
    <mesh geometry={batch.staticGeometry} material={surface} receiveShadow />
    <mesh geometry={batch.flags}><meshBasicMaterial vertexColors side={THREE.DoubleSide} /></mesh>
    <mesh geometry={batch.sediment} renderOrder={1} receiveShadow>
      <meshPhongMaterial vertexColors transparent depthWrite={false} side={THREE.DoubleSide}
        specular="#26292c" shininess={48} />
    </mesh>
  </group>
})

export function ProceduralTerrainFallback() {
  const geometry = useMemo(createTerrainGeometry, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><meshStandardMaterial vertexColors color="#d9e0d2" roughness={1} /></mesh>
}

export function EnvironmentFallback({ onReady }: { onReady: () => void }) {
  useEffect(() => { onReady() }, [onReady])
  return <ProceduralTerrainFallback />
}

function InstanceBatch({ instances, geometry, material, shadow = false }: { instances: Instance[]; geometry: THREE.BufferGeometry; material: THREE.Material; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D(), color = new THREE.Color()
    instances.forEach((instance, index) => {
      dummy.position.set(...instance.position); dummy.scale.set(...instance.scale); dummy.rotation.set(...(instance.rotation ?? [0, 0, 0]))
      dummy.updateMatrix(); mesh.setMatrixAt(index, dummy.matrix)
      if (instance.color) mesh.setColorAt(index, color.set(instance.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // Bounds must be refreshed after population.
    mesh.computeBoundingSphere(); mesh.computeBoundingBox()
  }, [instances])
  if (!instances.length) return null
  return <instancedMesh ref={ref} args={[geometry, material, instances.length]} castShadow={shadow} receiveShadow userData={captureOccluder} />
}

function makeLogs(trees: Scatter[]): Instance[] {
  const pieces: Instance[] = []
  const segment = (x: number, z: number, bx: number, bz: number, width: number) => {
    const a = new THREE.Vector3(x, terrainHeight(x, z) + .16, z)
    const b = new THREE.Vector3(bx, terrainHeight(bx, bz) + .18, bz), direction = b.clone().sub(a)
    const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()))
    pieces.push({ position: a.add(b).multiplyScalar(.5).toArray() as Instance['position'], scale: [width, direction.length(), width], rotation: [rotation.x, rotation.y, rotation.z] })
  }
  trees.forEach(({ x, z, yaw, size: s }) => {
    segment(x, z, x + Math.cos(yaw) * 4 * s, z + Math.sin(yaw) * 4 * s, s)
    for (const side of [-1, 1]) {
      const bx = x + Math.cos(yaw) * 2.5 * s, bz = z + Math.sin(yaw) * 2.5 * s
      segment(bx, bz, bx + Math.cos(yaw + side * .8) * 1.4 * s, bz + Math.sin(yaw + side * .8) * 1.4 * s, s * .45)
    }
  })
  return pieces
}
function createResources(textures: THREE.Texture[], roadTextures: THREE.Texture[]) {
  textures.forEach((texture, index) => { configureTerrainTexture(texture, index % 3 === 0 ? 'color' : 'data'); texture.repeat.set(1, 1); texture.offset.set(0, 0) })
  roadTextures.forEach((texture, index) => { configureTerrainTexture(texture, index === 0 ? 'color' : 'data'); texture.repeat.set(1, 1) })
  const ground = createCinematicTerrainMaterial(textures), water = createWaterMaterial(ground.control)
  const roadMaterial = createRoadMaterial(roadTextures[0], roadTextures[1], roadTextures[2])
  const footpaths = FOOTPATHS.map(path => createGroundRibbon(path, .56, .033, '#e8dcc2'))
  const footpathGeometry = mergeGeometries(footpaths)
  footpaths.forEach(geometry => geometry.dispose())
  const resources = {
    cover: createGroundCover(), terrain: createTerrainGeometry(), ground: ground.material, control: ground.control,
    trunk: new THREE.CylinderGeometry(.12, .22, 1, 7), rock: createBasaltGeometry(1), gravel: createBasaltGeometry(0), basalt: createBasaltMaterial(textures[9]), box: new THREE.BoxGeometry(1, 1, 1),
    bark: new THREE.MeshStandardMaterial({ color: '#635442', roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95 }),
    trackMaterial: roadMaterial,
    tracks: [...ROAD_PATHS.map((path, index) => createGroundRibbon(path, index < 3 ? 1.49 : .98, .055, '#fffaf2', true)), footpathGeometry],
    bankMaterial: createBankMaterial(textures[6], textures[7], textures[8], ground.control),
    ...createRiverBed(RIVER_PATH), water,
  }
  return resources
}
type Resources = ReturnType<typeof createResources>

function Forest({ resources }: { resources: Resources }) {
  const scatter = useMemo(() => ({
    rocks: makeRocks(scree.outcrops),
    gravel: makeRocks(scree.gravel),
    logs: makeLogs(valley.fallenTrees),
  }), [])
  return <>
    <InstanceBatch instances={scatter.rocks} geometry={resources.rock} material={resources.basalt} shadow />
    <InstanceBatch instances={scatter.gravel} geometry={resources.gravel} material={resources.basalt} />
    <InstanceBatch instances={scatter.logs} geometry={resources.trunk} material={resources.bark} />
  </>
}

function RiverFlow({ resources, reducedMotion }: { resources: Resources; reducedMotion: boolean }) {
  useFrame((_, delta) => { if (!reducedMotion) resources.water.time.value = (resources.water.time.value + Math.min(delta, .05)) % 4096 })
  return <>
    <mesh geometry={resources.banks} material={resources.bankMaterial} receiveShadow />
    <mesh geometry={resources.river} material={resources.water.material} userData={captureOccluder} receiveShadow />
  </>
}

function GroundLine({ points, color }: { points: Vec3[]; color: string }) {
  const line = useMemo(() => new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(p.x, p.y, p.z))), new THREE.LineBasicMaterial({ color })), [points, color])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  return <primitive object={line} userData={captureOccluder} />
}

function RoadsideDamage({ resources }: { resources: Resources }) {
  // Identical unlabelled roadside hardware: no hidden mission identities are exposed.
  const poles = useMemo(() => ROAD_PATHS.flatMap((road, roadIndex) => road.filter((_, i) => i > 8 && i < road.length - 8 && i % 17 === 0).map(p => {
    const x = p.x + 2.6, z = p.z - 2.8
    return { x, y: terrainHeight(x, z), z, damaged: roadIndex !== 2 }
  })).filter(p => !inProtectedArea(p, 2.2)), [])
  const wires = useMemo(() => poles.filter(p => p.damaged).slice(0, 4).map(p => Array.from({ length: 14 }, (_, i) => {
    const t = i / 13, x = p.x - Math.sin(.46) * 2.8 + t * 4, z = p.z + t * 1.6, ground = terrainHeight(x, z)
    const topY = p.y + Math.cos(.46) * 2.8
    return { x, y: Math.max(ground + .08, ground + .08 + Math.pow(1 - t, 3) * (topY - ground - .08)), z }
  })).filter(wire => wire.every(p => !inProtectedArea(p, .5))), [poles])
  const batches = useMemo(() => {
    const shafts: Instance[] = [], hardware: Instance[] = []
    poles.forEach((p, i) => {
      const lean = p.damaged ? .46 : .04
      shafts.push({ position: [p.x - Math.sin(lean) * 1.55, p.y + Math.cos(lean) * 1.55, p.z], scale: [.45, 3.1, .45], rotation: [0, 0, lean] })
      hardware.push({ position: [p.x - Math.sin(lean) * 2.8, p.y + Math.cos(lean) * 2.8, p.z], scale: [.85, .08, .09], rotation: [0, i * .7, lean], color: '#565e55' })
    })
    ROAD_PATHS.forEach(road => road.forEach((p, i) => {
      if (i % 8 || inProtectedArea({ x: p.x - 1.8, z: p.z }, .5)) return
      hardware.push({ position: [p.x - 1.8, terrainHeight(p.x - 1.8, p.z) + .28, p.z], scale: [.12, .55, .12], rotation: [0, i * .1, i % 5 === 0 ? .55 : 0], color: i % 2 ? '#a59b79' : '#777d6e' })
    }))
    const debris = LANDSLIDES.map(scar => scar.path[scar.path.length - 1]).filter(p => !inProtectedArea(p, 1.3)).map(p => ({ position: [p.x, terrainHeight(p.x, p.z) + .2, p.z], scale: [1.05, .35, .7], color: '#8a806a' } as Instance))
    return { shafts, hardware, debris }
  }, [poles])
  return <group>
    <InstanceBatch instances={batches.shafts} geometry={resources.trunk} material={resources.bark} />
    <InstanceBatch instances={batches.hardware} geometry={resources.box} material={resources.stone} />
    <InstanceBatch instances={batches.debris} geometry={resources.rock} material={resources.stone} />
    {wires.map((points, i) => <GroundLine key={i} points={points} color="#474d43" />)}
  </group>
}

/** Rendering only; all scenery is non-collidable and independent of radio obstacles. */
export const DisasterEnvironment = memo(function DisasterEnvironment({ reducedMotion, onReady }: { reducedMotion: boolean; onReady: () => void }) {
  const textures = useLoader(TextureLoader, texturePaths)
  const roadTextures = useLoader(TextureLoader, roadTexturePaths)
  const resources = useMemo(() => createResources(textures, roadTextures), [textures, roadTextures])
  useEffect(() => () => {
    resources.cover.dispose(); resources.terrain.dispose(); resources.ground.dispose(); resources.control.dispose()
    resources.trunk.dispose(); resources.rock.dispose(); resources.gravel.dispose(); resources.basalt.dispose(); resources.box.dispose()
    resources.bark.dispose(); resources.stone.dispose(); resources.trackMaterial.dispose(); resources.bankMaterial.dispose()
    resources.tracks.forEach(g => g.dispose()); resources.banks.dispose(); resources.river.dispose(); resources.water.material.dispose()
  }, [resources])
  return <group>
    <mesh geometry={resources.terrain} material={resources.ground} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
    {resources.tracks.map((geometry, i) => <mesh key={i} geometry={geometry} material={resources.trackMaterial} receiveShadow />)}
    <RiverFlow resources={resources} reducedMotion={reducedMotion} />
    <primitive object={resources.cover.group} dispose={null} />
    <Forest resources={resources} />
    <Vegetation onReady={onReady} />
    <RoadsideDamage resources={resources} />
  </group>
})

export function createEnvironmentReadiness(onReady: () => void) {
  const settled = new Set<'sky' | 'vegetation'>()
  let sent = false
  return (asset: 'sky' | 'vegetation') => {
    settled.add(asset)
    if (!sent && settled.size === 2) { sent = true; onReady() }
  }
}

export function EnvironmentAssets({ reducedMotion, onReady }: { reducedMotion: boolean; onReady: () => void }) {
  const settle = useMemo(() => createEnvironmentReadiness(onReady), [onReady])
  const skyReady = useCallback(() => settle('sky'), [settle]), vegetationReady = useCallback(() => settle('vegetation'), [settle])
  return <><MonsoonSky onReady={skyReady} /><DisasterEnvironment reducedMotion={reducedMotion} onReady={vegetationReady} /></>
}

// Shared with the operator comparison protocol.
const launch = launchPosition()
const reviewSite = (name: string, x: number, z: number, dx: number, dz: number, altitude: number) => ({
  name, position: [x + dx, terrainHeight(x, z) + altitude, z + dz], target: [x, terrainHeight(x, z) + 1.2, z],
})
export const ENVIRONMENT_REVIEW_POSES = [
  { name: 'spawn', position: [launch.x, launch.y + 5.2, launch.z + 10], target: [launch.x, launch.y, launch.z] },
  { name: 'low-flight', position: [4, terrainHeight(8, -8) + 7, 3], target: [8, terrainHeight(8, -8) + 1.5, -8] },
  { name: 'high-recon', position: [0, 65, 42], target: [0, 3, 0] },
  ...MISSION.villages.map(({ id, position }, i) => reviewSite(id, position.x, position.z, i === 1 ? 7 : 4, i === 2 ? -30 : 25, 19)),
  reviewSite('relay', RELAY_CLEARINGS[0].x, RELAY_CLEARINGS[0].z, 4, 11, 9),
] as const
