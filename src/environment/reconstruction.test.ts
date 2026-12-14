import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createEnvironmentReadiness } from './Environment'
import { createValleyBackdrop } from './atmosphere'
import { createCinematicTerrainMaterial, createTerrainGeometry } from './geometry'
import { forestCover, inProtectedArea, vegetationAllowed } from './generation'
import { generateVegetation, plantScale, preparePlantModel, selectVegetationAsset, VEGETATION_ASSETS, VEGETATION_BUDGET, VEGETATION_PATHS } from './vegetation'
import { createVegetationRenderer } from './ForestVegetation'
import { getMission, terrainHeight } from '../mission'
import { TERRAIN_CELLS, TERRAIN_SIZE } from '../world'

const modelFixture = () => {
  const root = new THREE.Group(), child = new THREE.Group()
  root.position.set(3, 7, -4); root.rotation.y = .7; child.scale.set(2, 3, 2); child.position.set(2, 1, 3)
  const texture = new THREE.Texture(), material = new THREE.MeshStandardMaterial({ map: texture, alphaTest: .47, side: THREE.DoubleSide })
  const geometry = new THREE.BoxGeometry(1, 2, 1).translate(0, 1, 0)
  child.add(new THREE.Mesh(geometry, material)); root.add(child)
  return { root, material, texture, geometry }
}

/** CPU renderer fixture only; these assertions do not establish GPU/shader acceptance. */
function rendererFixture() {
  let target: THREE.WebGLRenderTarget | null = null, autoClear = true
  const targets: THREE.WebGLRenderTarget[] = []
  const renderer = {
    get autoClear() { return autoClear }, set autoClear(value: boolean) { autoClear = value },
    getRenderTarget: () => target,
    setRenderTarget: (value: THREE.WebGLRenderTarget | null) => { target = value; if (value && !targets.includes(value)) targets.push(value) },
    getClearColor: (color: THREE.Color) => color.set('#123456'), getClearAlpha: () => .7,
    getViewport: (rect: THREE.Vector4) => rect.set(1, 2, 800, 600), getScissor: (rect: THREE.Vector4) => rect.set(2, 3, 400, 300), getScissorTest: () => false,
    setClearColor: vi.fn(), setViewport: vi.fn(), setScissor: vi.fn(), setScissorTest: vi.fn(), clear: vi.fn(), render: vi.fn(),
    readRenderTargetPixels: vi.fn((_target: unknown, _x: number, _y: number, _w: number, _h: number, pixels: Uint8Array) => { pixels.fill(255) }),
  }
  return { renderer, gl: renderer as unknown as THREE.WebGLRenderer, targets }
}

describe('SZ-04R.2 vegetation placement and model contracts', () => {
  it('repeats asset choice, clusters and understory without mutating the mission', () => {
    const before = JSON.stringify(getMission()), a = generateVegetation()
    expect(a).toEqual(generateVegetation()); expect(a).not.toEqual(generateVegetation(1730))
    expect(new Set(a.map(p => p.asset)).size).toBe(6)
    expect(a.filter(p => p.asset >= 4).length).toBeLessThanOrEqual(VEGETATION_BUDGET.understory)
    expect(JSON.stringify(getMission())).toBe(before)
  })
  it('protects the entire imported canopy envelope and prevents overlapping plant envelopes', () => {
    const plants = generateVegetation()
    for (let i = 0; i < plants.length; i++) {
      const p = plants[i]
      expect(p.y).toBe(terrainHeight(p.x, p.z)); expect(inProtectedArea(p, p.radius)).toBe(false); expect(vegetationAllowed(p, p.radius)).toBe(true)
      for (let j = i + 1; j < plants.length; j++) expect(Math.hypot(p.x - plants[j].x, p.z - plants[j].z) + 1e-8).toBeGreaterThanOrEqual(p.radius + plants[j].radius)
    }
  })
  it('uses only the six supplied local models and deterministic class-aware failure selection', () => {
    expect(VEGETATION_PATHS).toEqual(VEGETATION_ASSETS.map(name => `/assets/environment/models/trees/${name}.glb`))
    expect(selectVegetationAsset(2, [true, true, true, true, true, true])).toBe(2)
    expect(selectVegetationAsset(2, [false, true, false, false, true, false])).toBe(1)
    expect(selectVegetationAsset(4, [true, false, false, false, false, true])).toBe(5)
    expect(selectVegetationAsset(5, [true, false, false, false, false, false])).toBe(0)
    expect(selectVegetationAsset(0, [false, false, false, false, false, false])).toBeNull()
  })
  it('bakes ancestor transforms, ground-aligns and uniformly scales while retaining source alpha/materials', () => {
    const fixture = modelFixture(), original = fixture.geometry.attributes.position.array.slice(), model = preparePlantModel(fixture.root)
    expect(model.height).toBeCloseTo(6)
    const box = model.parts[0].geometry.boundingBox!
    expect(box.min.y).toBeCloseTo(0); expect(box.max.y).toBeCloseTo(6)
    expect(model.parts[0].material).toBe(fixture.material); expect(fixture.material.alphaTest).toBe(.47); expect(fixture.material.side).toBe(THREE.DoubleSide)
    expect(fixture.geometry.attributes.position.array).toEqual(original)
    const plant = generateVegetation()[0], scale = plantScale(plant, model)
    expect(model.radius * scale).toBeLessThanOrEqual(plant.radius + 1e-8); expect(model.height * scale).toBeLessThanOrEqual(plant.height + 1e-8)
    model.dispose()
  })
  it('uses forest-floor coverage at actual tree footprints and leaves launch open', () => {
    const trees = generateVegetation().filter(p => p.asset < 4)
    for (const tree of trees.slice(0, 30)) expect(forestCover(tree.x, tree.z)).toBeCloseTo(1)
    expect(forestCover(-5, 4)).toBe(0)
  })
})

describe('SZ-04R.2 capture and resource lifecycle', () => {
  it.each([['sky', 'vegetation'], ['vegetation', 'sky']] as const)('waits for %s and %s exactly once', (first, second) => {
    const ready = vi.fn(), settle = createEnvironmentReadiness(ready)
    settle(first); settle(first); expect(ready).not.toHaveBeenCalled()
    settle(second); settle(second); expect(ready).toHaveBeenCalledTimes(1)
  })
  it('releases owned geometry, materials and maps once without disposing during preparation', () => {
    const fixture = modelFixture(), disposed = { source: vi.fn(), material: vi.fn(), texture: vi.fn(), derived: vi.fn() }
    fixture.geometry.addEventListener('dispose', disposed.source); fixture.material.addEventListener('dispose', disposed.material); fixture.texture.addEventListener('dispose', disposed.texture)
    const model = preparePlantModel(fixture.root); model.parts[0].geometry.addEventListener('dispose', disposed.derived)
    expect(disposed.source).not.toHaveBeenCalled(); model.dispose(); model.dispose()
    Object.values(disposed).forEach(spy => expect(spy).toHaveBeenCalledTimes(1))
  })
  it('submits every playable plant as static, cullable geometry with stable shadow participation', () => {
    const { gl, renderer } = rendererFixture(), model = preparePlantModel(modelFixture().root)
    const forest = createVegetationRenderer(gl, [model, null, null, null, null, null])
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
    scene.add(forest.group)
    const meshes = forest.group.children as THREE.InstancedMesh[]
    const matrices = meshes.map(mesh => mesh.instanceMatrix.array.slice())
    const versions = meshes.map(mesh => mesh.instanceMatrix.version)
    expect(meshes.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(generateVegetation().length)
    expect(meshes.length).toBeGreaterThan(1)
    for (const mesh of meshes) {
      expect(mesh.geometry).toBe(model.parts[0].geometry)
      expect(mesh.frustumCulled).toBe(true)
      expect(mesh.boundingSphere?.radius).toBeLessThan(42)
      expect(mesh.receiveShadow).toBe(true)
      expect(mesh.castShadow).toBe(false)
      expect(mesh.userData.auraOccluder).toBe(true)
    }
    camera.position.set(-5, 10, 5)
    scene.onBeforeRender(gl, scene, camera, null)
    camera.position.set(12, 44, -12)
    scene.onBeforeRender(gl, scene, camera, null)
    expect(meshes.map(mesh => mesh.instanceMatrix.array)).toEqual(matrices)
    expect(meshes.map(mesh => mesh.instanceMatrix.version)).toEqual(versions)
    expect(renderer.render).not.toHaveBeenCalled()
    const disposed = vi.fn()
    meshes[0].addEventListener('dispose', disposed)
    forest.dispose(); forest.dispose()
    expect(disposed).toHaveBeenCalledTimes(1)
    model.dispose()
  })
  it('uses fixed crossed planes and respects their baked cutout when raycasting the backdrop', () => {
    const { gl, renderer, targets } = rendererFixture(), model = preparePlantModel(modelFixture().root)
    const plant = { ...generateVegetation()[0], x: 200, y: 20, z: 0, yaw: 0, asset: 0 }
    renderer.readRenderTargetPixels.mockImplementation((_target, _x, _y, w, h, pixels) => {
      for (let y = 0; y < h; y++) for (let x = Math.floor(w / 4); x < w / 2; x++) pixels[(y * w + x) * 4 + 3] = 255
    })
    const forest = createVegetationRenderer(gl, [model], undefined, [plant])
    forest.group.updateMatrixWorld(true)
    const mesh = forest.group.children.at(-1) as THREE.InstancedMesh
    expect(mesh.geometry.index?.count).toBe(12)
    expect(mesh.castShadow).toBe(false)
    expect(mesh.userData.auraOccluder).toBe(true)
    const y = plant.y - .075 + model.height * plantScale(plant, model) / 2
    const hits = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1)).intersectObject(mesh)
    expect(hits(plant.x - .25)).toHaveLength(0)
    expect(hits(plant.x + .25).length).toBeGreaterThan(0)
    const disposed = vi.fn()
    targets[0].addEventListener('dispose', disposed)
    forest.dispose(); forest.dispose()
    expect(disposed).toHaveBeenCalledTimes(1)
    model.dispose()
  })
  it('settles a complete asset failure as an explicit empty forest without baking or capture exclusions', () => {
    const { gl, renderer } = rendererFixture(), forest = createVegetationRenderer(gl, [null, null, null, null, null, null])
    expect(forest.group.children).toHaveLength(0); expect(renderer.render).not.toHaveBeenCalled(); expect(forest.group.userData.auraCaptureExclude).toBeUndefined()
    forest.dispose()
  })
  it('disposes previously completed atlases when a later model bake fails', () => {
    const { gl, renderer, targets } = rendererFixture(), first = preparePlantModel(modelFixture().root), second = preparePlantModel(modelFixture().root)
    const disposed = vi.fn()
    renderer.render.mockImplementation(() => {
      if (targets.length === 2) {
        targets.forEach(target => target.addEventListener('dispose', disposed))
        throw new Error('Second model bake failed')
      }
    })
    const plant = generateVegetation()[0]
    expect(() => createVegetationRenderer(gl, [first, second], undefined, [{ ...plant, asset: 0 }, { ...plant, asset: 1 }])).toThrow('Second model bake failed')
    expect(disposed).toHaveBeenCalledTimes(2); expect(gl.getRenderTarget()).toBeNull()
    first.dispose(); second.dispose()
  })
})

describe('SZ-04R.2 terrain and horizon invariants', () => {
  it('welds the full backdrop perimeter to the expanded terrain grid', () => {
    const backdrop = createValleyBackdrop(), positions = backdrop.getAttribute('position')
    for (let i = 0; i <= TERRAIN_CELLS * 4; i++) expect(positions.getY(i)).toBeCloseTo(terrainHeight(positions.getX(i), positions.getZ(i)), 5)
    expect([...positions.array].every(Number.isFinite)).toBe(true)
    const terrain = createTerrainGeometry(), baseline = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_CELLS, TERRAIN_CELLS), p = baseline.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setZ(i, terrainHeight(p.getX(i), -p.getY(i)))
    expect(terrain.getAttribute('position').array).toEqual(p.array); expect(terrain.index!.array).toEqual(baseline.index!.array)
    backdrop.dispose(); terrain.dispose(); baseline.dispose()
  })
  it('uses a single opaque splat material with deterministic bounded surface control data', () => {
    const maps = Array.from({ length: 12 }, () => new THREE.Texture()), a = createCinematicTerrainMaterial(maps, 32), b = createCinematicTerrainMaterial(maps, 32)
    expect(a.control.image.data).toEqual(b.control.image.data); expect(a.material.transparent).toBe(false); expect(a.material.depthWrite).toBe(true)
    expect(a.material.displacementMap).toBeNull()
    const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
    a.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    expect(shader.uniforms.uCover.value).toBe(a.control); expect(shader.fragmentShader).toContain('coverWeights /=')
    expect(shader.vertexShader).not.toContain('transformed +=')
    a.material.dispose(); b.material.dispose(); a.control.dispose(); b.control.dispose(); maps.forEach(map => map.dispose())
  })
})
