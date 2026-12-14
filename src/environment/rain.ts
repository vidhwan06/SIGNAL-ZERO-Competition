import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments } from 'three'
import { seededRandom } from './generation'
import { RAIN_BUDGET, type WeatherQuality } from './weather'

const NEAR_SPAN = 20
const FAR_SPAN = 39
const HEIGHT = 18
// World-space slope of the rain. Faster drops follow the same wind direction.
const WIND_X = .21
const WIND_Z = .09

function wrap(value: number, span: number) {
  return value - span * Math.floor(value / span)
}

export function createRain(quality: Exclude<WeatherQuality, 'off'>) {
  const count = RAIN_BUDGET[quality]
  const random = seededRandom(7301)
  const drops = new Float32Array(count * 5)
  for (let i = 0; i < count; i++) {
    const offset = i * 5, span = i % 3 === 2 ? FAR_SPAN : NEAR_SPAN
    drops[offset] = random() * span
    drops[offset + 1] = random() * HEIGHT
    drops[offset + 2] = random() * span
    drops[offset + 3] = 12 + random() * 10
    drops[offset + 4] = .75 + random() * .5
  }

  const positions = new Float32Array(count * 6)
  const colors = new Float32Array(count * 8).fill(1)
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage)
  const color = new BufferAttribute(colors, 4).setUsage(DynamicDrawUsage)
  const geometry = new BufferGeometry().setAttribute('position', position).setAttribute('color', color)
  const material = new LineBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false, fog: false })
  const lines = new LineSegments(geometry, material)
  lines.visible = false
  lines.frustumCulled = false
  lines.userData.auraCaptureExclude = true

  function update(elapsed: number, intensity: number, cameraX: number, cameraY: number, cameraZ: number, forward: { x: number; y: number; z: number }) {
    lines.visible = intensity > 0
    if (!lines.visible) return

    // Camera heading selects which part of each field to draw. Wrapped drops
    // retain their world position until they cross a faded field boundary.
    const nx = cameraX + forward.x * 7, ny = cameraY + forward.y * 7, nz = cameraZ + forward.z * 7
    const fx = cameraX + forward.x * 19, fy = cameraY + forward.y * 19, fz = cameraZ + forward.z * 19
    const opacity = .4 + .33 * intensity
    for (let i = 0; i < count; i++) {
      const drop = i * 5, vertex = i * 6, rgba = i * 8
      const far = i % 3 === 2, span = far ? FAR_SPAN : NEAR_SPAN
      const cx = far ? fx : nx, cy = far ? fy : ny, cz = far ? fz : nz
      const speed = drops[drop + 3]
      const travel = elapsed * speed
      const x = wrap(drops[drop] + travel * WIND_X - cx + span / 2, span) - span / 2
      const y = wrap(drops[drop + 1] - travel - cy + HEIGHT / 2, HEIGHT) - HEIGHT / 2
      const z = wrap(drops[drop + 2] + travel * WIND_Z - cz + span / 2, span) - span / 2
      const worldX = x + cx, worldY = y + cy, worldZ = z + cz
      const dx = worldX - cameraX, dy = worldY - cameraY, dz = worldZ - cameraZ
      const depth = dx * forward.x + dy * forward.y + dz * forward.z
      const fade = Math.max(0, Math.min(1, (span / 2 - Math.abs(x)) / 4, (span / 2 - Math.abs(z)) / 4,
        (HEIGHT / 2 - Math.abs(y)) / 2.5, (depth - 2.4) / 4.3))
      const length = (far ? .055 : .034) * speed * (.74 + .42 * intensity) * drops[drop + 4]
      const alpha = fade * opacity * (far ? .76 : 1) / (1 + depth * depth * .0016)
      positions[vertex] = worldX - WIND_X * length
      positions[vertex + 1] = worldY + length
      positions[vertex + 2] = worldZ - WIND_Z * length
      positions[vertex + 3] = worldX
      positions[vertex + 4] = worldY
      positions[vertex + 5] = worldZ
      // A muted tail is visible against brighter cloud, while a narrow,
      // lighter head reads against dark terrain. Both fade with depth.
      colors[rgba] = .16
      colors[rgba + 1] = .23
      colors[rgba + 2] = .28
      colors[rgba + 3] = alpha * .55
      colors[rgba + 4] = .76
      colors[rgba + 5] = .87
      colors[rgba + 6] = .91
      colors[rgba + 7] = alpha
    }
    position.needsUpdate = true
    color.needsUpdate = true
  }

  return { lines, update, dispose: () => { geometry.dispose(); material.dispose() } }
}
