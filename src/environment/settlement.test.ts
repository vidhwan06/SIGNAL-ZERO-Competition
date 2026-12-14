import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { getMission, MISSION, terrainHeight } from '../mission'
import { createGroundRibbon, createTerrainGeometry } from './geometry'
import { FOOTPATHS, pathDistance, ROAD_PATHS } from './generation'
import { createHouseFinish, createSettlement, housePlan } from './settlement'
import { SETTLEMENTS } from './settlementLayout'

function build(index: number, houseIndex = 0, finish = createHouseFinish()) {
  const house = createSettlement(index, finish, houseIndex)
  const { x, z } = SETTLEMENTS[index].buildings[houseIndex]
  house.root.position.set(x, terrainHeight(x, z), z)
  house.root.updateMatrixWorld(true)
  return { ...house, finish, plan: housePlan(index, houseIndex), release() { house.dispose(); finish.dispose() } }
}

function elevation(mesh: THREE.Object3D, x: number, z: number, originY = 40) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, originY, z), new THREE.Vector3(0, -1, 0))
  return ray.intersectObject(mesh)[0]?.point.y
}

describe('ASTRA settlement assemblies', () => {
  it('keeps one visible owner per mission anchor and the hillside support below its label datum', () => {
    const before = JSON.stringify(getMission())
    const positions = MISSION.villages.map(v => [v.position.x, v.position.z])
    expect(positions).toEqual([[62, -38], [-52, -29], [15, 83]])
    for (const [index, [x, z]] of positions.entries()) {
      const h = build(index)
      const owners: THREE.Object3D[] = []
      h.root.traverse(node => {
        if (node.userData.auraBuilding) owners.push(node)
        expect(node.userData.auraCaptureExclude).toBeUndefined()
        expect(node.visible).toBe(true)
      })
      expect(owners).toHaveLength(1)
      expect(owners[0]).toBe(h.building)
      expect(h.building.children).toEqual([h.body, h.roof])
      expect(h.building.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([x, terrainHeight(x, z), z])
      expect(new THREE.Box3().setFromObject(h.retaining).max.y).toBe(terrainHeight(x, z))
      expect(h.roof.castShadow && h.body.castShadow && h.body.receiveShadow).toBe(true)
      h.release()
    }
    expect(JSON.stringify(getMission())).toBe(before)
  })

  it('meets the roof all along the soffit, with four pitched slopes above the fitted floor', () => {
    for (let i = 0; i < 3; i++) {
      const { root, body, roof, plan, release } = build(i)
      const { x, y, z } = root.position
      const eaves = new THREE.Box3().setFromObject(roof, true)
      const ceiling = new THREE.Box3().setFromObject(body, true).max.y
      expect(eaves.min.y).toBeCloseTo(ceiling, 5)
      const crest = elevation(roof, x, z)
      expect(crest).toBeGreaterThan(y + 2.19 + plan.wallLift)
      expect(crest).toBeLessThan(y + 2.5 - .23 + plan.wallLift)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const at = (t: number) => {
          const p = root.localToWorld(new THREE.Vector3(dx * t, 0, dz * t))
          return elevation(roof, p.x, p.z)
        }
        expect(at(.62)).toBeGreaterThan(at(.95))
        expect(at(.95)).toBeGreaterThan(at(1.29))
        expect(at(1.29)).toBeGreaterThan(ceiling)
        for (let j = -6; j <= 6; j++) {
          const origin = root.localToWorld(new THREE.Vector3(1.5 * dx + .19 * j * dz, ceiling + .003 - y, 1.5 * dz + .19 * j * dx))
          const direction = new THREE.Vector3(-dx, 0, -dz).applyQuaternion(root.quaternion)
          const ray = new THREE.Raycaster(origin, direction, 0, .2)
          expect(ray.intersectObject(roof).length).toBeGreaterThan(0)
        }
      }
      release()
    }
  })

  it('seals all four foundation faces at grade, including each downhill corner', () => {
    const finish = createHouseFinish()
    for (const [i, { buildings }] of SETTLEMENTS.entries()) for (const houseIndex of buildings.keys()) {
      const { root, body, retaining, plan, dispose } = build(i, houseIndex, finish)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let j = -12; j <= 12; j++) {
          const u = dx * 1.106 + dz * 1.105 * j / 12, v = dz * .956 + dx * .955 * j / 12
          const ground = plan.grade(u, v)
          expect(ground + plan.trackLift).toBeLessThan(plan.floor)
          const origin = root.localToWorld(new THREE.Vector3(u + .4 * dx, ground + .009, v + .4 * dz))
          const direction = new THREE.Vector3(-dx, 0, -dz).applyQuaternion(root.quaternion)
          const ray = new THREE.Raycaster(origin, direction, 0, .405 * plan.site.size)
          expect(ray.intersectObjects([body, retaining]).length).toBeGreaterThan(0)
        }
      }
      dispose()
    }
    finish.dispose()
  })

  it('keeps the entry treads above both the triangulated ground and the actual intact road strips', () => {
    const terrain = createTerrainGeometry().rotateX(-Math.PI / 2)
    const roads = ROAD_PATHS.map((path, index) => createGroundRibbon(path, index < 3 ? 1.49 : .98, .055, '#fffaf2', true))
    const material = new THREE.MeshBasicMaterial()
    const surfaces = [terrain, ...roads].map(g => new THREE.Mesh(g, material))
    const finish = createHouseFinish()
    for (const [i, { buildings }] of SETTLEMENTS.entries()) for (const j of buildings.keys()) {
      const { body, root, plan, dispose } = build(i, j, finish)
      for (let s = 1; s <= plan.steps; s++) for (const dx of [-.26, 0, .26]) {
        const p = root.localToWorld(new THREE.Vector3(plan.door + dx, 0, .996 + plan.run * s / plan.steps - .003))
        const step = elevation(body, p.x, p.z, p.y + (plan.floor + .08) * plan.site.size)
        expect(step).toBeCloseTo(p.y + plan.treadLevels[s - 1] * plan.site.size, 5)
        for (const surface of surfaces) {
          const y = elevation(surface, p.x, p.z)
          if (y !== undefined) expect(step, `${i}/${j} step ${s}`).toBeGreaterThan(y)
        }
      }
      dispose()
    }
    surfaces.forEach(s => s.geometry.dispose()); material.dispose(); finish.dispose()
  })

  it('fits all 21 buildings, keeps their envelopes separate and connects their porches to roads', () => {
    expect(SETTLEMENTS.map(site => site.buildings.length)).toEqual([8, 7, 6])
    const finish = createHouseFinish(), indices = new Set<number>()
    let trail = 0
    for (const [i, site] of SETTLEMENTS.entries()) {
      const bounds: THREE.Box3[] = []
      for (const [j, building] of site.buildings.entries()) {
        const house = build(i, j, finish), box = new THREE.Box3().setFromObject(house.building, true)
        expect(bounds.some(other => other.intersectsBox(box))).toBe(false)
        expect(Math.min(...ROAD_PATHS.map(road => pathDistance(building, road)))).toBeGreaterThan(2)
        const path = FOOTPATHS[trail++]
        expect(ROAD_PATHS.some(road => pathDistance(path[path.length - 1], road) < .001)).toBe(true)
        expect(house.body.castShadow).toBe(j === 0)
        indices.add(house.building.userData.auraBuildingIndex)
        bounds.push(box)
        house.dispose()
      }
    }
    expect(indices.size).toBe(21)
    finish.dispose()
  })

  it('uses one mipmapped pan surface for the flight and recon cameras at every distance', () => {
    const h = build(0)
    const bounds = new THREE.Box3().setFromObject(h.building)
    const camera = new THREE.PerspectiveCamera(52, 16 / 9)
    for (const distance of [10, 40, 10]) {
      camera.position.copy(h.root.position).add(new THREE.Vector3(0, distance, distance))
      camera.lookAt(h.root.position)
      camera.updateMatrixWorld(true)
      const frustum = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      expect(frustum.intersectsObject(h.tiles)).toBe(true)
      expect(new THREE.Box3().setFromObject(h.building).equals(bounds)).toBe(true)
    }
    for (const map of [h.tiles.material.map, h.tiles.material.normalMap]) {
      expect(map?.generateMipmaps).toBe(true)
      expect(map?.minFilter).toBe(THREE.LinearMipmapLinearFilter)
    }
    h.release()
  })

  it('batches finite indexed geometry and disposes owned resources without releasing the shared finish', () => {
    const h = build(0), second = createSettlement(1, h.finish)
    if (!h.contact) throw new Error('The distress house is missing its contact mesh')
    const meshes = [h.body, h.roof, h.tiles, h.retaining, h.contact]
    const dispose = meshes.map(m => vi.spyOn(m.geometry, 'dispose'))
    const shared = vi.spyOn(h.finish.walls, 'dispose'), tileMaterial = vi.spyOn(h.finish.tiles, 'dispose')
    const tileMaps = [h.finish.tiles.map, h.finish.tiles.normalMap].map(texture => {
      if (!texture) throw new Error('Missing roof map')
      return vi.spyOn(texture, 'dispose')
    })
    const map = h.finish.walls.map, alpha = h.contact.material.alphaMap
    if (!map || !alpha) throw new Error('Missing settlement surface map')
    const grain = vi.spyOn(map, 'dispose'), shadow = vi.spyOn(alpha, 'dispose')
    let triangles = 0
    for (const { geometry } of meshes) {
      for (const attr of Object.values(geometry.attributes)) expect(attr.array.every(Number.isFinite)).toBe(true)
      const indices = geometry.getIndex(), p = geometry.getAttribute('position')
      if (!indices) throw new Error('Expected an indexed batch')
      triangles += indices.count / 3
      expect(indices.array.every(n => n < p.count)).toBe(true)
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
      let minArea = Infinity
      for (let j = 0; j < indices.count; j += 3) {
        a.fromBufferAttribute(p, indices.getX(j))
        b.fromBufferAttribute(p, indices.getX(j + 1)).sub(a)
        c.fromBufferAttribute(p, indices.getX(j + 2)).sub(a)
        minArea = Math.min(minArea, b.cross(c).lengthSq())
      }
      expect(minArea).toBeGreaterThan(0)
    }
    expect(triangles).toBeLessThan(16000)
    h.dispose()
    for (const release of dispose) expect(release).toHaveBeenCalledOnce()
    expect(shadow).toHaveBeenCalledOnce()
    expect(second.roof.material).toBe(h.finish.walls)
    expect(second.tiles.material).toBe(h.finish.tiles)
    for (const release of [...tileMaps, tileMaterial]) expect(release).not.toHaveBeenCalled()
    expect(shared).not.toHaveBeenCalled(); expect(grain).not.toHaveBeenCalled()
    second.dispose(); h.finish.dispose()
    for (const release of [...tileMaps, tileMaterial, grain, shared]) expect(release).toHaveBeenCalledOnce()
  })
})
