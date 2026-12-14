import * as THREE from 'three'
import { terrainHeight } from '../mission'
import { withinFlightBounds } from '../world'
import { field, FIELD_GLSL } from './field'
import { gradientAt, inProtectedArea, LANDSLIDES, pathDistance, RIVER_PATH, ROAD_PATHS, seededRandom, valley, VISUAL_SEED, type Scatter } from './generation'

/** Angular, bedded rock. Warp by position so the non-indexed faces stay welded. */
export function createBasaltGeometry(detail: 0 | 1) {
  const geometry = new THREE.IcosahedronGeometry(1, detail)
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const chip = (field(4 + x * 2.8 - y, 8 + z * 3.1) - .5) * .31
    p.setXYZ(i, (x + y * .19) * (1 + chip),
      Math.min(.72 + x * .14, y + chip) + .08 * z,
      (z - x * .14) * (1 + chip))
  }
  geometry.computeVertexNormals()
  return geometry
}

export function createBasaltMaterial(stone: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ roughness: .66 })
  material.onBeforeCompile = shader => {
    shader.uniforms.uStone = { value: stone }
    shader.vertexShader = `varying vec4 vBoulder;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBoulder = vec4((instanceMatrix * vec4(position,1.)).xyz, position.y);`)
    shader.fragmentShader = `uniform sampler2D uStone; varying vec4 vBoulder;\n${FIELD_GLSL}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = vBoulder.xyz;
        vec3 axis = abs(normalize(cross(dFdx(p),dFdy(p))));
        axis = pow(axis, vec3(4.));
        axis /= dot(axis,vec3(1.));
        vec3 grain = texture2D(uStone,p.yz*.54).rgb * axis.x +
          texture2D(uStone,p.xz*.54).rgb * axis.y + texture2D(uStone,p.xy*.54).rgb * axis.z;
        vec2 strata = p.xz + p.y * vec2(.62,1.14);
        float speckle = field(strata*21.);
        float seam = field(strata*2.7);
        float moss = smoothstep(.61,.91,.44*seam+.19*speckle+vBoulder.w*.405 + grain.g*.47);
        float dry = smoothstep(.04,.59,vBoulder.w+speckle*.13);
        diffuseColor.rgb *= grain * mix(vec3(3.6), vec3(2.21,3.94,1.03), moss) *
          (.42 + .52*dry + speckle*.21);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .37 + dry*.42;')
  }
  material.customProgramCacheKey = () => 'astra-basalt'
  return material
}

/** Concentrate displaced stones at bends, cut banks, and the toes of slides.
 * Stones in flight corridors are kept low and away from the landing sites. */
export function generateScree() {
  const random = seededRandom(VISUAL_SEED + 13)
  const outcrops = [...valley.rocks], gravel: Scatter[] = []
  const add = (x: number, z: number, radius: number, yaw: number, variant: number) => {
    if (!withinFlightBounds(x, z) || inProtectedArea({ x, z }, radius)) return
    // Keep the disused ford readable through the riverbank debris.
    if (radius > .29 && pathDistance({ x, z }, ROAD_PATHS[2]) < 1.25 + radius) return
    const row = { x, y: terrainHeight(x, z), z, size: radius, yaw: yaw + (random() - .5) * 1.4, variant }
    if (radius > .29) outcrops.push(row)
    else gravel.push(row)
  }
  RIVER_PATH.forEach(({ x,z }, i) => {
    if (!i) return
    const prev = RIVER_PATH[i - 1], yaw = Math.atan2(x - prev.x, z - prev.z)
    const dx = Math.sin(yaw), dz = Math.cos(yaw)
    const steep = gradientAt(x,z).slope
    for (const side of [-1,1]) {
      const bank = field(x * .28 + side * 7, z * .36)
      if (bank < .24) continue
      const shoal = random() < .035 + steep * .18
      const centre = shoal ? .45 + random() * .79 : 1.48 + random() * .55
      const base = (.19 + .61 * bank * bank) * (shoal ? 1.15 : 1)
      for (let n = 0; n < 3 + bank * 6; n++) {
        const along = random() * 1.42 - .94, across = side * (centre + (random() - .5) * .81)
        const size = base * (n === 0 ? 1 : (.09 + .56 * random() ** 3))
        add(x + along * dx + across * dz, z + along * dz - across * dx, size, yaw, n % 3)
      }
    }
  })
  for (const { path, width } of LANDSLIDES) {
    for (let n = 0; n < path.length * 4; n++) {
      const t = Math.sqrt(random()), p = path[Math.floor(t * path.length)]
      const x = p.x + (random() - .5) * width * 1.52, z = p.z + (random() - .5) * width * 1.52
      const { dx, dz } = gradientAt(x,z)
      add(x, z, .06 + random() ** 3 * .81 * t, Math.atan2(dx,dz), 3)
    }
  }
  for (const path of ROAD_PATHS) for (let i = 1; i < path.length; i++) {
    const p = path[i], yaw = Math.atan2(p.x - path[i-1].x,p.z - path[i-1].z)
    const edge = (random() < .5 ? 1 : -1) * (.83 + random() * .52)
    if (random() < .52) continue
    for (let n = 0; n < 5; n++) {
      add(p.x + Math.cos(yaw) * edge + random() * .6 - .3, p.z - Math.sin(yaw) * edge + random() * .6 - .3,
        .026 + random() ** 2 * .103, yaw, 1)
    }
  }
  return { outcrops, gravel }
}

export const scree = generateScree()

export function makeRocks(rocks: Scatter[]) {
  return rocks.map(({ x, y, z, size, yaw, variant }) => {
    const split = field(x * 7, z * 7), height = size * (.58 + split * .68)
    const { dx, dz } = gradientAt(x,z)
    const roll = (Math.cos(yaw)*dx - Math.sin(yaw)*dz) * .63
    const pitch = -(Math.sin(yaw)*dx + Math.cos(yaw)*dz) * .63
    const turn = new THREE.Euler(pitch, yaw, roll, 'YXZ').reorder('XYZ')
    return {
      position: new THREE.Vector3(x, y + size * .095, z).toArray(),
      scale: new THREE.Vector3(size * (.73 + split * .38), height, size * (1.46 - split * .35)).toArray(),
      rotation: new THREE.Vector3(turn.x, turn.y, turn.z).toArray(),
      color: ['#575c57','#6e6e63','#474b48','#835d46'][variant],
    }
  })
}
