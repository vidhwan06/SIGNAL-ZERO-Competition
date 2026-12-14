import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { formatYoloBox, generateDatasetPlan, projectBoundingBox } from './vision-dataset'

const camera = () => {
  const result = new THREE.PerspectiveCamera(52, 1, .1, 500)
  result.position.set(0, 0, 0); result.lookAt(0, 0, -1); result.updateMatrixWorld(true)
  return result
}

describe('AURA vision dataset helpers', () => {
  it('generates reproducible seeded plans with isolated trajectory-group splits', () => {
    const plan = generateDatasetPlan(20261211, 100)
    expect(generateDatasetPlan(20261211, 100)).toEqual(plan)
    expect(generateDatasetPlan(20261212, 100)).not.toEqual(plan)
    for (const group of new Set(plan.map(frame => frame.group))) expect(new Set(plan.filter(frame => frame.group === group).map(frame => frame.split)).size).toBe(1)
    expect(plan.filter(frame => frame.split === 'train')).toHaveLength(70)
    expect(plan.filter(frame => frame.split === 'validation')).toHaveLength(20)
    expect(plan.filter(frame => frame.split === 'test')).toHaveLength(10)
    for (const group of new Set(plan.map(frame => frame.group))) {
      const roles = plan.filter(frame => frame.group === group).map(frame => frame.role)
      expect(roles).toEqual(['negative', 'negative', 'multiple', 'multiple', 'clipped', 'clipped', 'occlusion', 'occlusion', 'random', 'random'])
    }
  })

  it('projects in-frame boxes into bounded normalized coordinates', () => {
    const box = projectBoundingBox(new THREE.Box3(new THREE.Vector3(-1, -1, -11), new THREE.Vector3(1, 1, -9)), camera(), 640, 640)
    expect(box).not.toBeNull()
    expect(box!.x).toBeCloseTo(.5, 5); expect(box!.y).toBeCloseTo(.5, 5)
    expect(box!.width).toBeGreaterThan(0); expect(box!.height).toBeGreaterThan(0)
    expect(box!.x - box!.width / 2).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width / 2).toBeLessThanOrEqual(1)
    expect(box!.clipped).toBe(false)
  })

  it('clips partial image-edge bounds, rejects off-frame and behind-camera bounds', () => {
    const view = camera()
    const edge = projectBoundingBox(new THREE.Box3(new THREE.Vector3(4.3, -.5, -10.5), new THREE.Vector3(5.3, .5, -9.5)), view, 640, 640)
    expect(edge).not.toBeNull(); expect(edge!.clipped).toBe(true)
    expect(edge!.x + edge!.width / 2).toBeLessThanOrEqual(1)
    expect(projectBoundingBox(new THREE.Box3(new THREE.Vector3(20, -1, -11), new THREE.Vector3(22, 1, -9)), view, 640, 640)).toBeNull()
    expect(projectBoundingBox(new THREE.Box3(new THREE.Vector3(-1, -1, 2), new THREE.Vector3(1, 1, 3)), view, 640, 640)).toBeNull()
  })

  it('handles a geometry bound crossing the camera near plane', () => {
    const box = projectBoundingBox(new THREE.Box3(new THREE.Vector3(-.01, -.01, -.3), new THREE.Vector3(.01, .01, .2)), camera(), 640, 640)
    expect(box).not.toBeNull(); expect(box!.clipped).toBe(false)
    expect([box!.x, box!.y, box!.width, box!.height].every(Number.isFinite)).toBe(true)
  })

  it('formats valid YOLO rows and rejects invalid or non-finite annotations', () => {
    expect(formatYoloBox({ x: .5, y: .5, width: .4, height: .2 })).toBe('0 0.500000 0.500000 0.400000 0.200000')
    expect(() => formatYoloBox({ x: NaN, y: .5, width: .2, height: .2 })).toThrow(RangeError)
    expect(() => formatYoloBox({ x: .99, y: .5, width: .2, height: .2 })).toThrow(RangeError)
    expect(() => formatYoloBox({ x: .5, y: .5, width: 0, height: .2 })).toThrow(RangeError)
  })

  it('rejects invalid pilot sizes and seeds', () => {
    expect(() => generateDatasetPlan(1, 101)).toThrow(RangeError)
    expect(() => generateDatasetPlan(1, 40)).toThrow(RangeError)
    expect(() => generateDatasetPlan(-1, 100)).toThrow(RangeError)
  })
})
