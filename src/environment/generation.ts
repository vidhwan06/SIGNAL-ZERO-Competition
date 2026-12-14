import { CatmullRomCurve3, Vector3 } from 'three'
import { MISSION, terrainHeight, type Vec3 } from '../mission'
import { field } from './field'
import { SETTLEMENTS } from './settlementLayout'

// Rendering data only. Never imported by physics, radio propagation or intelligence.
export type GroundPoint = { x: number; z: number }
export type Scatter = Vec3 & { size: number; yaw: number; variant: number }
export type Scar = { path: GroundPoint[]; width: number }
export const VISUAL_SEED = 1729
export const VISUAL_LIMITS = { trees: 1050, rocks: 180, fallenTrees: 12 } as const
export const TREE_CROWN_RADIUS = 2.55
export const RELAY_CLEARINGS: readonly GroundPoint[] = [
  { x: 2, z: -40 }, { x: 24, z: -24 }, { x: -40, z: -24 },
  { x: -14, z: 48 }, { x: -26, z: -36 }, { x: 18, z: -26 },
  { x: -18, z: 46 }, { x: 12, z: 80 },
]
export const seededRandom = (seed: number) => {
  let value = seed >>> 0
  return () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296 }
}
export const distanceXZ = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z)
export function gradientAt(x: number, z: number) {
  const dx = (terrainHeight(x + .4, z) - terrainHeight(x - .4, z)) / .8
  const dz = (terrainHeight(x, z + .4) - terrainHeight(x, z - .4)) / .8
  return { dx, dz, slope: Math.hypot(dx, dz) }
}
export function segmentDistance(p: GroundPoint, a: GroundPoint, b: GroundPoint) {
  const dx = b.x - a.x, dz = b.z - a.z, lengthSq = dx * dx + dz * dz
  const t = lengthSq ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz)
}
export function pathDistance(p: GroundPoint, path: readonly GroundPoint[]) {
  let nearest = Infinity
  for (let i = 1; i < path.length; i++) nearest = Math.min(nearest, segmentDistance(p, path[i - 1], path[i]))
  return nearest
}
const samplePath = (points: number[][], segments: number) => new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z))).getPoints(segments).map(p => ({ x: p.x, z: p.z }))

// One continuous channel across the valley. The southern road passes through its shallow ford.
export const RIVER_PATH = samplePath([[-180, 31], [-152, 28], [-124, 10], [-96, -2], [-75, -5], [-45, 8],
  [-24, 13], [-3, 20], [19, 19], [47, 26], [75, 17], [105, 23], [140, 12], [180, 14]], 400)

// Primary tracks meet at the launch clearing. The short branches follow the house fronts.
export const ROAD_PATHS = [
  samplePath([[-153, -48], [-106, -38], [-81, -24], [-67, -26], [-52, -25], [-37, -24], [-21, -12], [-5, 4]], 200),
  samplePath([[-5, 4], [11, -9], [23, -20], [38, -29], [51, -34], [63, -34.5], [75, -33], [105, -44], [152, -55]], 220),
  samplePath([[-5, 4], [-6, 15], [-4, 24], [3, 44], [1, 56], [6, 66], [12, 73], [15, 78.5], [11, 83], [5, 87]], 112),
  samplePath([[6, 66], [10, 69], [18, 68], [22, 67], [25.3, 68.5]], 26),
  samplePath([[15, 78.5], [20, 79.4], [22, 79.4]], 12),
]

export const FOOTPATHS = SETTLEMENTS.flatMap(({ buildings }) => buildings.map(({ x, z, yaw, size }) => {
  const porch = { x: x + Math.sin(yaw) * size * 1.6, z: z + Math.cos(yaw) * size * 1.6 }
  const road = ROAD_PATHS.flat().reduce((best, point) =>
    distanceXZ(point, porch) < distanceXZ(best, porch) ? point : best)
  return samplePath([[porch.x, porch.z], [porch.x * .65 + road.x * .35, porch.z * .65 + road.z * .35], [road.x, road.z]], 8)
}))

function makeScars(): Scar[] {
  // Start uphill of damaged tracks, then integrate the *actual* downhill gradient.
  return [[0, 45], [1, 162], [2, 50]].map(([road, index]) => {
    let { x, z } = ROAD_PATHS[road][index]
    for (let step = 0; step < 7; step++) {
      const g = gradientAt(x, z), divisor = Math.max(.1, g.slope)
      const next = { x: x + g.dx / divisor, z: z + g.dz / divisor }
      if (gradientAt(next.x, next.z).slope < .22 || terrainHeight(next.x, next.z) <= terrainHeight(x, z)) break
      x = next.x; z = next.z
    }
    const path: GroundPoint[] = [{ x, z }]
    for (let step = 0; step < 25; step++) {
      const g = gradientAt(x, z)
      if (g.slope < .14) break
      const next = { x: x - g.dx / g.slope * .8, z: z - g.dz / g.slope * .8 }
      if (terrainHeight(next.x, next.z) >= terrainHeight(x, z)) break
      path.push(next); x = next.x; z = next.z
    }
    return { path, width: 3.15 }
  })
}
export const LANDSLIDES = makeScars()
const slideBounds = LANDSLIDES.map(({ path, width }) => ({
  x0: Math.min(...path.map(p => p.x)) - width * 1.5, x1: Math.max(...path.map(p => p.x)) + width * 1.5,
  z0: Math.min(...path.map(p => p.z)) - width * 1.5, z1: Math.max(...path.map(p => p.z)) + width * 1.5,
}))
export function scarWeight(x: number, z: number) {
  let weight = 0
  for (let s = 0; s < LANDSLIDES.length; s++) {
    const { x0, x1, z0, z1 } = slideBounds[s]
    if (x < x0 || x > x1 || z < z0 || z > z1) continue
    const scar = LANDSLIDES[s], edge = .86 + .27 * field(x * .79, z * .79)
    for (let i = 1; i < scar.path.length; i++) {
      const t = i / (scar.path.length - 1), width = scar.width * (.46 + t * .8) * edge
      const d = segmentDistance({ x, z }, scar.path[i - 1], scar.path[i]) / width
      weight = Math.max(weight, Math.max(0, 1 - d) * Math.min(1, t * 8))
    }
  }
  return weight
}

/** Wide visual-only launch/building clearings and direct first-flight corridors. */
export function inProtectedArea(p: GroundPoint, radius = 0) {
  if (distanceXZ(p, MISSION.base.position) < 11 + radius) return true
  if (SETTLEMENTS.some(({ buildings, court }) => distanceXZ(p, court) < 3.2 + radius
    || buildings.some(site => distanceXZ(p, site) < 2 * site.size + radius))) return true
  return RELAY_CLEARINGS.some(site => distanceXZ(p, site) < 5 + radius)
}
export function vegetationAllowed(p: GroundPoint, radius: number) {
  return !inProtectedArea(p, radius) && pathDistance(p, RIVER_PATH) > 3.3 + radius
    // Leave room for the trailing chase camera when approaching relay clearings.
    && RELAY_CLEARINGS.every(site => segmentDistance(p, site, { x: site.x, z: site.z + 10 }) > 2 + radius)
    && ROAD_PATHS.every(road => pathDistance(p, road) > 2.3 + radius)
    && LANDSLIDES.every(scar => pathDistance(p, scar.path) > scar.width + radius)
}
const scatter = (p: GroundPoint, random: () => number, size: number): Scatter => ({ ...p, y: terrainHeight(p.x, p.z), size, yaw: random() * Math.PI * 2, variant: Math.floor(random() * 3) })

export function generateEnvironment(seed = VISUAL_SEED) {
  const random = seededRandom(seed), trees: Scatter[] = [], rocks: Scatter[] = [], fallenTrees: Scatter[] = []
  // Old growth follows the valley shoulders and the upper side of the tracks.
  // Establish the largest crowns first, then fill the gaps with smaller trees.
  const clusters = [
    [-6, -17], [-23, -3], [15, -8], [20, -45], [-21, -35], [-51, -13], [15, 30],
    [-26, 24], [43, -22], [-40, 44], [4, -48], [45, 41], [-55, -52], [66, 4],
    ...Array.from({ length: 86 }, () => [(random() - .5) * (MISSION.bounds * 2 - 4), (random() - .5) * (MISSION.bounds * 2 - 4)]),
  ]
  const cells = new Map<number, Scatter[]>()
  const occupied = (p: GroundPoint, size: number) => {
    const cell = Math.floor(p.x / 10) * 32 + Math.floor(p.z / 10)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const nearby = cells.get(cell + i * 32 + j)
      if (nearby?.some(t => distanceXZ(p, t) < (size + t.size) * TREE_CROWN_RADIUS)) return true
    }
    return false
  }
  for (let attempt = 0; attempt < 12500 && trees.length < VISUAL_LIMITS.trees; attempt++) {
    const [cx, cz] = clusters[attempt % clusters.length], angle = random() * Math.PI * 2, r = Math.sqrt(random()) * 19
    const p = { x: cx + Math.cos(angle) * r, z: cz + Math.sin(angle) * r }
    const size = attempt < 900 ? 1.12 + random() * .74 : .68 + random() * .8
    if (Math.abs(p.x) > MISSION.bounds - 2 || Math.abs(p.z) > MISSION.bounds - 2 || occupied(p, size)) continue
    if (gradientAt(p.x, p.z).slope > .85 || !vegetationAllowed(p, size * TREE_CROWN_RADIUS)) continue
    trees.push(scatter(p, random, size))
    const cell = Math.floor(p.x / 10) * 32 + Math.floor(p.z / 10)
    cells.set(cell, [...(cells.get(cell) ?? []), trees[trees.length - 1]])
  }
  for (let attempt = 0; attempt < 1800 && rocks.length < VISUAL_LIMITS.rocks; attempt++) {
    const river = RIVER_PATH[Math.floor(random() * RIVER_PATH.length)]
    const useBank = attempt % 3 !== 0, side = random() < .5 ? -1 : 1
    const p = useBank ? { x: river.x + (random() - .5) * 3, z: river.z + side * (2.5 + random() * 1.8) }
      : { x: (random() - .5) * (MISSION.bounds * 2 - 18), z: (random() - .5) * (MISSION.bounds * 2 - 18) }
    const size = .18 + random() * .52
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > MISSION.bounds || inProtectedArea(p, size)
      || ROAD_PATHS.some(road => pathDistance(p, road) < 1.5 + size)) continue
    if (!useBank && scarWeight(p.x, p.z) < .2) continue
    rocks.push(scatter(p, random, size))
  }
  for (const scar of LANDSLIDES) for (let i = 0; i < 4; i++) {
    if (scar.path.length < 2) continue
    const k = Math.floor((scar.path.length - 2) * (.12 + i * .24))
    const a = scar.path[k], b = scar.path[k + 1]
    const p = { x: a.x + (random() - .5) * 3, z: a.z + (random() - .5) * 3 }
    if (inProtectedArea(p, 4.2) || pathDistance(p, RIVER_PATH) <= 5) continue
    const log = scatter(p, random, .62 + random() * .34)
    log.yaw = Math.atan2(b.z - a.z, b.x - a.x) + (random() - .5) * 1.8
    fallenTrees.push(log)
  }
  return { trees, rocks, fallenTrees }
}

// Smooth, deterministic colour detail; no height displacement or collision changes.
export function surfaceNoise(x: number, z: number) {
  return Math.sin(x * .43 + Math.sin(z * .27)) * .45 + Math.sin(z * .91 - x * .32) * .25 + Math.sin(x * 2.3 + z * 1.7) * .12
}

// Shared canopy footprints tie the forest floor to the same seeded woodland.
export const valley = generateEnvironment()
const canopyCells = new Map<number, Scatter[]>()
for (const tree of valley.trees) {
  const key = Math.floor(tree.x / 12) * 32 + Math.floor(tree.z / 12)
  canopyCells.set(key, [...(canopyCells.get(key) ?? []), tree])
}
export function forestCover(x: number, z: number) {
  let cover = 0
  const cx = Math.floor(x / 12), cz = Math.floor(z / 12)
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    for (const tree of canopyCells.get((cx + dx) * 32 + cz + dz) ?? []) {
      const radius = tree.size * TREE_CROWN_RADIUS
      const t = Math.min(1, Math.max(0, (radius + 2.6 - Math.hypot(x - tree.x, z - tree.z)) / (radius * .7 + 2.6)))
      cover += (1 - cover) * t * t * (3 - 2 * t)
    }
  }
  return cover + (1 - cover) * cover * (field(x * .44, z * .44) - .5) * .75
}
