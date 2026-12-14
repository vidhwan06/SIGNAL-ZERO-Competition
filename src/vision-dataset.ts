import * as THREE from 'three'
import { MISSION, terrainHeight } from './mission'

export type DatasetSplit = 'train' | 'validation' | 'test'
export type CaptureRole = 'negative' | 'multiple' | 'clipped' | 'occlusion' | 'random'
export type Pose = { position: [number, number, number]; target: [number, number, number]; fov: number; yaw: number; distance: number; height: number }
export type PlannedFrame = { index: number; seed: number; split: DatasetSplit; group: number; role: CaptureRole; pose: Pose; scene: { ambient: number; directional: number; direction: [number, number, number]; foliageSeed: number } }
export type NormalizedBox = { x: number; y: number; width: number; height: number; clipped: boolean }
export type BoxProjection = NormalizedBox | null

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const randomFor = (seed: number) => {
  let value = seed >>> 0
  return () => { value = (value + 0x6D2B79F5) | 0; let t = value; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const hashSeed = (seed: number, index: number, attempt: number) => Math.imul(seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(attempt + 1, 0x85ebca6b), 0x27d4eb2d) >>> 0
const roles: CaptureRole[] = ['negative', 'negative', 'multiple', 'multiple', 'clipped', 'clipped', 'occlusion', 'occlusion', 'random', 'random']

export function splitForGroup(group: number, groupCount: number): DatasetSplit {
  const trainGroups = Math.floor(groupCount * .7), validationGroups = Math.floor(groupCount * .2)
  return group < trainGroups ? 'train' : group < trainGroups + validationGroups ? 'validation' : 'test'
}

function makePose(role: CaptureRole, random: () => number, attempt: number): Pose {
  const fov = 52, yaw = random() * Math.PI * 2
  const village = MISSION.villages[Math.floor(random() * MISSION.villages.length)]
  const groundY = terrainHeight(village.position.x, village.position.z)
  if (role === 'negative') {
    const x = -18 + random() * 36, z = MISSION.bounds - 22, fromZ = z - 45
    const target: [number, number, number] = [x, terrainHeight(x, z) + 8, z]
    return { position: [x + (random() - .5) * 8, target[1] + 8, fromZ], target, fov, yaw: 0, distance: z - fromZ, height: 8 }
  }
  if (role === 'multiple') {
    const { x, z } = village.position
    const target: [number, number, number] = [x, groundY, z]
    const height = 40 + random() * 16, angle = random() * Math.PI * 2
    const position: [number, number, number] = [x + Math.sin(angle) * 13, groundY + height, z + Math.cos(angle) * 13]
    return { position, target, fov, yaw: angle, distance: height + 1, height }
  }
  if (role === 'clipped') {
    const horizontal = 18 + random() * 10, height = 9 + random() * 8
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const slant = Math.hypot(horizontal, height), halfFrameWidth = slant * Math.tan(THREE.MathUtils.degToRad(fov / 2))
    const edgeOffset = halfFrameWidth * (.94 + random() * .04)
    const target = new THREE.Vector3(village.position.x, groundY + 1.2, village.position.z).addScaledVector(right, -edgeOffset)
    const position = target.clone().add(new THREE.Vector3(Math.sin(yaw) * horizontal, height, Math.cos(yaw) * horizontal))
    return { position: position.toArray() as [number, number, number], target: target.toArray() as [number, number, number], fov, yaw, distance: horizontal, height }
  }
  if (role === 'occlusion') {
    const horizontal = 9 + random() * 17, height = 3.5 + random() * 4.5
    const target: [number, number, number] = [village.position.x, groundY + 1.3, village.position.z]
    const position: [number, number, number] = [target[0] + Math.sin(yaw) * horizontal, target[1] + height, target[2] + Math.cos(yaw) * horizontal]
    return { position, target, fov, yaw, distance: horizontal, height }
  }
  const targetX = village.position.x + (random() - .5) * 38, targetZ = village.position.z + (random() - .5) * 38
  const target: [number, number, number] = [targetX, terrainHeight(targetX, targetZ) + random() * 5, targetZ]
  const horizontal = 12 + random() * 58, height = 5 + random() * 33
  const position: [number, number, number] = [target[0] + Math.sin(yaw) * horizontal, target[1] + height, target[2] + Math.cos(yaw) * horizontal]
  return { position, target, fov, yaw, distance: horizontal, height: attempt ? height + attempt * .01 : height }
}

export function generateDatasetPlan(seed: number, count = 100): PlannedFrame[] {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be an unsigned 32-bit integer')
  if (!Number.isInteger(count) || count < 50 || count > 100 || count % 10 !== 0) throw new RangeError('Pilot image count must be 50–100 and divisible by 10')
  const groups = count / 10
  return Array.from({ length: count }, (_, index) => {
    const group = Math.floor(index / 10), local = index % 10, frameSeed = hashSeed(seed, index, 0), random = randomFor(frameSeed)
    const role = roles[local]
    const sceneRandom = randomFor(hashSeed(seed, group, 731))
    const scene = { ambient: .69 + sceneRandom() * .14, directional: 1.95 + sceneRandom() * .5,
      direction: [30 + sceneRandom() * 10, 47 + sceneRandom() * 14, -25 + sceneRandom() * 12] as [number, number, number], foliageSeed: 1729 }
    return { index, seed: frameSeed, split: splitForGroup(group, groups), group, role, pose: makePose(role, random, 0), scene }
  })
}

export function retryPose(frame: PlannedFrame, attempt: number): Pose {
  if (!Number.isInteger(attempt) || attempt < 0) throw new RangeError('Attempt must be a non-negative integer')
  return makePose(frame.role, randomFor(hashSeed(frame.seed, frame.index, attempt)), attempt)
}

const cornersOf = (box: THREE.Box3) => {
  const { min, max } = box
  return [
    new THREE.Vector3(min.x, min.y, min.z), new THREE.Vector3(max.x, min.y, min.z), new THREE.Vector3(min.x, max.y, min.z), new THREE.Vector3(max.x, max.y, min.z),
    new THREE.Vector3(min.x, min.y, max.z), new THREE.Vector3(max.x, min.y, max.z), new THREE.Vector3(min.x, max.y, max.z), new THREE.Vector3(max.x, max.y, max.z),
  ]
}
const boxEdges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]] as const

/** Project a world-space geometry bound, clip it at the camera near plane and image edges. */
export function projectBoundingBox(box: THREE.Box3, camera: THREE.Camera, width: number, height: number): BoxProjection {
  if (!(width > 0 && height > 0) || !Number.isFinite(width + height) || box.isEmpty()) return null
  camera.updateMatrixWorld(true)
  const near = camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera ? camera.near : .1
  const viewCorners = cornersOf(box).map(point => point.applyMatrix4(camera.matrixWorldInverse))
  const points = viewCorners.filter(point => point.z <= -near)
  for (const [aIndex, bIndex] of boxEdges) {
    const a = viewCorners[aIndex], b = viewCorners[bIndex], aIn = a.z <= -near, bIn = b.z <= -near
    if (aIn === bIn) continue
    const t = (-near - a.z) / (b.z - a.z)
    points.push(a.clone().lerp(b, t))
  }
  if (!points.length) return null
  const projected = points.map(point => point.clone().applyMatrix4(camera.projectionMatrix))
  const raw = { left: Math.min(...projected.map(p => p.x)), right: Math.max(...projected.map(p => p.x)), bottom: Math.min(...projected.map(p => p.y)), top: Math.max(...projected.map(p => p.y)) }
  if (raw.right < -1 || raw.left > 1 || raw.top < -1 || raw.bottom > 1) return null
  const left = clamp(raw.left, -1, 1), right = clamp(raw.right, -1, 1), bottom = clamp(raw.bottom, -1, 1), top = clamp(raw.top, -1, 1)
  const x = (left + right + 2) / 4, y = (2 - top - bottom) / 4, boxWidth = (right - left) / 2, boxHeight = (top - bottom) / 2
  if (![x, y, boxWidth, boxHeight].every(Number.isFinite) || boxWidth <= 0 || boxHeight <= 0) return null
  return { x, y, width: boxWidth, height: boxHeight, clipped: raw.left < -1 || raw.right > 1 || raw.bottom < -1 || raw.top > 1 }
}

export function formatYoloBox(box: NormalizedBox, classId = 0): string {
  const values = [box.x, box.y, box.width, box.height]
  if (!Number.isInteger(classId) || classId < 0 || !values.every(Number.isFinite) || box.x < 0 || box.x > 1 || box.y < 0 || box.y > 1 || box.width <= 0 || box.width > 1 || box.height <= 0 || box.height > 1 || box.x - box.width / 2 < -1e-6 || box.x + box.width / 2 > 1 + 1e-6 || box.y - box.height / 2 < -1e-6 || box.y + box.height / 2 > 1 + 1e-6) throw new RangeError('Invalid normalized bounding box')
  return `${classId} ${box.x.toFixed(6)} ${box.y.toFixed(6)} ${box.width.toFixed(6)} ${box.height.toFixed(6)}`
}
