import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'
import { planPilot, pilotCandidate } from './vision-pilot'
import { MISSION, terrainHeight } from './mission'
import { recoveryCandidates } from '../scripts/vision-recovery-client.js'
import { runRepresentativePilot } from '../scripts/vision-pilot-client.js'

const missing = [25, 33, 39, 51, 59, 72, 78, 83, 107, 117, 120, 132, 138]
function fixture() {
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog('#93acb3', 17, 285); scene.environment = new THREE.Texture()
  for (const site of MISSION.villages) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.3, 2.5), new THREE.MeshBasicMaterial())
    mesh.position.set(site.position.x, terrainHeight(site.position.x, site.position.z) + 1.15, site.position.z)
    mesh.userData.auraBuilding = true; scene.add(mesh)
  }
  return { scene, THREE, camera: new THREE.PerspectiveCamera(52, 16 / 9, .1, 1000),
    gl: { getContext: () => ({ getError: () => 0, isContextLost: () => false, getExtension: () => null }) } }
}
function dispose(world: ReturnType<typeof fixture>) {
  world.scene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose() } })
  world.scene.environment!.dispose()
}

describe('missing-slot-only deterministic recovery (CPU/mock only)', () => {
  it('re-evaluates archived retry slots against the expanded scene and flight limits', () => {
    const plan = planPilot(20261213)
    const candidates = plan.flatMap(slot => Array.from({ length: 8 }, (_, i) => pilotCandidate(slot, i)))
    for (const c of candidates) {
      const [x, y, z] = c.pose.position, [tx, ty, tz] = c.pose.target
      const agl = y - terrainHeight(x, z), droneAgl = ty - terrainHeight(tx, tz)
      expect(c.legal).toBe(Math.max(Math.abs(x), Math.abs(z)) <= MISSION.bounds && agl >= 1.1 && agl <= 53.2
        && (c.role !== 'chase' || (droneAgl >= 1.1 && droneAgl <= 48)))
    }
    expect(candidates.some(c => !c.legal)).toBe(true)
    expect(candidates.some(c => c.legal && Math.max(Math.abs(c.pose.position[0]), Math.abs(c.pose.position[2])) > 89)).toBe(true)
  })
  it('preserves all original categories, splits, session and seed identities', () => {
    const plan = planPilot(20261213), slots = plan.filter(s => missing.includes(s.index))
    expect(slots.filter(s => s.expected === 'positive')).toHaveLength(9)
    expect(slots.filter(s => s.expected === 'negative')).toHaveLength(4)
    expect(slots.filter(s => s.split === 'train')).toHaveLength(8)
    expect(slots.filter(s => s.split === 'validation')).toHaveLength(3)
    expect(slots.filter(s => s.split === 'test')).toHaveLength(2)
    for (const slot of slots) {
      for (const i of [0, 16, 63, 127]) {
        const c = pilotCandidate(slot, i, true)
        for (const key of Object.keys(slot)) expect(c[key]).toEqual(slot[key])
        expect(c).toEqual(pilotCandidate(slot, i, true))
      }
      expect(() => pilotCandidate(slot, 128, true)).toThrow()
      expect(() => pilotCandidate(slot, 8)).toThrow()
    }
  })
  it('preselects legal geometry candidates deterministically without mutating the scene/camera', () => {
    const world = fixture(), before = world.camera.matrixWorld.clone()
    let count = 0
    try {
      for (const slot of planPilot(20261213).filter(s => missing.includes(s.index))) {
        const candidates = recoveryCandidates(slot, world)
        expect(candidates).toEqual(recoveryCandidates(slot, world))
        expect(candidates.length).toBeLessThanOrEqual(16)
        count += candidates.length
        for (const [i, c] of candidates.entries()) {
          expect(c.legal).toBe(true); expect(c.attempt).toBe(i)
          expect(c.recovery.subSeed).toBe((slot.seed ^ Math.imul(c.recovery.poolIndex + 1, 0x85ebca6b) ^ 0x05b30001) >>> 0)
          if (slot.expected === 'negative') expect(c.feature.source).toBe('ROAD_PATHS')
        }
      }
      expect(count).toBeGreaterThan(0)
      expect(world.camera.matrixWorld.equals(before)).toBe(true)
    } finally { dispose(world) }
  })
  it('never requests preserved slots and respects a cumulative remaining attempt cap', async () => {
    const world = fixture(), indices: number[] = [], finishes: any[] = []
    const render = vi.fn(async () => ({ blob: new Blob(['mock, not a PNG']), training: { policy: 'projected-triangles-amodal-v2', status: 'ambiguous', labels: [], candidates: [] } }))
    vi.stubGlobal('navigator', { userAgent: 'unit/no-browser' })
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { callback(); return 1 })
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      if (url.endsWith('metadata')) indices.push(JSON.parse(init.body).index)
      if (url.endsWith('finish')) finishes.push(JSON.parse(init.body))
      return new Response(JSON.stringify(url.endsWith('image') ? { accepted: false } : {}))
    })
    try {
      await runRepresentativePilot({ render, rendererInfo: () => ({}) }, world,
        { prefix: '/test/', seed: 20261213, recovery: { missingSlots: missing, maxAttempts: 7 } },
        { glErrors: [], assetFallbacks: [] })
      expect(render).toHaveBeenCalledTimes(7)
      expect(indices.every(i => missing.includes(i))).toBe(true)
      expect(finishes[0]).toMatchObject({ attempts: 7, runKind: 'targeted-recovery', missedSlots: missing })
    } finally { vi.unstubAllGlobals(); dispose(world) }
  })
})
