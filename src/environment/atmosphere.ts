import * as THREE from 'three'
import { terrainHeight } from '../mission'
import { TERRAIN_CELLS, WORLD } from '../world'
import { field, FIELD_GLSL } from './field'

export const WORLD_LIGHTING = {
  ambient: .27, hemisphere: .74, directional: 2.18,
  direction: [-44, 54, -37] as [number, number, number],
  background: '#93acb3', fog: [17, 285] as [number, number],
  environmentIntensity: .34, backgroundIntensity: .66,
}

const stormHaze = new THREE.Color('#a8b3b8')

/** Drives the existing fog and light rig, with a baseline view for offscreen captures. */
export function bindWeatherAtmosphere(scene: THREE.Scene, fog: THREE.Fog, sun: THREE.DirectionalLight, sky: THREE.HemisphereLight, mountainWeather: { value: number }, mountainFlash: { value: number }) {
  const weatherFog = fog.clone()
  let intensity = 0, flash = 0

  function apply(nextIntensity: number, nextFlash: number) {
    if (intensity === nextIntensity && flash === nextFlash) return
    intensity = nextIntensity
    flash = nextFlash
    if (scene.fog === fog || scene.fog === weatherFog) {
      scene.fog = intensity > 0 ? weatherFog : fog
      // A long falloff keeps the next ridgeline readable in heavier weather.
      // Tint toward the overcast horizon instead of the clearer fallback sky.
      weatherFog.near = 19
      weatherFog.far = 310 - 77 * intensity
      weatherFog.color.copy(stormHaze)
    }
    sun.intensity = WORLD_LIGHTING.directional - .45 * intensity
    sky.intensity = WORLD_LIGHTING.hemisphere + .075 * intensity
    mountainWeather.value = intensity
    mountainFlash.value = intensity > 0 ? flash : 0
  }

  return {
    apply,
    suspend() {
      if (intensity === 0) return
      const previousIntensity = intensity, previousFlash = flash
      apply(0, 0)
      return () => apply(previousIntensity, previousFlash)
    },
  }
}

// Off-axis spurs with broad shoulders and a low saddle at the head of the valley.
// A maximum keeps adjacent peaks from adding up into a single enclosing wall.
const peaks = [
  [-134, -144, 34, 66, 50], [63, -167, 27, 79, 58], [186, -76, 41, 65, 100],
  [-82, -268, 78, 134, 75], [192, -246, 99, 125, 108], [322, 97, 83, 102, 153],
  [113, 172, 42, 115, 68], [-116, 197, 54, 111, 90], [-193, 33, 46, 69, 110],
  [-291, -172, 92, 111, 111], [-321, 224, 91, 126, 83], [29, 302, 86, 90, 68],
  [-366, -372, 149, 198, 164], [36, -428, 137, 223, 117], [360, -312, 155, 98, 128],
  [440, -68, 108, 102, 145], [352, 365, 158, 196, 193], [-154, 444, 164, 240, 117],
  [-451, 8, 133, 125, 215],
]

export function backdropHeight(x: number, z: number) {
  const edge = Math.hypot(Math.max(0, Math.abs(x) - WORLD.terrainHalfSize), Math.max(0, Math.abs(z) - WORLD.terrainHalfSize))
  if (edge <= 0) return terrainHeight(x, z)
  const px = x + 33 * (field(x * .013, z * .013) - .5)
  const pz = z + 38 * (field(z * .009, x * .009 + 7) - .5)
  let peak = 0
  for (const [cx, cz, height, width, depth] of peaks) {
    const r2 = ((px - cx) / width) ** 2 + ((pz - cz) / depth) ** 2
    if (r2 < 4) peak = Math.max(peak, height * Math.exp(-r2 * 1.4))
  }
  const relief = (field(px * .029, pz * .029) - .5) * 13 + (field(x * .079, z * .079) - .5) * 6
    + (field(z * .21, x * .21) - .5) * 2.8
  const escarpment = THREE.MathUtils.smoothstep(peak + relief, 48, 58) * 13
  return THREE.MathUtils.lerp(terrainHeight(x, z), peak - 9 + relief + escarpment, THREE.MathUtils.smoothstep(edge, 0, 58))
}

/** The innermost ring welds exactly to the playable mesh. All other
 * elevations come from world coordinates, independent of the apron topology. */
export function createValleyBackdrop() {
  const positions: number[] = [], indices: number[] = []
  const half = WORLD.terrainHalfSize, count = 4 * TERRAIN_CELLS, layers = 70
  for (let layer = 0; layer <= layers; layer++) for (let i = 0; i <= count; i++) {
    const side = Math.min(3, Math.floor(i / TERRAIN_CELLS)), along = (i - side * TERRAIN_CELLS) * WORLD.terrainStep - half
    const bx = side === 0 ? along : side === 1 ? half : side === 2 ? -along : -half
    const bz = side === 0 ? -half : side === 1 ? along : side === 2 ? half : -along
    const scale = (half + layer * 1.55 + layer * layer * .077) / half
    const x = bx * scale, z = bz * scale
    positions.push(x, backdropHeight(x, z), z)
    if (layer < layers && i < count) {
      const n = layer * (count + 1) + i
      indices.push(n, n + 1, n + count + 1, n + 1, n + count + 2, n + count + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // Duplicate endpoints share a normal across the NW diagonal.
  const normals = geometry.getAttribute('normal')
  for (let n = 0; n < positions.length / 3; n += count + 1) {
    const normal = new THREE.Vector3().fromBufferAttribute(normals, n).add(new THREE.Vector3().fromBufferAttribute(normals, n + count)).normalize()
    for (const i of [n, n + count]) normals.setXYZ(i, normal.x, normal.y, normal.z)
  }
  return geometry
}

/** Haze pools in low ravines and thins over high faces. A separate long
 * distance curve keeps remote ridges visible beyond the playable fog range. */
export function createBackdropMaterial(weather = { value: 0 }, flash = { value: 0 }) {
  return new THREE.ShaderMaterial({
    uniforms: { sun: { value: new THREE.Vector3(...WORLD_LIGHTING.direction).normalize() }, weather, flash, stormHaze: { value: stormHaze } },
    vertexShader: `
      varying vec3 vPoint, vSlope;
      void main() {
        vPoint = position;
        vSlope = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 vPoint, vSlope;
      uniform vec3 sun;
      uniform float weather, flash;
      uniform vec3 stormHaze;
      ${FIELD_GLSL}
      void main() {
        vec2 p = vPoint.xz;
        float height = vPoint.y;
        float dist = length(cameraPosition - vPoint);
        vec3 n = normalize(vSlope);
        float ravine = field(p*.032) * .55 + field(p*.105) * .3 + field(p*.42) * .15;
        float slope = smoothstep(.19, .64, 1. - n.y + (ravine - .5) * .5);
        float light = .48 + .67 * max(0., dot(n, sun));
        vec3 cover = mix(vec3(.022,.067,.046),vec3(.11,.17,.074),ravine);
        vec3 cliff = mix(vec3(.056,.066,.07),vec3(.17,.17,.143), field(vec2(p.x*.19+p.y*.17,height*.036)));
        vec3 surface = mix(cover, cliff, slope) * light * (.72 + .42 * field(p*.84));
        float pooling = 1. - smoothstep(-12., 52., height + 28. * (field(p*.019) - .5));
        float air = 1.-exp(-max(0.,dist-20.)*(.0047+.0033*pooling));
        vec3 haze = mix(vec3(.34,.49,.56), vec3(.61,.7,.76), smoothstep(90.,490.,dist));
        vec3 color = mix(surface, haze, air * air);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (weather > 0.) {
          // Use the same horizon tint as the playable fog, with extra
          // attenuation in saddles and a little contrast on high faces.
          float relief = smoothstep(22., 113., height);
          float fogDepth = smoothstep(19., 310. - 77. * weather, dist);
          vec3 horizon = linearToOutputTexel(vec4(stormHaze, 1.)).rgb;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, horizon, fogDepth * (.81 + .11 * pooling - .17 * relief));
          if (flash > 0.) {
            // Distant cloud light catches one side of the valley. The
            // foreground light rig and HDR sky never flash.
            vec2 storm = (p - vec2(-95., -270.)) / vec2(177., 206.);
            float glow = (1. - smoothstep(.06, 1., dot(storm, storm))) * smoothstep(145., 280., dist);
            gl_FragColor.rgb += vec3(.043, .048, .056) * flash * glow;
          }
        }
      }`,
  })
}
