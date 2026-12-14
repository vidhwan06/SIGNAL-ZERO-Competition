import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { TERRAIN_CELLS, TERRAIN_SIZE, WORLD } from '../world'
import { EXPANDED_MISSION_ROUTES } from '../test/missionRoutes'
import { calculateNetwork, getMission, MISSION, terrainHeight, validateRelayPlacement, type MissionState } from '../mission'
import { generateEnvironment, gradientAt, inProtectedArea, LANDSLIDES, pathDistance, RELAY_CLEARINGS, ROAD_PATHS, RIVER_PATH, scarWeight, TREE_CROWN_RADIUS, VISUAL_LIMITS, vegetationAllowed } from './generation'
import { configureTerrainTexture, createGroundDetail, createGroundRibbon, createRoadMaterial, createTerrainBlendMask, createTerrainGeometry, createTerrainLayerMaterial, createWaterMaterial, ROAD_TEXTURE_PATHS, TERRAIN_TEXTURE_PATHS, terrainColor, terrainLayerWeights } from './geometry'
import { createHouseFinish, createSettlement } from './settlement'
import { ENVIRONMENT_REVIEW_POSES, isDecodedHdr } from './Environment'

describe('SZ-04A deterministic rendering data', () => {
  it('keeps the operator review camera poses finite for every expanded settlement', () => {
    expect(ENVIRONMENT_REVIEW_POSES.map(pose => pose.name)).toEqual(['spawn', 'low-flight', 'high-recon', ...MISSION.villages.map(v => v.id), 'relay'])
    for (const pose of ENVIRONMENT_REVIEW_POSES) {
      expect(pose.position).toHaveLength(3); expect(pose.target).toHaveLength(3)
      expect([...pose.position, ...pose.target].every(Number.isFinite)).toBe(true)
      expect(pose.position).not.toEqual(pose.target)
    }
  })
  it('repeats the same complete scene and varies with a different seed', () => {
    const a = generateEnvironment(), b = generateEnvironment(), c = generateEnvironment(1730)
    expect(a).toEqual(b); expect(a).not.toEqual(c)
    expect(a.trees.length).toBeGreaterThan(180); expect(a.trees.length).toBeLessThanOrEqual(VISUAL_LIMITS.trees)
    expect(a.rocks.length).toBeGreaterThan(50); expect(a.rocks.length).toBeLessThanOrEqual(VISUAL_LIMITS.rocks)
    expect(a.fallenTrees.length).toBeGreaterThan(0); expect(a.fallenTrees.length).toBeLessThanOrEqual(VISUAL_LIMITS.fallenTrees)
    expect(new Set(a.trees.map(t => t.variant)).size).toBe(3)
    expect(Math.max(...a.trees.map(t => t.size)) - Math.min(...a.trees.map(t => t.size))).toBeGreaterThan(.7)
    console.info('SZ04A_GENERATED_COUNTS', { trees: a.trees.length, foliageInstances: a.trees.length * 3, rocks: a.rocks.length, fallenTrees: a.fallenTrees.length, scarLengths: LANDSLIDES.map(s => s.path.length) })
  })

  it('anchors vegetation and debris to the authoritative height and bounded world', () => {
    const data = generateEnvironment()
    for (const point of [...data.trees, ...data.rocks, ...data.fallenTrees]) {
      expect(point.y).toBe(terrainHeight(point.x, point.z))
      expect(Math.abs(point.x)).toBeLessThanOrEqual(WORLD.bounds); expect(Math.abs(point.z)).toBeLessThanOrEqual(WORLD.bounds)
      expect(inProtectedArea(point, point.size)).toBe(false)
    }
  })

  it('keeps full tree crowns away from buildings, tracks, river, landslides and flight corridors', () => {
    for (const tree of generateEnvironment().trees) {
      expect(vegetationAllowed(tree, tree.size * TREE_CROWN_RADIUS)).toBe(true)
      expect(pathDistance(tree, RIVER_PATH)).toBeGreaterThan(3.3 + tree.size * TREE_CROWN_RADIUS)
      expect(scarWeight(tree.x, tree.z)).toBeLessThan(.12)
    }
    for (const point of [MISSION.base.position, ...MISSION.villages.map(v => v.position), ...RELAY_CLEARINGS]) expect(vegetationAllowed(point, 1)).toBe(false)
  })

  it('traces landslide scars monotonically downhill on real slopes', () => {
    expect(LANDSLIDES).toHaveLength(3)
    for (const scar of LANDSLIDES) {
      expect(scar.path.length).toBeGreaterThan(5)
      const first = scar.path[0]
      expect(gradientAt(first.x, first.z).slope).toBeGreaterThan(.14)
      for (let i = 1; i < scar.path.length; i++) {
        const a = scar.path[i - 1], b = scar.path[i]
        expect(terrainHeight(b.x, b.z)).toBeLessThan(terrainHeight(a.x, a.z))
      }
    }
  })

  it('carries one continuous river through the expanded valley and both terrain edges', () => {
    expect(RIVER_PATH[0].x).toBe(-WORLD.terrainHalfSize)
    expect(RIVER_PATH.at(-1)?.x).toBeCloseTo(WORLD.terrainHalfSize)
    for (let i = 1; i < RIVER_PATH.length; i++) {
      const a = RIVER_PATH[i - 1], b = RIVER_PATH[i]
      expect(b.x).toBeGreaterThan(a.x)
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1.4)
    }
  })
})

describe('SZ-04A terrain and render resources', () => {
  it('points only at the approved local 1K terrain maps and configures colour/data channels correctly', () => {
    expect(TERRAIN_TEXTURE_PATHS.grass).toHaveLength(3)
    expect(TERRAIN_TEXTURE_PATHS.forest).toHaveLength(3)
    expect(TERRAIN_TEXTURE_PATHS.laterite).toHaveLength(3)
    expect(TERRAIN_TEXTURE_PATHS.rock).toHaveLength(3)
    for (const name of [...TERRAIN_TEXTURE_PATHS.grass, ...TERRAIN_TEXTURE_PATHS.forest, ...TERRAIN_TEXTURE_PATHS.laterite, ...TERRAIN_TEXTURE_PATHS.rock]) expect(name).toMatch(/_(diff|nor_gl|arm)_1k\.jpg$/)
    expect(ROAD_TEXTURE_PATHS).toEqual(['gravel_road_diff_1k.jpg', 'gravel_road_nor_gl_1k.jpg', 'gravel_road_arm_1k.jpg'])
    const color = configureTerrainTexture(new THREE.Texture(), 'color'), data = configureTerrainTexture(new THREE.Texture(), 'data')
    expect(color.colorSpace).toBe(THREE.SRGBColorSpace); expect(data.colorSpace).toBe(THREE.NoColorSpace)
    expect(color.wrapS).toBe(THREE.RepeatWrapping); expect(color.minFilter).toBe(THREE.LinearMipmapLinearFilter)
    const material = createTerrainLayerMaterial(color, data, new THREE.Texture())
    expect(material.map).toBe(color); expect(material.normalMap).toBe(data)
    expect(material.aoMap).not.toBeNull(); expect(material.roughnessMap).not.toBeNull(); expect(material.metalnessMap).not.toBeNull()
    expect(material.normalScale.x).toBeCloseTo(.32); expect(material.aoMapIntensity).toBeLessThan(.5)
    material.dispose(); color.dispose(); data.dispose(); material.aoMap?.dispose(); material.metalnessMap?.dispose()
  })
  it('blends continuous soil and rock masks from scar exposure and terrain slope', () => {
    const scar = LANDSLIDES[0].path[Math.floor(LANDSLIDES[0].path.length * .7)]
    expect(terrainLayerWeights(scar.x, scar.z).soil).toBeGreaterThan(.2)
    expect(terrainLayerWeights(0, 0).soil).toBeLessThan(.1)
    let maxRock = 0
    for (let x = -90; x <= 90; x += 3) for (let z = -90; z <= 90; z += 3) maxRock = Math.max(maxRock, terrainLayerWeights(x, z).rock)
    expect(maxRock).toBeGreaterThan(.2)
    for (const kind of ['laterite', 'rock'] as const) {
      const mask = createTerrainBlendMask(kind, 32), values = mask.image.data as Uint8Array
      expect(values.some((value, index) => index % 4 === 1 && value > 0)).toBe(true)
      expect(values.some((value, index) => index % 4 === 1 && value < 255)).toBe(true)
      mask.dispose()
    }
  })
  it('creates masked forest understory and mapped compacted gravel with restrained wet response', () => {
    const mask = createTerrainBlendMask('forest', 32), values = mask.image.data as Uint8Array
    expect(values.some((value, index) => index % 4 === 1 && value > 0)).toBe(true)
    expect(values.some((value, index) => index % 4 === 1 && value < 255)).toBe(true)
    const roadMaps = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()]
    roadMaps.forEach((texture, index) => configureTerrainTexture(texture, index === 0 ? 'color' : 'data'))
    const road = createRoadMaterial(roadMaps[0], roadMaps[1], roadMaps[2])
    expect(road.map).toBe(roadMaps[0]); expect(road.normalMap).toBe(roadMaps[1]); expect(road.vertexColors).toBe(true)
    expect(road.roughness).toBeGreaterThan(.8); expect(road.normalScale.x).toBeLessThan(.25)
    mask.dispose(); road.dispose(); roadMaps.forEach(texture => texture.dispose())
  })
  it('accepts only fully decoded HDR pixel buffers before scene readiness', () => {
    const valid = new THREE.DataTexture(new Float32Array(2 * 2 * 4).fill(.5), 2, 2, THREE.RGBAFormat, THREE.FloatType)
    const incomplete = new THREE.DataTexture(new Float32Array(3), 2, 2, THREE.RGBAFormat, THREE.FloatType)
    const corruptData = new Float32Array(2 * 2 * 4).fill(.5); corruptData[corruptData.length - 1] = Number.NaN
    const corrupt = new THREE.DataTexture(corruptData, 2, 2, THREE.RGBAFormat, THREE.FloatType)
    expect(isDecodedHdr(valid)).toBe(true); expect(isDecodedHdr(incomplete)).toBe(false); expect(isDecodedHdr(corrupt)).toBe(false)
    valid.dispose(); incomplete.dispose(); corrupt.dispose()
  })
  it('covers the full flight area and matches collision heights between rendered vertices', () => {
    const ground = createTerrainGeometry().rotateX(-Math.PI / 2)
    expect(ground.attributes.position.count).toBe(32761)
    expect(ground.index?.count).toBe(TERRAIN_CELLS ** 2 * 6)
    ground.computeBoundingBox()
    expect(ground.boundingBox?.max.x).toBe(TERRAIN_SIZE / 2)
    expect(ground.boundingBox?.min.z).toBeCloseTo(-TERRAIN_SIZE / 2)
    const material = new THREE.MeshBasicMaterial(), mesh = new THREE.Mesh(ground, material)
    for (const [x, z] of [[-178, -178], [178, 178], [177.6, -177.3], [121.9, 68.82], [21.5, -41.4], [20.3, 83.9], [-3.5, 40.4]]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 65, z), new THREE.Vector3(0, -1, 0))
      expect(ray.intersectObject(mesh)[0]?.point.y).toBeCloseTo(terrainHeight(x, z), 5)
    }
    ground.dispose(); material.dispose()
  })

  it('produces finite, bounded, smoothly changing terrain colours', () => {
    for (let x = -90; x <= 90; x += 3) for (let z = -90; z <= 90; z += 3) {
      const a = terrainColor(x, z), b = terrainColor(x + .03, z + .03)
      for (const value of a.toArray()) { expect(Number.isFinite(value)).toBe(true); expect(value).toBeGreaterThan(0); expect(value).toBeLessThan(1) }
      expect(Math.max(...a.toArray().map((v, i) => Math.abs(v - b.toArray()[i])))).toBeLessThan(.06)
    }
  })

  it.each([['river', RIVER_PATH, 1.6, .18], ['bank', RIVER_PATH, 2.6, .07], ['track', ROAD_PATHS[1], 1.05, .055]] as const)('conforms %s strips to ground at every vertex', (_, path, width, lift) => {
    const geometry = createGroundRibbon(path, width, lift, '#808070'), p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) expect(p.getY(i)).toBeCloseTo(terrainHeight(p.getX(i), p.getZ(i)) + lift, 4)
    expect(geometry.attributes.uv.count).toBe(p.count)
    geometry.dispose()
  })

  it('removes track faces only at actual slide scars', () => {
    const path = LANDSLIDES[0].path
    const intact = createGroundRibbon(path, 1, .055, '#808070'), broken = createGroundRibbon(path, 1, .055, '#808070', true)
    expect(broken.index!.count).toBeLessThan(intact.index!.count)
    expect(broken.attributes.position.array).toEqual(intact.attributes.position.array)
    intact.dispose(); broken.dispose()
    // Also verify damage occurs on the actual rendered roads, not only a synthetic strip.
    expect(ROAD_PATHS.some(road => road.some(p => scarWeight(p.x, p.z) > .16))).toBe(true)
  })

  it('uses a tiny repeatable local surface map, with mipmaps and no external asset', () => {
    const a = createGroundDetail(), b = createGroundDetail()
    expect(a.image.data).toEqual(b.image.data); expect(a.image.data.length).toBe(16384)
    expect(a.generateMipmaps).toBe(true); expect(a.wrapS).toBe(THREE.RepeatWrapping)
    a.dispose(); b.dispose()
  })

  it('keeps water motion in inexpensive fragment shading, never terrain displacement', () => {
    const { material, time } = createWaterMaterial()
    const shader = { vertexShader: '#include <begin_vertex>', fragmentShader: '#include <color_fragment>', uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    expect(shader.uniforms.uMonsoonTime).toBe(time)
    expect(shader.vertexShader).not.toContain('transformed +=')
    expect(shader.fragmentShader).toContain('uMonsoonTime')
    expect(material.transparent).toBe(false); expect(material.metalness).toBeLessThan(.1)
    material.dispose()
  })

  it('keeps the capture envelope fitted to architecture across all distress-house rotations', () => {
    const finish = createHouseFinish()
    for (const [index, { position: { x, z } }] of MISSION.villages.entries()) {
      const house = createSettlement(index, finish)
      house.root.position.set(x, terrainHeight(x, z), z)
      house.root.updateMatrixWorld(true)
      const bounds = new THREE.Box3().setFromObject(house.building, true), size = bounds.getSize(new THREE.Vector3())
      expect(size.x).toBeGreaterThan(2.5); expect(size.z).toBeGreaterThan(2.5)
      expect(Math.max(size.x, size.z)).toBeLessThan(3.2)
      expect(size.y).toBeGreaterThan(2); expect(size.y).toBeLessThan(4.3)
      expect(house.building.userData.auraBuildingIndex).toBe(index)
      house.dispose()
    }
    finish.dispose()
  })

  it('records CPU scene setup separately from unavailable browser rendering metrics', () => {
    const runs: number[] = []
    for (let i = 0; i < 6; i++) {
      const started = performance.now()
      generateEnvironment()
      const geometries = [createTerrainGeometry(), ...ROAD_PATHS.map(p => createGroundRibbon(p, 1.05, .055, '#777467', true)), createGroundRibbon(RIVER_PATH, 2.6, .07, '#76674c'), createGroundRibbon(RIVER_PATH, 1.6, .18, '#7e8772')]
      const elapsed = performance.now() - started
      geometries.forEach(g => g.dispose())
      if (i) runs.push(elapsed) // First iteration is warm-up; no GPU renderer involved.
    }
    runs.sort((a, b) => a - b)
    console.info('SZ04A_CPU_SETUP_MS', { runs: runs.length, median: runs[2], max: runs[runs.length - 1], scope: 'scatter + terrain + road/bank/water geometry; Node CPU only; not FPS' })
    expect(runs.every(Number.isFinite)).toBe(true)
  })
})

describe('SZ-04A gameplay isolation', () => {
  it('generation and geometry building never mutate mission state', () => {
    const state = getMission(), snapshot = JSON.stringify(state)
    generateEnvironment(); const geometry = createTerrainGeometry(); geometry.dispose()
    expect(getMission()).toBe(state); expect(JSON.stringify(getMission())).toBe(snapshot)
  })

  it.each(EXPANDED_MISSION_ROUTES.slice(0, 2))('leaves $name valid and visually clear', ({ sites }) => {
    const scenery = generateEnvironment()
    const state = { ...getMission(), status: 'active', relays: [], relayInventory: 5, battery: 100 } as MissionState
    for (const [x, z] of sites) {
      const position = { x, y: terrainHeight(x, z), z }
      expect(validateRelayPlacement(state, { ...position, y: position.y + 2 }, terrainHeight)).toBeNull()
      expect(scenery.trees.some(t => Math.hypot(t.x - x, t.z - z) < 4 + t.size)).toBe(false)
      state.relays = [...state.relays, { id: `relay-${state.relays.length + 1}`, position }]
    }
    const network = calculateNetwork(state.relays, terrainHeight)
    expect(MISSION.villages.every(v => network.reachable.includes(v.id))).toBe(true)
  })
})
