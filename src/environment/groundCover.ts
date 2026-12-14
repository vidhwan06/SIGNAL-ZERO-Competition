import * as THREE from 'three'
import { MISSION, terrainHeight } from '../mission'
import { TERRAIN_SIZE, WORLD } from '../world'
import { field } from './field'
import { FOOTPATHS, forestCover, gradientAt, RELAY_CLEARINGS, RIVER_PATH, ROAD_PATHS, scarWeight, seededRandom, VISUAL_SEED, type GroundPoint } from './generation'
import { SETTLEMENTS } from './settlementLayout'

// A small local distance field avoids visiting every track segment for each tuft.
// Used only to scatter surface detail, never for navigation or terrain queries.
function proximity(paths: readonly GroundPoint[][]) {
  const side = TERRAIN_SIZE + 1
  const values = new Float32Array(side * side).fill(5)
  for (const path of paths) for (const p of path) {
    const x = p.x + WORLD.terrainHalfSize, z = p.z + WORLD.terrainHalfSize
    for (let j = Math.max(0, Math.floor(z) - 5); j <= Math.min(TERRAIN_SIZE, z + 5); j++) {
      for (let i = Math.max(0, Math.floor(x) - 5); i <= Math.min(TERRAIN_SIZE, x + 5); i++) {
        const k = j * side + i
        values[k] = Math.min(values[k], Math.hypot(x - i, z - j))
      }
    }
  }
  return (x: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(z), k = (j + WORLD.terrainHalfSize) * side + i + WORLD.terrainHalfSize
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(values[k], values[k + 1], x - i),
      THREE.MathUtils.lerp(values[k + side], values[k + side + 1], x - i), z - j)
  }
}

function makeTuft() {
  const random = seededRandom(1167), positions: number[] = [], colors: number[] = [], normals: number[] = []
  for (let i = 0; i < 15; i++) {
    const a = random() * Math.PI * 2, r = random() * .19, x = r * Math.cos(a), z = r * Math.sin(a)
    const width = .009 + random() * .018, length = .12 + random() * .22
    const dx = width * Math.sin(a), dz = width * Math.cos(a), spread = random() * .16
    positions.push(x - dx, 0, z + dz, x + dx, 0, z - dz, x + Math.cos(a) * spread + .055, length, z + Math.sin(a) * spread)
    const tip = .87 + random() * .48
    colors.push(.35,.41,.33, .48,.58,.38, tip * 1.2,tip,tip * .61)
    for (let k = 0; k < 3; k++) normals.push(.16 * Math.cos(a), .986, .16 * Math.sin(a))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

/** Broad, ridged, arching leaves on the wet verges. */
function makeRosette() {
  const random = seededRandom(823), positions: number[] = [], colors: number[] = [], indices: number[] = []
  for (let leaf = 0; leaf < 9; leaf++) {
    const a = leaf * 2.4 + random() * .5, dx = Math.sin(a), dz = Math.cos(a)
    const length = .27 + random() * .28, rise = .24 + random() * .43, width = .036 + random() * .04
    for (let j = 0; j <= 4; j++) {
      const t = j / 4, arch = Math.sin(t * Math.PI), r = t * length, y = rise * (2.29 * t - 1.75 * t * t)
      const offset = positions.length / 3
      for (let side = -1; side <= 1; side++) {
        const s = side * (arch + .008) * width
        positions.push(r * dx + s * dz, y + (.026 - .022 * Math.abs(side)) * arch, r * dz - s * dx)
        const tint = (.24 + .84 * t) * (side === 0 ? 1.36 : 1)
        colors.push(tint * (.85 + .3 * t), tint, tint * .9)
      }
      if (j < 4) for (let k = offset; k < offset + 2; k++) indices.push(k, k + 3, k + 1, k + 1, k + 3, k + 4)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices); geometry.computeVertexNormals()
  return geometry
}

const pads = [MISSION.base.position, ...SETTLEMENTS.flatMap(s => [...s.buildings, s.court]), ...RELAY_CLEARINGS]

/** Short meadow blades are batched by 30 m tile and shrink into the ground
 * before a tile drops out. Larger verge plants retain normal scene occlusion. */
export function createGroundCover() {
  const group = new THREE.Group(), random = seededRandom(VISUAL_SEED + 147)
  const road = proximity(ROAD_PATHS), trail = proximity(FOOTPATHS), river = proximity([RIVER_PATH])
  const grass = makeTuft(), broadleaf = makeRosette()
  const grassMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x18230f })
  grassMaterial.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float tuftDistance = length(cameraPosition - instanceMatrix[3].xyz);
      transformed *= 1.-smoothstep(16.,39.,tuftDistance);`)
    // A blade transmits skylight on both sides.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  grassMaterial.customProgramCacheKey = () => 'astra-grass'
  const leafMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .68 })
  const grassSide = Math.ceil(TERRAIN_SIZE / 30), leafySide = Math.ceil(TERRAIN_SIZE / 60)
  const grassTiles = grassSide ** 2
  const crops = Array.from({ length: grassTiles + leafySide ** 2 }, () => ({ matrices: [] as number[], colors: [] as number[] }))
  const matrix = new THREE.Matrix4(), tint = new THREE.Color()
  const from = new THREE.Color('#4e8238'), to = new THREE.Color('#a0af4b')
  const fern = new THREE.Color('#528138'), fernTip = new THREE.Color('#8db44e')
  for (let i = 0; i < 125000; i++) {
    const x = (random() * 2 - 1) * MISSION.bounds, z = (random() * 2 - 1) * MISSION.bounds
    const bank = river(x,z), track = road(x,z)
    if (bank < 1.79 || track < 1.21 || trail(x, z) < .45 || scarWeight(x,z) > .14) continue
    const cover = forestCover(x,z), density = field(x * .36, z * .36) * .72 + field(x * .94,z * .94) * .28
    const verge = bank < 2.97 || track < 1.94
    if (density < (verge ? .19 : .46) || pads.some(p => (x - p.x) ** 2 + (z - p.z) ** 2 < 3.8)) continue
    const leafy = (cover > .38 || verge) && random() < (verge ? .22 : .074)
    if (!leafy && cover > .76 && random() < .8) continue
    const gx = x + WORLD.terrainHalfSize, gz = z + WORLD.terrainHalfSize
    const cell = leafy ? grassTiles + Math.floor(gx / 60) + leafySide * Math.floor(gz / 60)
      : Math.floor(gx / 30) + grassSide * Math.floor(gz / 30)
    const crop = crops[cell]
    const size = (.44 + density * .85) * (.57 + random() * .82) * (bank < 2.98 ? 1.34 : 1)
    matrix.makeRotationY(random() * Math.PI * 2)
    const e = matrix.elements
    if (!leafy) {
      // Shear the roots to follow the slope without tipping the stems.
      const { dx, dz } = gradientAt(x,z)
      e[1] = e[0] * dx + e[2] * dz
      e[9] = e[8] * dx + e[10] * dz
    }
    matrix.scale(new THREE.Vector3(size, size, size)).setPosition(x, terrainHeight(x,z) - .028, z)
    matrix.toArray(crop.matrices, crop.matrices.length)
    tint.copy(leafy ? fern : from).lerp(leafy ? fernTip : to, field(x * .12 + 7, z * .12) ** 2)
    tint.multiplyScalar((.67 + random() * .64) * (1 - cover * .49))
    tint.toArray(crop.colors, crop.colors.length)
  }
  const meshes = crops.flatMap(({ matrices, colors }, i) => {
    if (!matrices.length) return []
    const leafy = i >= grassTiles, count = matrices.length / 16
    const mesh = new THREE.InstancedMesh(leafy ? broadleaf : grass, leafy ? leafMaterial : grassMaterial, count)
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3)
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    if (leafy) mesh.userData.auraOccluder = true
    else {
      const sphere = mesh.boundingSphere
      if (!sphere) throw new Error('Ground detail needs tile bounds')
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        mesh.count = sphere.distanceToPoint(camera.position) < 40 ? count : 0
      }
    }
    group.add(mesh)
    return [mesh]
  })
  return { group, dispose() {
    meshes.forEach(mesh => mesh.dispose())
    grass.dispose(); broadleaf.dispose(); grassMaterial.dispose(); leafMaterial.dispose()
  } }
}
