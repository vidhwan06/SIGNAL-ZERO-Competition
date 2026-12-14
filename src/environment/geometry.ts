import * as THREE from 'three'
import { terrainHeight } from '../mission'
import { TERRAIN_CELLS, TERRAIN_SIZE, WORLD } from '../world'
import { forestCover, gradientAt, scarWeight, seededRandom, surfaceNoise, valley, type GroundPoint } from './generation'
import { scree } from './scree'
import { field, FIELD_GLSL } from './field'
import { SETTLEMENTS } from './settlementLayout'

const terrainSizeGLSL = TERRAIN_SIZE.toFixed(1)

const saturate = (v: number) => THREE.MathUtils.clamp(v, 0, 1)
const grass = new THREE.Color('#526b49'), upland = new THREE.Color('#768166')
const soil = new THREE.Color('#7e6950'), rock = new THREE.Color('#83877b'), mud = new THREE.Color('#82634a')
export function terrainColor(x: number, z: number, target = new THREE.Color()) {
  const h = terrainHeight(x, z), slope = gradientAt(x, z).slope, noise = surfaceNoise(x, z)
  target.copy(grass).lerp(upland, saturate((h - 2) / 15))
  target.lerp(soil, saturate((slope - .35) * .6 + noise * .12))
  target.lerp(rock, saturate((slope - .7) * 1.35))
  target.lerp(mud, saturate(scarWeight(x, z) * 2.1 + noise * .035))
  return target.multiplyScalar(1 + noise * .09)
}
export function createTerrainGeometry() {
  // The two-metre grid retains the old terrain's vertex budget.
  const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_CELLS, TERRAIN_CELLS), p = geometry.attributes.position
  const colors = new Float32Array(p.count * 3), c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = -p.getY(i)
    p.setZ(i, terrainHeight(x, z)); terrainColor(x, z, c).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geometry.computeVertexNormals()
  return geometry
}

/** Sub-metre strips follow authoritative ground at every vertex, never bridge hills. */
export function createGroundRibbon(path: readonly GroundPoint[], halfWidth: number, lift: number, color: string, broken = false) {
  const vertices: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const profile: number[] = []
  const base = new THREE.Color(color), c = new THREE.Color()
  let distance = 0
  path.forEach((point, i) => {
    const before = path[Math.max(0, i - 1)], after = path[Math.min(path.length - 1, i + 1)]
    const dx = after.x - before.x, dz = after.z - before.z, length = Math.max(.001, Math.hypot(dx, dz))
    if (i) distance += Math.hypot(point.x - before.x, point.z - before.z)
    const width = halfWidth * (.84 + .28 * field(point.x * .16, point.z * .16) + .08 * field(point.x * .68, point.z * .68))
    const grade = (terrainHeight(before.x, before.z) - terrainHeight(after.x, after.z)) / length
    const damage = broken ? scarWeight(point.x, point.z) : 0
    const end = Math.min(i, path.length - 1 - i)
    // Subdivide across the surface too: no floating ribbon over convex ground.
    for (let j = 0; j <= 8; j++) {
      const across = (j / 8 * 2 - 1) * width
      const x = point.x - dz / length * across, z = point.z + dx / length * across
      vertices.push(x, terrainHeight(x, z) + lift, z); uv.push(j / 8, distance / 4)
      // Fade washed-out ends before dropping the triangles completely.
      profile.push(grade, broken ? Math.min(1 - THREE.MathUtils.smoothstep(damage, .01, .16), end / 5) : 1)
      c.copy(base).multiplyScalar(1 + surfaceNoise(x, z) * .055); colors.push(c.r, c.g, c.b)
      if (i < path.length - 1 && j < 8) {
        // Landslide debris interrupts the old track, exposing the muddy ground beneath.
        if (damage > .16 && scarWeight(after.x, after.z) > .16) continue
        const n = i * 9 + j
        // Across × along points up. The reverse winding culled the single-sided
        // road and bank materials in every overhead view.
        indices.push(n, n + 1, n + 9, n + 1, n + 10, n + 9)
      }
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('profile', new THREE.Float32BufferAttribute(profile, 2))
  geometry.setIndex(indices); geometry.computeVertexNormals()
  return geometry
}

export function createGroundDetail() {
  const random = seededRandom(9404), pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    const value = 175 + Math.floor(random() * 75)
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value; pixels[i + 3] = 255
  }
  const texture = new THREE.DataTexture(pixels, 64, 64)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(55, 55)
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true; texture.needsUpdate = true
  return texture
}

/** Local material paths are kept in one place for asset/path regression tests. */
export const TERRAIN_TEXTURE_PATHS = {
  grass: ['grass_02_diff_1k.jpg', 'grass_02_nor_gl_1k.jpg', 'grass_02_arm_1k.jpg'],
  forest: ['forest_ground_04_diff_1k.jpg', 'forest_ground_04_nor_gl_1k.jpg', 'forest_ground_04_arm_1k.jpg'],
  laterite: ['red_laterite_soil_stones_diff_1k.jpg', 'red_laterite_soil_stones_nor_gl_1k.jpg', 'red_laterite_soil_stones_arm_1k.jpg'],
  rock: ['rock_ground_02_diff_1k.jpg', 'rock_ground_02_nor_gl_1k.jpg', 'rock_ground_02_arm_1k.jpg'],
} as const
export const ROAD_TEXTURE_PATHS = ['gravel_road_diff_1k.jpg', 'gravel_road_nor_gl_1k.jpg', 'gravel_road_arm_1k.jpg'] as const

export function configureTerrainTexture(texture: THREE.Texture, kind: 'color' | 'data') {
  texture.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** Continuous, rendering-only cover weights. Scar exposure and slope drive soil/rock; macro noise breaks up broad patches. */
export function terrainLayerWeights(x: number, z: number) {
  const slope = gradientAt(x, z).slope, scar = scarWeight(x, z)
  const macro = Math.sin(x * .073 + Math.sin(z * .051)) * .5 + Math.sin(z * .039 - x * .047) * .5
  // Laterite belongs to active scars and disturbed lowland only; ordinary gentle
  // ground remains the forest-cover layer. Rock exposure follows genuinely steep slopes.
  const soil = saturate(scar * 2.3 + (1 - THREE.MathUtils.smoothstep(slope, .12, .48)) * .018 + (macro - .42) * .025)
  const rocky = saturate(THREE.MathUtils.smoothstep(slope + macro * .035, .48, .91) * .8 + scar * .06)
  const forestPatch = forestCover(x, z)
  return { soil: soil * (1 - rocky * .8), rock: rocky, forest: forestPatch * (1 - soil) * (1 - rocky) }
}

/** One soft RGBA control map per overlay; green channel is the standard alphaMap channel. */
export function createTerrainBlendMask(kind: 'forest' | 'laterite' | 'rock', resolution = 256) {
  const data = new Uint8Array(resolution * resolution * 4)
  for (let py = 0; py < resolution; py++) for (let px = 0; px < resolution; px++) {
    const x = (px / (resolution - 1) - .5) * TERRAIN_SIZE, z = (.5 - py / (resolution - 1)) * TERRAIN_SIZE
    const weights = terrainLayerWeights(x, z), value = kind === 'forest' ? weights.forest : kind === 'laterite' ? weights.soil : weights.rock
    const offset = (py * resolution + px) * 4
    data[offset] = 255; data[offset + 1] = Math.round(THREE.MathUtils.smoothstep(value, .035, .48) * 255); data[offset + 2] = 255; data[offset + 3] = 255
  }
  const mask = new THREE.DataTexture(data, resolution, resolution, THREE.RGBAFormat)
  mask.colorSpace = THREE.NoColorSpace; mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping
  mask.magFilter = THREE.LinearFilter; mask.minFilter = THREE.LinearFilter; mask.generateMipmaps = false; mask.needsUpdate = true
  return mask
}

/** Shared PBR layer; alphaMap is supplied only for soft soil/rock overlays. */
export function createTerrainLayerMaterial(diffuse: THREE.Texture, normal: THREE.Texture, arm: THREE.Texture, alphaMap?: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ map: diffuse, normalMap: normal, aoMap: arm, roughnessMap: arm, metalnessMap: arm, ...(alphaMap ? { alphaMap } : {}),
    transparent: Boolean(alphaMap), opacity: 1, depthWrite: !alphaMap, polygonOffset: Boolean(alphaMap), polygonOffsetFactor: -1,
    aoMapIntensity: .42, roughness: .96, metalness: .015, side: THREE.FrontSide, dithering: true })
  // The grass_ground scan includes dry soil; a modest sRGB sage reflectance keeps
  // its green vegetation legible without replacing its source colour/detail.
  material.color.set(alphaMap ? '#ffffff' : '#c6d8b5')
  material.normalScale.set(.32, .32)
  return material
}

export function createRoadMaterial(diffuse: THREE.Texture, normal: THREE.Texture, arm: THREE.Texture) {
  const material = createTerrainLayerMaterial(diffuse, normal, arm)
  material.vertexColors = true
  material.color.set('#ffffff')
  material.roughness = .88
  material.metalness = .01
  material.normalScale.set(.23, .23)
  material.aoMapIntensity = .28
  material.transparent = true; material.depthWrite = false
  material.onBeforeCompile = shader => {
    shader.vertexShader = `attribute vec2 profile; varying vec4 vTrack;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrack = vec4(uv,profile);')
    shader.fragmentShader = `varying vec4 vTrack;\n${FIELD_GLSL}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 lane = vTrack.xy * vec2(3.,4.);
        float pebbles = field(lane * 7.8), wash = field(lane * vec2(1.16,.64));
        float s = abs(vTrack.x - .5 + (field(vec2(lane.y * .29, 5.))-.5)*.033);
        float edge = s + (wash-.5)*.14 + (pebbles-.5)*.068;
        float shoulder = 1. - smoothstep(.326,.457,edge);
        float r = (s-.223 + .013*(pebbles-.5) + .038*(wash-.5)) * 22.;
        float rut = exp(-r*r);
        float center = (1.-smoothstep(.02,.16,s)) * smoothstep(.29,.78,wash);
        float wet = smoothstep(.45,.81,wash + .23*rut + .1*pebbles - abs(vTrack.z)*.42);
        vec3 stones = texture2D(map,lane * .81).rgb;
        float grain = dot(stones, vec3(.62,1.2,.33)) + field(lane*23.)*.48;
        vec3 gravel = diffuseColor.rgb * vec3(.78,1.24,1.46) * (.48 + .33*pebbles + .62*grain);
        diffuseColor.rgb = mix(gravel,vec3(.067,.094,.033),center*.58);
        diffuseColor.rgb *= (1. - rut * .48) * (1.-wet*.26);
        diffuseColor.a *= shoulder * (1.-center*.43) * smoothstep(.19, .72, vTrack.w + (wash - .5) * .77 + (pebbles-.5) * .21);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(max(.57,roughnessFactor),.24,wet);`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += vec3(.084,.115,.135) * wet * (.24+.76*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.));
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'astra-gravel'
  return material
}

/** World-space contact and soft tree shadows in the spare terrain control channel. */
function paintContact(pixels: Uint8Array, resolution: number) {
  const scale = (resolution - 1) / TERRAIN_SIZE
  const spot = (x: number, z: number, radius: number, strength: number) => {
    const cx = (x + WORLD.terrainHalfSize) * scale, cy = (WORLD.terrainHalfSize - z) * scale, r = radius * scale
    for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(resolution - 1, cy + r); j++) {
      for (let i = Math.max(0, Math.floor(cx - r)); i <= Math.min(resolution - 1, cx + r); i++) {
        const falloff = Math.max(0, 1 - ((i - cx) ** 2 + (j - cy) ** 2) / (r * r))
        const index = (j * resolution + i) * 4 + 3
        pixels[index] = Math.round(pixels[index] * (1 - strength * falloff * falloff))
      }
    }
  }
  for (const { x, z, size } of valley.trees) {
    spot(x, z, size * 2.35, .56)
    // The sun is northwest of the valley. Two tapered spots project the crown southeast.
    spot(x + size * 1.8, z + size * 1.5, size * 2.9, .43)
    spot(x + size * 3.5, z + size * 2.9, size * 2.3, .29)
  }
  for (const { x, z, size } of scree.outcrops) spot(x, z, size * 2.14, .78)
  for (const { buildings } of SETTLEMENTS) for (const { x, z, size } of buildings) {
    spot(x, z, 2.6 * size, .63)
    spot(x + size, z + size * .8, 2.3 * size, .31)
  }
}

/** One opaque pass with 13 unique terrain samplers. Use measured luminance
 * from the dry grass scan for the wet meadow, retaining its small-scale detail. */
export function createCinematicTerrainMaterial(textures: THREE.Texture[], resolution = 512) {
  const pixels = new Uint8Array(resolution * resolution * 4)
  for (let y = 0; y < resolution; y++) for (let x = 0; x < resolution; x++) {
    const wx = (x / (resolution - 1) - .5) * TERRAIN_SIZE, wz = (.5 - y / (resolution - 1)) * TERRAIN_SIZE
    const w = terrainLayerWeights(wx, wz), i = (y * resolution + x) * 4
    let court = 0
    for (const { court: p } of SETTLEMENTS) {
      if (Math.abs(wx - p.x) > 4 || Math.abs(wz - p.z) > 4) continue
      court = Math.max(court, .72 * (1 - THREE.MathUtils.smoothstep(Math.hypot(wx - p.x, wz - p.z), 1.4, 3.9)))
    }
    pixels[i] = Math.round(w.forest * (1 - court) * 255)
    pixels[i + 1] = Math.round(Math.max(w.soil, court) * 255)
    pixels[i + 2] = Math.round(w.rock * 255); pixels[i + 3] = 255
  }
  paintContact(pixels, resolution)
  const control = new THREE.DataTexture(pixels, resolution, resolution)
  control.magFilter = control.minFilter = THREE.LinearFilter; control.needsUpdate = true
  const material = createTerrainLayerMaterial(textures[0], textures[1], textures[2])
  material.color.set('#ffffff'); material.metalness = 0; material.normalScale.set(.48, .48)
  material.onBeforeCompile = shader => {
    shader.uniforms.uCover = { value: control }
    for (let layer = 1; layer < 4; layer++) for (let map = 0; map < 3; map++) shader.uniforms[`uLayer${layer}${map}`] = { value: textures[layer * 3 + map] }
    const declarations = Array.from({ length: 3 }, (_, l) => Array.from({ length: 3 }, (_, m) => `uniform sampler2D uLayer${l + 1}${m};`).join('\n')).join('\n')
    shader.vertexShader = `varying vec2 vTerrainWorld;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainWorld = vec2(position.x, -position.y);')
    shader.fragmentShader = `varying vec2 vTerrainWorld;
      uniform sampler2D uCover;
      ${FIELD_GLSL}
      ${declarations}
      vec4 coverWeights;
      vec3 coverArm;
      vec3 coverNormal;
      vec3 coverColor(sampler2D source, vec2 p) {
        vec3 detail = texture2D(source, p).rgb;
        vec2 macroUv = mat2(.8, -.6, .6, .8) * p * .33 + vec2(.37, .13);
        return mix(detail, texture2D(source, macroUv).rgb, .26);
      }
      ${shader.fragmentShader}`.replace('#include <map_fragment>', `
        vec2 p = vTerrainWorld;
        float grove = field(p * .048 + vec2(14.,7.));
        float patchNoise = field(p * .22 + grove * 2.1);
        float tuft = field(p * 1.3);
        float flecks = field(p * 6.2);
        float variation = (patchNoise - .5) * .57 + (tuft - .5) * .26 + (flecks - .5) * .17;
        vec2 detailUv = (p * vec2(1.,-1.) + vec2(patchNoise,grove) * 1.1) / 4.3;
        vec4 control = texture2D(uCover, vec2(p.x / ${terrainSizeGLSL} + .5, .5 - p.y / ${terrainSizeGLSL}));
        vec3 layers = smoothstep(vec3(.055,.065,.23), vec3(.87,.8,.79), control.rgb + variation * vec3(.76,.6,1.1));
        layers.g = max(layers.g, smoothstep(.15,.75,control.g));
        layers.rb *= 1.-layers.g;
        layers.b *= 1.-layers.r*.67;
        coverWeights = vec4(max(.0, 1. - min(1., layers.r+layers.g+layers.b)), layers);
        coverWeights /= dot(coverWeights, vec4(1.));
        vec3 scan = coverColor(map, detailUv);
        float value = dot(scan,vec3(.29,.58,.13));
        float young = smoothstep(.14,.86,grove * .7 + patchNoise * .3 + variation * .6);
        vec3 moss = mix(vec3(.24,.66,.34), vec3(.82,1.66,.36), young);
        vec3 green = mix(value*moss, scan * vec3(.44,1.15,.83), .26);
        vec3 floorColor = coverColor(uLayer10, detailUv) * mix(vec3(.24,.46,.37), vec3(.52,.58,.42),patchNoise);
        vec3 soilColor = coverColor(uLayer20, detailUv) * vec3(1.18,.87,.72);
        vec3 rockColor = coverColor(uLayer30, detailUv) * mix(vec3(.35,.52,.48),vec3(.65,.73,.73),tuft);
        diffuseColor.rgb *= green * coverWeights.x + floorColor * coverWeights.y + soilColor * coverWeights.z + rockColor * coverWeights.w;
        float cloud = field(p*.024+vec2(23.,11.));
        diffuseColor.rgb *= (.7 + .5*cloud + .27*variation) * control.a;
        coverNormal = texture2D(normalMap, detailUv).xyz * coverWeights.x + texture2D(uLayer11, detailUv).xyz * coverWeights.y + texture2D(uLayer21, detailUv).xyz * coverWeights.z + texture2D(uLayer31, detailUv).xyz * coverWeights.w;
        coverArm = texture2D(roughnessMap, detailUv).rgb * coverWeights.x + texture2D(uLayer12, detailUv).rgb * coverWeights.y + texture2D(uLayer22, detailUv).rgb * coverWeights.z + texture2D(uLayer32, detailUv).rgb * coverWeights.w;
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(coverArm.g * roughness - .2 * coverWeights.z, .46, .92);')
       .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
       .replace('#include <normal_fragment_maps>', `vec3 mapN = coverNormal * 2. - 1.; mapN.xy *= normalScale; normal = normalize(tbn * mapN);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(1., coverArm.r, aoMapIntensity);')
  }
  material.customProgramCacheKey = () => 'sz04r-cinematic-ground-v1'
  return { material, control }
}

export function createBankMaterial(diffuse: THREE.Texture, normal: THREE.Texture, arm: THREE.Texture, contact: THREE.Texture) {
  const material = createTerrainLayerMaterial(diffuse, normal, arm)
  material.vertexColors = true; material.transparent = true; material.depthWrite = false
  material.color.set('#fffcf5'); material.roughness = .84; material.normalScale.set(.42, .42)
  material.onBeforeCompile = shader => {
    shader.uniforms.uBankShadow = { value: contact }
    shader.vertexShader = `varying vec2 vBankUv; varying vec2 vBankPosition;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBankUv = uv; vBankPosition = position.xz;')
    shader.fragmentShader = `uniform sampler2D uBankShadow; varying vec2 vBankUv; varying vec2 vBankPosition;\n${FIELD_GLSL}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dist = abs(vBankUv.x - .5);
        vec2 s = vBankUv * vec2(6.6,4.);
        float grit = field(s * 8.);
        float erosion = field(s * 1.5) * .55 + field(s * .63)*.45;
        float wet = 1. - smoothstep(.23, .38, dist + (grit-.5) * .03 + (erosion-.5)*.08);
        diffuseColor.a *= 1.-smoothstep(.3, .47, dist + (erosion-.5)*.24 + (grit-.5)*.072);
        diffuseColor.rgb *= mix(vec3(.93,1.1,1.22), vec3(.34,.53,.72), wet);
        float shadow = texture2D(uBankShadow,vBankPosition * vec2(1.,-1.) / ${terrainSizeGLSL} + .5).a;
        diffuseColor.rgb *= shadow*(.54 + grit * .46 + .49*erosion);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.88,.52,wet);`)
  }
  material.customProgramCacheKey = () => 'astra-wet-bank'
  return material
}

/** Raise just the sediment lip above the water edge, tapering both ways.
 * The underlying ground mesh and the river's plan view are untouched. */
export function createRiverBed(path: readonly GroundPoint[]) {
  const banks = createGroundRibbon(path, 3.36, .04, '#fef9f1')
  const river = createGroundRibbon(path, 1.68, .11, '#ffffff')
  const { position, uv } = banks.attributes
  for (let i = 0; i < position.count; i++) {
    const shore = Math.abs(uv.getX(i) - .5)
    const h = field(position.getX(i) * .86, position.getZ(i) * .86)
    const lip = Math.max(0, 1 - Math.abs(shore - .375) * 8)
    position.setY(i, position.getY(i) + lip * (.082 + h * .14))
  }
  // On cross slopes, bias shallow water toward a level cross section. Keep
  // both surfaces within the shallow visual layer above the flight grid.
  const channel = river.attributes.position
  for (let i = 0; i < channel.count; i++) {
    const centre = path[Math.floor(i / 9)]
    const y = channel.getY(i), dy = terrainHeight(centre.x, centre.z) + .11 - y
    channel.setY(i, y + THREE.MathUtils.clamp(dy, -.031, .053))
  }
  river.computeVertexNormals()
  banks.computeVertexNormals()
  return { banks, river }
}

/** A shallow silt-laden torrent. Mix two advected fields using signed local
 * grade instead of multiplying time by a spatially varying speed (UV tearing).
 * Only the optical normal changes. The channel stays on the mission surface. */
export function createWaterMaterial(contact?: THREE.Texture) {
  const time = { value: 0 }
  const material = new THREE.MeshStandardMaterial({ roughness: .35, metalness: 0, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    shader.uniforms.uMonsoonTime = time
    shader.uniforms.uRiverShadow = { value: contact }
    shader.vertexShader = `attribute vec2 profile; varying vec3 vFlow; varying vec2 vRiverPosition;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = vec3(uv,profile.x); vRiverPosition = position.xz;')
    shader.fragmentShader = `
      uniform float uMonsoonTime;
      uniform sampler2D uRiverShadow;
      varying vec2 vRiverPosition;
      varying vec3 vFlow;
      ${FIELD_GLSL}
      float current(vec2 p, float travel, float direction) {
        return mix(field(p+vec2(0.,travel)),field(p-vec2(0.,travel)),direction);
      }
      ${shader.fragmentShader}`
      .replace('#include <color_fragment>', `
        vec2 q = vec2((vFlow.x-.5)*3.36, vFlow.y*4.);
        float downhill = smoothstep(-.075,.075,vFlow.z);
        float rapids = smoothstep(.08,.52,abs(vFlow.z));
        float edgeNoise = field(q*1.9)*.68 + field(q*8.2)*.32;
        float occlusion = ${contact ? `texture2D(uRiverShadow,vRiverPosition * vec2(1.,-1.)/${terrainSizeGLSL}+.5).a` : '1.'};
        float shoal = 1.-occlusion;
        float shore = abs(q.x) + (edgeNoise-.5)*.59 + (field(q*.51)-.49)*.25;
        if (shore > 1.57) discard;
        float margin = smoothstep(.98,1.58,shore);
        float slack = field(q * vec2(1.7,.76));
        float t = uMonsoonTime;
        vec2 eddy = q + vec2(slack-.5,edgeNoise-.5)*.24;
        float streak = current(eddy * vec2(7.7,1.25), t*1.36, downhill);
        float wave = current(eddy * vec2(3.6,5.6) + streak*.73, t*3.4, downhill);
        float caps = current(eddy * vec2(12.,9.8)+vec2(wave,slack), t*7.8, downhill);
        float distant = smoothstep(14.,60.,length(vViewPosition));
        float bubbles = current(eddy * vec2(31.,24.)+vec2(streak,wave)*2., t*9., downhill);
        float foam = smoothstep(.63,.89,streak*.2+wave*.26+caps*.29+bubbles*.25+rapids*.054+margin*.08);
        foam = max(foam, smoothstep(1.24,1.58,shore) * smoothstep(.35,.81,edgeNoise) * caps);
        foam = max(foam,shoal*smoothstep(.21,.82,wave*.52 + bubbles*.48));
        float silt = smoothstep(.22,.85,streak*.52 + slack*.48);
        vec3 water = mix(vec3(.027,.055,.047),vec3(.219,.133,.049),silt);
        diffuseColor.rgb = water * (.8+.31*wave) * (1.-margin*.52);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 axisX = cross(dy,normal), axisY = cross(normal,dx);
        float det = dot(axisX,dx);
        float swell = ((wave-.5)*.021 + (caps-.5)*.006 + (streak-.5)*.008 + (bubbles-.5)*.0017) * (.65 + rapids*.58);
        vec3 grad = (dFdx(swell)*axisX + dFdy(swell)*axisY) * sign(det);
        normal = normalize(normal - grad / max(.000001,abs(det)) * (1.-distant*.72));`)
      .replace('#include <opaque_fragment>', `
        vec3 viewRay = normalize(vViewPosition);
        float facing = saturate(dot(viewRay, normal));
        float film = .058 + .51 * pow(1.-facing, 3.);
        #ifdef USE_ENVMAP
          vec3 reflection = getIBLRadiance(viewRay,normal,.12) * vec3(.73,.88,.99);
        #else
          vec3 reflection = vec3(.24,.32,.38);
        #endif
        outgoingLight = mix(totalDiffuse + min(totalSpecular,vec3(.19)) * (1.-.6*margin), reflection, film*(1.-margin*.57));
        outgoingLight += vec3(.039,.046,.054) * smoothstep(.48,.91,wave) * (.31+rapids);
        outgoingLight = mix(outgoingLight,vec3(.51,.52,.46),foam*(.63+.37*rapids));
        outgoingLight *= .18 + occlusion*.82;
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => contact ? 'astra-torrent-contact' : 'astra-torrent'
  return { material, time }
}
