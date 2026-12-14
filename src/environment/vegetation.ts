import * as THREE from 'three'
import { MISSION, terrainHeight } from '../mission'
import { WORLD } from '../world'
import { distanceXZ, generateEnvironment, gradientAt, seededRandom, TREE_CROWN_RADIUS, valley, vegetationAllowed, VISUAL_SEED, type GroundPoint } from './generation'
import { backdropHeight } from './atmosphere'
import { field } from './field'

export const VEGETATION_ASSETS = ['tree-01', 'tree-02', 'tree-03', 'tree-04', 'sapling-01', 'bush-01'] as const
export const VEGETATION_PATHS = VEGETATION_ASSETS.map(name => `/assets/environment/models/trees/${name}.glb`)
export const VEGETATION_BUDGET = { understory: 310 } as const
export type Plant = GroundPoint & { y: number; height: number; radius: number; yaw: number; asset: number; size: number }
export type PlantModel = { parts: { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[]; height: number; radius: number; bounds: THREE.Box3; dispose: () => void }

export function generateVegetation(seed = VISUAL_SEED): Plant[] {
  const random = seededRandom(seed + 53)
  const environment = seed === VISUAL_SEED ? valley : generateEnvironment(seed)
  const plants: Plant[] = environment.trees.map(t => ({ ...t, height: t.size * 7.3, radius: t.size * TREE_CROWN_RADIUS, asset: Math.floor(random() * 4) }))
  const trees = [...plants]
  for (let attempt = 0, added = 0; attempt < 1900 && added < VEGETATION_BUDGET.understory; attempt++) {
    const parent = trees[attempt % trees.length]
    if (!parent) break
    const angle = random() * Math.PI * 2, distance = parent.radius + 1.3 + random() * 3.8
    const x = parent.x + Math.sin(angle) * distance, z = parent.z + Math.cos(angle) * distance
    const asset = random() < .4 ? 4 : 5, size = .75 + random() * .65, radius = (asset === 4 ? 1.12 : .94) * size
    const point = { x, z }
    if (Math.abs(x) > MISSION.bounds - 4 || Math.abs(z) > MISSION.bounds - 4 || !vegetationAllowed(point, radius) || gradientAt(x, z).slope > .7) continue
    if (plants.some(other => distanceXZ(point, other) < radius + other.radius + .15)) continue
    plants.push({ x, z, y: terrainHeight(x, z), height: (asset === 4 ? 2.8 : 1.2) * size, radius, yaw: random() * Math.PI * 2, asset, size })
    added++
  }
  return plants
}

/** Continue wooded slopes beyond the flight grid using fixed source-model cards.
 * Jittered cells thin out on exposed spurs. Keep all roots off the playable mesh. */
export function generateFoothillForest(): Plant[] {
  const random = seededRandom(VISUAL_SEED + 97), trees: Plant[] = []
  const pitch = 6.5, edgeStart = WORLD.terrainHalfSize + 5, edgeEnd = edgeStart + 51
  const extent = Math.ceil((edgeEnd + 16) / pitch)
  for (let i = -extent; i <= extent; i++) for (let j = -extent; j <= extent; j++) {
    const x = (i + random() - .5) * pitch, z = (j + random() - .5) * pitch
    const edge = Math.max(Math.abs(x), Math.abs(z))
    if (edge < edgeStart || random() > field(x * .029, z * .029) * 1.55 - Math.max(0, edge - edgeEnd) * .029) continue
    const size = .95 + random() * .86
    trees.push({ x, z, y: backdropHeight(x, z), asset: Math.floor(random() * 4), size,
      yaw: random() * Math.PI * 2, height: size * 7.3, radius: size * 2.6 })
  }
  return trees
}

/** Failed assets use a surviving model of the same class first; null is an explicit empty-forest fallback. */
export function selectVegetationAsset(requested: number, available: readonly boolean[]) {
  if (available[requested]) return requested
  const preferred = requested < 4 ? [0, 1, 2, 3] : [4, 5]
  return [...preferred, 0, 1, 2, 3, 4, 5].find(index => available[index]) ?? null
}

// The six summer exports carry useful linear RGB tints but an unused, uniformly
// zero fourth component. GLTFLoader enables USE_COLOR_ALPHA for VEC4, so the
// standard shader would multiply every leaf texel's alpha by zero before MASK.
// Only repair this pack's sentinel. Preserve mixed alpha, UVs and texture cutouts.
function preparePlantColors(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const color = geometry.getAttribute('color')
  if (!(material instanceof THREE.MeshStandardMaterial) || !material.vertexColors || !material.map || color?.itemSize !== 4) return
  if (!/^(leaves_|bark_)/.test(material.name)) return
  for (let i = 0; i < color.count; i++) if (color.getW(i) !== 0) return
  for (let i = 0; i < color.count; i++) color.setW(i, 1)
  // Neutral bark scans use very different vertex values (0.20 to 0.82
  // mean red). Keep the grain and differences between species in wet light.
  if (material.name === 'bark_plane') material.color.setRGB(.35, .29, .23)
  else if (material.name === 'bark_beech') material.color.setRGB(.5, .45, .38)
  else if (material.name.startsWith('bark_')) material.color.setRGB(.86, .83, .79)
  else {
    const positions = geometry.getAttribute('position')
    geometry.computeBoundingBox()
    const bounds = geometry.boundingBox!
    // Cool, shadowed lower leaves and younger yellow-green shoots on top.
    // Bake this into the owned attributes for the forest and distant views.
    for (let i = 0; i < color.count; i++) {
      const t = THREE.MathUtils.smoothstep(positions.getY(i), bounds.min.y, bounds.max.y)
      color.setXYZ(i, color.getX(i) * (.28 + .49 * t), color.getY(i) * (.5 + .47 * t), color.getZ(i) * (.67 + .26 * t))
    }
  }
}

/** Apply the complete source hierarchy and anchor to the lowest wood, not a hanging leaf. */
export function preparePlantModel(root: THREE.Object3D): PlantModel {
  root.traverse(object => {
    if (object instanceof THREE.SkinnedMesh || object instanceof THREE.InstancedMesh) throw new Error('Vegetation requires static mesh primitives; unsupported embedded skin/instances')
  })
  root.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(root, true), size = bounds.getSize(new THREE.Vector3())
  if (![...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite) || size.y <= .001) throw new Error('Vegetation has invalid decoded bounds')
  const foot = new THREE.Vector3(), point = new THREE.Vector3()
  const wood = new THREE.Box3()
  root.traverse(object => {
    if (object instanceof THREE.Mesh && object.material.name?.startsWith('bark_')) wood.expandByObject(object, true)
  })
  const ground = wood.isEmpty() ? bounds.min.y : wood.min.y
  let count = 0
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    if (!wood.isEmpty() && !object.material.name?.startsWith('bark_')) return
    const positions = object.geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld)
      if (point.y < ground + size.y * .015) { foot.add(point); count++ }
    }
  })
  if (!count) throw new Error('Vegetation has no ground anchor')
  foot.multiplyScalar(1 / count); foot.y = ground
  const translation = new THREE.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z)
  const parts: PlantModel['parts'] = [], geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>()
  let radius = 0
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const geometry = object.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(translation, object.matrixWorld))
    if (!Array.isArray(object.material)) preparePlantColors(geometry, object.material)
    const positions = geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) radius = Math.max(radius, Math.hypot(positions.getX(i), positions.getZ(i)))
    geometry.computeBoundingBox(); geometry.computeBoundingSphere()
    parts.push({ geometry, material: object.material }); geometries.add(geometry); geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material)
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
    }
  })
  if (!parts.length || radius <= 0) { parts.forEach(part => part.geometry.dispose()); throw new Error('Vegetation contains no usable static mesh') }
  let disposed = false
  return { parts, height: bounds.max.y - ground, radius, bounds: bounds.clone().translate(foot.clone().negate()), dispose() {
    if (disposed) return
    disposed = true
    geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose()); disposePlantTextures(textures)
  } }
}

function disposePlantTextures(textures: Set<THREE.Texture>) {
  const images = new Set<{ close?: () => void }>()
  textures.forEach(texture => { if (texture.image) images.add(texture.image); texture.dispose() })
  images.forEach(image => image.close?.())
}

export const plantScale = (plant: Plant, model: PlantModel) => Math.min(plant.height / model.height, plant.radius / model.radius)

export function disposeLoadedPlant(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>()
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material)
      Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value) })
    }
  })
  geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose()); disposePlantTextures(textures)
}
