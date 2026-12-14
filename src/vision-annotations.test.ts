import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { captureVisible, collectTrainingAnnotations, projectBuildingGeometry } from './vision-annotations'
import { projectBoundingBox } from './vision-dataset'
import { createHouseFinish, createSettlement } from './environment/settlement'

function fixture() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 100)
  const building = new THREE.Group()
  building.userData.auraBuilding = true
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial())
  building.add(mesh); building.position.z = -10; scene.add(building)
  scene.updateMatrixWorld(true); camera.updateMatrixWorld(true)
  return { scene, camera, building, mesh }
}
const annotate = (f: ReturnType<typeof fixture>) => collectTrainingAnnotations(f.scene, f.camera, 1280, 720)

describe('image-grounded training annotations (historical bounds are independent)', () => {
  it('projects nested rotated geometry without transformed AABB inflation', () => {
    const f = fixture()
    f.mesh.geometry = new THREE.BoxGeometry(3, 1, .1).rotateY(-Math.PI / 4)
    f.mesh.rotation.y = Math.PI / 4
    const tight = projectBuildingGeometry(f.building, f.camera).box!
    const legacy = projectBoundingBox(new THREE.Box3().setFromObject(f.building), f.camera, 1280, 720)!
    expect(legacy.width).toBeGreaterThan(tight.width * 1.05)
    expect(tight.height).toBeLessThan(legacy.height)
  })
  it('handles perspective, nonuniform scale and complete ancestor transforms', () => {
    const f = fixture(), parent = new THREE.Group()
    f.scene.add(parent); parent.add(f.building); parent.position.x = 1; parent.scale.set(1.2, .8, 1)
    const before = Array.from(f.mesh.geometry.attributes.position.array)
    const box = projectBuildingGeometry(f.building, f.camera).box!
    expect(box.x).toBeGreaterThan(.5)
    expect(box.width * 1280).toBeGreaterThan(box.height * 720)
    expect(Array.from(f.mesh.geometry.attributes.position.array)).toEqual(before)
    f.building.position.z = -20
    expect(projectBuildingGeometry(f.building, f.camera).box!.width).toBeLessThan(box.width)
  })
  it('clips actual triangles at image edges', () => {
    const f = fixture(); f.building.position.x = 10
    const box = projectBuildingGeometry(f.building, f.camera).box!
    expect(box.clipped).toBe(true)
    expect(box.x + box.width / 2).toBeCloseTo(1)
    expect(box.width).toBeGreaterThan(0)
  })
  it('clips near-plane triangles and rejects behind-camera / far-plane geometry', () => {
    const f = fixture(); f.building.position.z = -.5
    const box = projectBuildingGeometry(f.building, f.camera).box!
    expect(box.clipped).toBe(true)
    expect([box.x, box.y, box.width, box.height].every(Number.isFinite)).toBe(true)
    f.building.position.z = 10
    expect(projectBuildingGeometry(f.building, f.camera).box).toBeNull()
    f.building.position.z = -110
    expect(projectBuildingGeometry(f.building, f.camera).box).toBeNull()
  })
  it('clips a triangle whose vertices all lie outside the image but cover its centre', () => {
    const f = fixture()
    f.mesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-100, -100, 0, 100, -100, 0, 0, 100, 0], 3))
    const box = projectBuildingGeometry(f.building, f.camera).box!
    expect(box.width).toBeCloseTo(1); expect(box.height).toBeCloseTo(1)
  })
  it('does not call self-occlusion external occlusion', () => {
    const result = annotate(fixture())
    expect(result.status).toBe('positive')
    expect(result.labels[0].visibleSamples).toBe(result.labels[0].totalSamples)
    expect(result.labels[0].occludedSamples).toBe(0)
  })
  it('detects genuine partial external occlusion, without enlarging the target box', () => {
    const f = fixture(), before = projectBuildingGeometry(f.building, f.camera).box
    const blocker = new THREE.Mesh(new THREE.BoxGeometry(.6, 3, .2), new THREE.MeshBasicMaterial())
    blocker.position.set(.5, 0, -5); f.scene.add(blocker)
    const result = annotate(f)
    expect(result.status).toBe('positive')
    expect(result.labels[0].occludedSamples).toBeGreaterThan(0)
    expect(result.labels[0].box).toEqual(before)
  })
  it('quarantines fully blocked in-frame buildings rather than creating negatives', () => {
    const f = fixture(), blocker = new THREE.Mesh(new THREE.BoxGeometry(5, 5, .1), new THREE.MeshBasicMaterial())
    blocker.position.z = -5; f.scene.add(blocker)
    expect(annotate(f).status).toBe('ambiguous')
    expect(annotate(f).candidates[0].reason).toContain('visible surface')
  })
  it('quarantines heavy haze and tiny targets rather than dropping their labels', () => {
    const f = fixture(); f.scene.fog = new THREE.Fog('#fff', 1, 8)
    expect(annotate(f).candidates[0].reason).toBe('heavy haze')
    f.scene.fog = null; f.building.scale.setScalar(.01)
    expect(annotate(f).candidates[0].reason).toContain('8 pixels')
  })
  it('returns separate labels for multiple owners, ignores unrelated geometry and excludes markers', () => {
    const f = fixture(), second = f.building.clone(true)
    second.position.x = 4; f.scene.add(second)
    const marker = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 1), new THREE.MeshBasicMaterial())
    marker.userData.auraCaptureExclude = true; marker.position.z = -3; f.building.add(marker)
    const result = annotate(f)
    expect(result.status).toBe('positive'); expect(result.labels).toHaveLength(2)
    expect(result.labels[0].box.x).toBeCloseTo(.5)
    expect(captureVisible(marker)).toBe(false)
  })
  it('treats an off-frame scene as negative, but invalid geometry as ambiguous', () => {
    const f = fixture(); f.building.position.x = 100
    expect(annotate(f).status).toBe('negative')
    f.mesh.geometry.attributes.position.setX(0, NaN)
    expect(annotate(f).status).toBe('ambiguous')
  })
  it('rejects invalid indices, missing positions and unsupported deformations', () => {
    const f = fixture(); f.mesh.geometry.setIndex([0, 1, 9999])
    expect(projectBuildingGeometry(f.building, f.camera).error).toContain('index')
    f.mesh.geometry = new THREE.BufferGeometry()
    expect(projectBuildingGeometry(f.building, f.camera).error).toContain('geometry')
    f.mesh.geometry = new THREE.BoxGeometry(); f.mesh.geometry.morphAttributes.position = [f.mesh.geometry.attributes.position]
    expect(projectBuildingGeometry(f.building, f.camera).error).toContain('deformed')
  })
  it('is deterministic and validates the requested image size', () => {
    const f = fixture()
    expect(annotate(f)).toEqual(annotate(f))
    expect(() => collectTrainingAnnotations(f.scene, f.camera, 0, 720)).toThrow(RangeError)
  })

  it('fails closed for singular cameras and ignores excluded/hidden geometry', () => {
    const f = fixture()
    f.camera.projectionMatrix.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    expect(annotate(f).status).toBe('ambiguous')
    f.camera.updateProjectionMatrix(); f.building.visible = false
    expect(annotate(f).status).toBe('negative')
  })

  it('keeps vertex projection tighter than legacy bounds at the three authored house rotations', () => {
    const finish = createHouseFinish(), measurements = []
    for (let i = 0; i < 3; i++) {
      const house = createSettlement(i, finish), camera = fixture().camera
      house.root.position.z = -15; house.root.updateMatrixWorld(true)
      const historical = new THREE.Box3().setFromObject(house.building)
      const exact = new THREE.Box3().setFromObject(house.building, true)
      const legacy = projectBoundingBox(historical, camera, 1280, 720)!
      const repaired = projectBuildingGeometry(house.building, camera).box!
      const oldSpan = historical.getSize(new THREE.Vector3()), span = exact.getSize(new THREE.Vector3())
      expect(oldSpan.x / span.x).toBeGreaterThan(1.6)
      expect(oldSpan.z / span.z).toBeGreaterThan(1.6)
      expect(repaired.width).toBeLessThan(legacy.width * .68)
      measurements.push({ house: i, historicalSpan: oldSpan.toArray(), vertexSpan: span.toArray(), legacy, repaired })
      house.dispose()
    }
    finish.dispose()
    console.log('SZ05B1_CPU_GEOMETRY_ONLY', JSON.stringify(measurements))
  })
})
