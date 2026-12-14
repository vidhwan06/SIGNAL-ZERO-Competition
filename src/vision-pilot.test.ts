import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { planPilot, pilotCandidate, pilotRejection, pilotSplit, PILOT_LIMITS } from './vision-pilot'
import type { TrainingAnnotations } from './vision-annotations'
import { captureRunPlan, runRepresentativePilot } from '../scripts/vision-pilot-client.js'

describe('representative offline planner', () => {
  it('permits ImageBitmapLoader blob fetches in capture CSP without allowing remote connections', () => {
    const source = readFileSync(new URL('../scripts/generate-vision-pilot.mjs', import.meta.url), 'utf8')
    const policy = source.match(/'Content-Security-Policy': "([^"]+)"/)![1]
    const connect = policy.split(';').map(s => s.trim()).find(s => s.startsWith('connect-src'))!
    expect(connect.split(/\s+/)).toEqual(['connect-src', "'self'", 'blob:'])
    expect(policy).toContain("img-src 'self' blob: data:")
    expect(source).not.toContain('--disable-web-security')
    expect(readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8')).not.toContain('Content-Security-Policy')
  })
  it('bounds smoke mode independently without changing the full deterministic plan or quotas', () => {
    const full = captureRunPlan(20261213), smoke = captureRunPlan(20261213, true)
    expect(full.plan).toEqual(planPilot(20261213))
    expect(full.totalAttempts).toBe(600); expect(full.attemptsPerFrame).toBe(8)
    expect(smoke.plan.map(s => s.index)).toEqual([0, 1, 2, 3, 5, 22])
    expect(smoke.plan.every(s => full.plan.some(f => JSON.stringify(f) === JSON.stringify(s)))).toBe(true)
    expect(smoke.attemptsPerFrame).toBe(1); expect(smoke.totalAttempts).toBe(6)
    expect(PILOT_LIMITS.images).toBe(150)
  })
  it('is deterministic, versioned and bounded, with exact class quotas', () => {
    const plan = planPilot(1729)
    expect(plan).toEqual(planPilot(1729))
    expect(plan).not.toEqual(planPilot(1730))
    expect(plan).toHaveLength(150)
    expect(plan.filter(s => s.expected === 'positive')).toHaveLength(110)
    expect(plan.filter(s => s.expected === 'negative')).toHaveLength(40)
    expect(new Set(plan.filter(s => s.expected === 'positive').map(s => s.house)).size).toBe(3)
    for (const slot of plan) {
      expect(pilotCandidate(slot, 0)).toEqual(pilotCandidate(slot, 0))
      expect(pilotCandidate(slot, 0)).not.toEqual(pilotCandidate(slot, 1))
      expect(() => pilotCandidate(slot, PILOT_LIMITS.attemptsPerFrame)).toThrow()
    }
    expect(() => planPilot(-1)).toThrow()
  })
  it('keeps complete routes in one split and interleaves adjacent captures', () => {
    const plan = planPilot(42), counts = { train: 0, validation: 0, test: 0 }
    for (let session = 0; session < 30; session++) {
      const slots = plan.filter(s => s.sceneGroup === session)
      expect(slots).toHaveLength(5)
      expect(new Set(slots.map(s => s.split))).toEqual(new Set([pilotSplit(session)]))
    }
    plan.forEach((s, i) => { counts[s.split]++; if (i) expect(s.session).not.toBe(plan[i - 1].session) })
    expect(counts).toEqual({ train: 105, validation: 25, test: 20 })
  })
  it('uses actual settled chase offsets and bounded accepted lighting', () => {
    for (const slot of planPilot(42)) {
      const c = pilotCandidate(slot, 0)
      expect(c.scene.ambient).toBeGreaterThanOrEqual(.27 * .94)
      expect(c.scene.ambient).toBeLessThanOrEqual(.27 * 1.06)
      expect(c.pose.fov).toBe(52)
      if (slot.role === 'chase') {
        expect(c.pose.position[1] - c.pose.target[1]).toBeCloseTo(5.2)
        expect(Math.hypot(c.pose.position[0] - c.pose.target[0], c.pose.position[2] - c.pose.target[2])).toBeCloseTo(10)
      }
      if (slot.expected === 'negative') expect(c.pose.position[1]).toBeGreaterThan(c.pose.target[1])
    }
  })
  it('quarantines any ambiguous owner, including otherwise positive frames', () => {
    const slot = planPilot(42)[0]
    const data: TrainingAnnotations = { policy: 'projected-triangles-amodal-v2', status: 'ambiguous', labels: [], candidates: [{ buildingIndex: 1, box: null, reason: 'fog' }] }
    expect(pilotRejection(slot, data)).toBe('ambiguous')
    expect(pilotRejection(slot, { ...data, status: 'positive' })).toBe('ambiguous')
    expect(pilotRejection(slot, { ...data, status: 'negative', candidates: [] })).toBe('composition-status')
  })
  it('streams one frame at a time, stops at the global retry bound and restores fog (mock transport; no browser)', async () => {
    const scene = new THREE.Scene(), fog = new THREE.Fog('#93acb3', 17, 285)
    scene.fog = fog; scene.environment = new THREE.Texture()
    const house = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial())
    house.userData.auraBuilding = true; scene.add(house)
    const camera = new THREE.PerspectiveCamera(52, 16 / 9, .1, 1000)
    let metadata = 0, images = 0, result: Record<string, unknown> | null = null
    const render = vi.fn(async () => ({ blob: new Blob(['synthetic unit test, not PNG']), training: { policy: 'projected-triangles-amodal-v2', status: 'negative', labels: [], candidates: [] } }))
    vi.stubGlobal('navigator', { userAgent: 'unit-test/no-browser' })
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { callback(); return 1 })
    vi.stubGlobal('fetch', async (url: string, init: { body: string | Blob }) => {
      if (url.endsWith('metadata')) metadata++
      if (url.endsWith('image')) { images++; return new Response(JSON.stringify({ accepted: false, reason: 'synthetic-rejection' })) }
      if (url.endsWith('finish')) result = JSON.parse(String(init.body))
      return new Response('{}')
    })
    try {
      await runRepresentativePilot({ render, rendererInfo: () => ({}) }, { scene, camera, THREE,
        gl: { getContext: () => ({ getError: () => 0, isContextLost: () => false, getExtension: () => null }) } },
      { prefix: '/test/', seed: 42 }, { glErrors: [], assetFallbacks: [] })
      expect(render).toHaveBeenCalledTimes(600)
      expect(metadata).toBe(600); expect(images).toBe(600)
      expect(result).toMatchObject({ attempts: 600, boundsUnchanged: true, failure: null })
      expect(scene.fog).toBe(fog)
    } finally {
      vi.unstubAllGlobals(); house.geometry.dispose(); (house.material as THREE.Material).dispose(); scene.environment.dispose()
    }
  })
  it('captures only six smoke frames plus one live view, and still refuses texture failures', async () => {
    const scene = new THREE.Scene(), fog = new THREE.Fog('#93acb3', 17, 285)
    scene.fog = fog; scene.environment = new THREE.Texture()
    const house = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial())
    house.userData.auraBuilding = true; scene.add(house)
    const camera = new THREE.PerspectiveCamera(52, 16 / 9, .1, 1000), pauseGameplay = vi.fn()
    const render = vi.fn(async () => ({ blob: new Blob(['mock']), training: { policy: 'projected-triangles-amodal-v2', status: 'positive', labels: [], candidates: [] } }))
    const api = { render, rendererInfo: () => ({}), cameraInfo: () => ({}), captureLive: vi.fn(async () => new Blob(['mock-live'])) }
    const world = { scene, camera, THREE, pauseGameplay, gl: { getContext: () => ({ getError: () => 0, isContextLost: () => false, getExtension: () => null }) } }
    const finishes: Array<{ failure: string | null; attempts: number }> = [], uploads: string[] = []
    vi.stubGlobal('navigator', { userAgent: 'unit-test/no-browser' })
    vi.stubGlobal('fetch', async (url: string, init: { body: string | Blob }) => {
      uploads.push(url)
      if (url.endsWith('finish')) finishes.push(JSON.parse(String(init.body)))
      return new Response(JSON.stringify(url.endsWith('image') ? { accepted: true } : {}))
    })
    try {
      await runRepresentativePilot(api, world, { prefix: '/test/', seed: 42, smoke: true }, { glErrors: [], assetFallbacks: [] })
      expect(render).toHaveBeenCalledTimes(6); expect(api.captureLive).toHaveBeenCalledTimes(1)
      expect(pauseGameplay).toHaveBeenCalledTimes(1)
      expect(uploads.filter(u => u.endsWith('image'))).toHaveLength(6)
      expect(finishes[0]).toMatchObject({ attempts: 6, failure: null, runKind: 'capture-smoke-only' })
      render.mockClear(); api.captureLive.mockClear()
      await runRepresentativePilot(api, world, { prefix: '/test/', seed: 42, smoke: true },
        { glErrors: [], assetFallbacks: ["THREE.GLTFLoader: Couldn't load texture blob:test"] })
      expect(render).not.toHaveBeenCalled(); expect(api.captureLive).not.toHaveBeenCalled()
      expect(finishes[1].failure).toContain('Asset fallback or WebGL error')
      expect(finishes[1].attempts).toBe(0)
      await runRepresentativePilot(api, world, { prefix: '/test/', seed: 42, smoke: true, expectedEmbeddedImages: 18, expectedModels: 6 },
        { glErrors: [], assetFallbacks: [], loadedModels: [] })
      expect(render).not.toHaveBeenCalled(); expect(api.captureLive).not.toHaveBeenCalled()
      expect(finishes[2].failure).toContain('Incomplete decoded GLTF texture/model inventory')
      expect(scene.fog).toBe(fog)
    } finally {
      vi.unstubAllGlobals(); house.geometry.dispose(); (house.material as THREE.Material).dispose(); scene.environment.dispose()
    }
  })
})
