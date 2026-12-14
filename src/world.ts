export const WORLD = { bounds: 178, terrainHalfSize: 180, terrainStep: 2 } as const
export const TERRAIN_SIZE = WORLD.terrainHalfSize * 2
export const TERRAIN_CELLS = TERRAIN_SIZE / WORLD.terrainStep

function relief(x: number, z: number) {
  const core = Math.sin(x * .12) * 3.2 + Math.cos(z * .1) * 2.7 + Math.sin((x + z) * .075) * 2.1
    + Math.sin(x * .035) * 5.5 + Math.cos(z * .035) * 3.5
  const t = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 90) / 58))
  if (!t) return core
  const spurs = 12 * Math.exp(-((x + 144) ** 2 / 3900 + (z - 113) ** 2 / 5200))
    + 16 * Math.exp(-((x - 126) ** 2 / 4400 + (z + 148) ** 2 / 3200))
    + 10 * Math.exp(-((x - 158) ** 2 / 3200 + (z - 74) ** 2 / 6800))
  return core + spurs * t * t * (3 - 2 * t)
}

const stride = TERRAIN_CELLS + 1
const samples = new Float32Array(stride * stride)
for (let row = 0; row < stride; row++) for (let col = 0; col < stride; col++) {
  samples[row * stride + col] = relief(col * WORLD.terrainStep - WORLD.terrainHalfSize, row * WORLD.terrainStep - WORLD.terrainHalfSize)
}

/** Share the render mesh's height samples and NE–SW triangle diagonal across flight, foundations and radio. */
export function terrainHeight(x: number, z: number) {
  const gx = (x + WORLD.terrainHalfSize) / WORLD.terrainStep
  const gz = (z + WORLD.terrainHalfSize) / WORLD.terrainStep
  if (!Number.isFinite(gx) || !Number.isFinite(gz) || gx < 0 || gz < 0 || gx > TERRAIN_CELLS || gz > TERRAIN_CELLS) return relief(x, z)
  const col = Math.min(TERRAIN_CELLS - 1, Math.floor(gx)), row = Math.min(TERRAIN_CELLS - 1, Math.floor(gz))
  const u = gx - col, v = gz - row, i = row * stride + col
  const nw = samples[i], ne = samples[i + 1], sw = samples[i + stride], se = samples[i + stride + 1]
  return u + v <= 1 ? nw + (ne - nw) * u + (sw - nw) * v
    : se + (sw - se) * (1 - u) + (ne - se) * (1 - v)
}

export function withinFlightBounds(x: number, z: number) {
  return Math.abs(x) <= WORLD.bounds && Math.abs(z) <= WORLD.bounds
}
