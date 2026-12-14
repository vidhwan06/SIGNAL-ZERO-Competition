/** Offline-only SZ-05B.2 planner. The historical UI planner remains unchanged. */
import { MISSION, terrainHeight } from './mission'
import { withinFlightBounds } from './world'
import { WORLD_LIGHTING } from './environment/atmosphere'
import { RIVER_PATH, ROAD_PATHS, seededRandom } from './environment/generation'
import { scree } from './environment/scree'
import { generateVegetation } from './environment/vegetation'
import type { DatasetSplit, Pose } from './vision-dataset'
import type { TrainingAnnotations } from './vision-annotations'

export const PILOT_VERSION = 'sz05b2-representative-v1'
export const PILOT_LIMITS = { images: 150, positives: 110, negatives: 40, attemptsPerFrame: 8, totalAttempts: 600, diskBytes: 2 * 1024 ** 3 }
export type PilotRole = 'near' | 'medium' | 'distant' | 'clipped' | 'occlusion' | 'chase' | 'roads' | 'rocks' | 'riverbanks' | 'woodland' | 'roof-like-vegetation'
export type PilotSlot = { index: number; session: string; sceneGroup: number; split: DatasetSplit; expected: 'positive' | 'negative'; house: number; role: PilotRole; seed: number; heading: number }
const positiveRoles: PilotRole[] = ['near', 'medium', 'distant', 'clipped', 'occlusion', 'chase']
const negativeRoles: PilotRole[] = ['roads', 'rocks', 'riverbanks', 'woodland', 'roof-like-vegetation']
let vegetation: ReturnType<typeof generateVegetation> | undefined

export function pilotSplit(session: number): DatasetSplit {
  if (!Number.isInteger(session) || session < 0 || session >= 30) throw new RangeError('Expected session 0–29')
  // 22 positive sessions + 8 negative sessions, five frames each: 105/25/20.
  if (session < 22) return session < 15 ? 'train' : session < 19 ? 'validation' : 'test'
  return session < 28 ? 'train' : session === 28 ? 'validation' : 'test'
}

export function planPilot(seed: number): PilotSlot[] {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Expected uint32 seed')
  const random = seededRandom(seed)
  const sessions = Array.from({ length: 30 }, (_, group) => ({ seed: Math.floor(random() * 2 ** 32), heading: random() * Math.PI * 2, group }))
  // Round-robin sessions so adjacent captures are not neighboring trajectory samples.
  return Array.from({ length: 150 }, (_, index) => {
    const group = index % 30, step = Math.floor(index / 30), session = sessions[group]
    return { index, session: `${PILOT_VERSION}-${seed}-route-${group.toString().padStart(2, '0')}`, sceneGroup: group,
      split: pilotSplit(group), expected: group < 22 ? 'positive' : 'negative', house: group % 3,
      role: group < 22 ? positiveRoles[(step + group) % 6] : negativeRoles[(step + group) % 5],
      seed: (session.seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0, heading: session.heading + step * .67 }
  })
}

export function pilotCandidate(slot: PilotSlot, attempt: number, recoveryPool = false) {
  if (!Number.isInteger(attempt) || attempt < 0 || attempt >= (recoveryPool ? 128 : PILOT_LIMITS.attemptsPerFrame)) throw new RangeError('Retry bound exceeded')
  const random = seededRandom((slot.seed ^ Math.imul(attempt + 1, 0x85ebca6b) ^ (recoveryPool ? 0x05b30001 : 0)) >>> 0)
  const yaw = slot.heading + attempt * (recoveryPool ? 2.399963229728653 : .31) + (random() - .5) * .38
  const site = MISSION.villages[slot.house].position
  let x: number = site.x, z: number = site.z
  let distance = ({ near: 10, medium: 22, distant: 55, clipped: 15, occlusion: 20, chase: 18 } as Partial<Record<PilotRole, number>>)[slot.role] ?? 18
  distance *= .86 + random() * .28
  let height = slot.role === 'occlusion' ? 3 + random() * 2 : slot.role === 'near' ? 5 + random() * 3 : 9 + random() * 10
  // Recovery explores the full azimuth and several terrain-clearance tiers;
  // eligibility still comes exclusively from the existing annotator/writer.
  if (recoveryPool) height += (attempt % 4) * (slot.role === 'occlusion' ? 2 : 4)
  let feature: { x: number; z: number; source: string; index: number } | null = null
  if (slot.expected === 'negative') {
    const n = (slot.sceneGroup * 17 + Math.floor(slot.index / 30) * 23 + attempt * (recoveryPool ? 29 : 3))
    const river = RIVER_PATH[(n % (RIVER_PATH.length - 20)) + 10]
    const road = ROAD_PATHS[slot.sceneGroup % 3]
    let point = slot.role === 'roads' ? road[(n % (road.length - 20)) + 10] : river
    let source = slot.role === 'roads' ? 'ROAD_PATHS' : 'RIVER_PATH'
    let featureIndex = slot.role === 'roads' ? (n % (road.length - 20)) + 10 : (n % (RIVER_PATH.length - 20)) + 10
    if (slot.role === 'rocks') { featureIndex = n % scree.outcrops.length; point = scree.outcrops[featureIndex]; source = 'scree.outcrops' }
    if (slot.role === 'woodland' || slot.role === 'roof-like-vegetation') {
      vegetation ??= generateVegetation()
      featureIndex = n % vegetation.length; point = vegetation[featureIndex]; source = 'generateVegetation'
    }
    x = point.x; z = point.z
    feature = { x, z, source, index: featureIndex }
    height = 8 + random() * 10; distance = 12 + random() * 10
  }
  let target: [number, number, number] = [x, terrainHeight(x, z) + (slot.expected === 'positive' ? 1.25 : 0), z]
  if (slot.role === 'clipped') {
    // 16:9 horizontal frustum, not the old square-frame offset.
    const offset = Math.hypot(distance, height) * Math.tan(26 * Math.PI / 180) * 16 / 9 * (.96 + random() * .025)
    target = [target[0] - Math.cos(yaw) * offset, target[1], target[2] + Math.sin(yaw) * offset]
  }
  if (slot.role === 'chase') {
    // Exact settled gameplay chase geometry: drone target + rotated (0,5.2,10), FOV 52.
    // Put the building down the same sightline, beyond a legal airborne drone.
    const advance = distance - 10
    target = [x + Math.sin(yaw) * advance, terrainHeight(x, z) + 1.25 + advance * .52, z + Math.cos(yaw) * advance]
    height = 5.2; distance = 10
  }
  const position: [number, number, number] = [target[0] + Math.sin(yaw) * distance, target[1] + height, target[2] + Math.cos(yaw) * distance]
  const clearance = position[1] - terrainHeight(position[0], position[2])
  const droneClearance = target[1] - terrainHeight(target[0], target[2])
  const legal = withinFlightBounds(position[0], position[2]) && clearance >= 1.1 && clearance <= 53.2
    && (slot.role !== 'chase' || droneClearance >= 1.1 && droneClearance <= 48)
  const sessionRandom = seededRandom(slot.sceneGroup ^ 0x51a05b2)
  const factor = .94 + sessionRandom() * .12
  const scene = { ambient: WORLD_LIGHTING.ambient * factor, directional: WORLD_LIGHTING.directional * factor,
    direction: [...WORLD_LIGHTING.direction] as [number, number, number], foliageSeed: 1729,
    fog: [WORLD_LIGHTING.fog[0], WORLD_LIGHTING.fog[1] * (.94 + sessionRandom() * .12)] as [number, number] }
  const pose: Pose = { position, target, fov: 52, yaw, distance, height }
  return { ...slot, attempt, pose, scene, legal, feature }
}

/** Status/role gates never alter the accepted annotation thresholds. */
export function pilotRejection(slot: PilotSlot, annotations: TrainingAnnotations): string | null {
  if (annotations.policy !== 'projected-triangles-amodal-v2') return 'annotation-policy'
  if (annotations.status === 'ambiguous' || annotations.candidates.length) return 'ambiguous'
  if (annotations.status !== slot.expected) return 'composition-status'
  if (slot.expected === 'positive' && !annotations.labels.some(label => label.buildingIndex === slot.house)) return 'target-house'
  if (slot.role === 'clipped' && !annotations.labels.some(label => label.box.clipped)) return 'clipping-not-observed'
  if (slot.role === 'occlusion' && !annotations.labels.some(label => label.visibleSamples > 0 && label.occludedSamples > 0)) return 'external-occlusion-not-observed'
  return null
}
