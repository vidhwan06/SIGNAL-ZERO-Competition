import * as THREE from 'three'
import { seededRandom } from './generation'
import { field } from './field'
import { HouseMesh, repeatingMap, type Point } from './settlementMesh'

// Keep the square drip line and the 45-degree local frame of the original four-sided roof.
// Box3.setFromObject transforms the local AABB, which is wider than the visible roof.
export const EAVE = 1.85 / Math.SQRT2
export const ROOF_YAW = Math.PI / 4
export const ROOF_ORIGIN = 1.75
const ridgeY = 2.197
const clay = ['#a15035', '#b55f3e', '#984932', '#b96240', '#92472e', '#a35639']
const columns = 16, courses = 8, pans = 32, pitch = EAVE * 2 / pans
const flute = (u: number) => .012 * Math.cos(Math.PI * u) ** 6

/** Physical courses and a scalloped drip edge keep the silhouette. Filter the
 * smaller channels into a single surface as the camera recedes. */
export function createTileFinish() {
  const size = 32, width = columns * size, height = courses * size * 2
  const albedo = new Uint8Array(width * height * 4), normal = new Uint8Array(size * size * 4)
  const random = seededRandom(226), color = new THREE.Color()
  // All pans share a cross section. Repeat one square of normals at the same
  // texel density as the larger sheet of independently fired clay colours.
  const profile = Array.from({ length: size }, (_, i) => {
    const u = (i + .5) / size, rib = flute(u)
    const slope = (flute(u - .01) - flute(u + .01)) / (.02 * pitch)
    const length = Math.hypot(1, slope)
    for (let j = 0; j < size; j++) {
      const p = (j * size + i) * 4
      normal[p] = 128 + 127 * slope / length
      normal[p + 1] = 128
      normal[p + 2] = 128 + 127 / length
      normal[p + 3] = 255
    }
    return { u, rib, seam: u > .93 ? .53 : .89 + rib * 17 }
  })
  for (let row = 0; row < courses; row++) for (let tile = 0; tile < columns; tile++) {
    color.set(clay[Math.floor(random() * clay.length)])
    const burn = .73 + random() * .16 - field(tile * .28, row * .41) * .17
    for (let j = 0; j < 2 * size; j++) for (let i = 0; i < size; i++) {
      const { u, rib, seam } = profile[i], v = (j + .5) / (size * 2)
      const p = ((row * 2 * size + j) * width + tile * size + i) * 4
      const patina = field(3 * (tile + u), 4 * (row + v))
      // Each pan rolls over its neighbour. The shaded reveal curves up at the rib.
      const lip = .064 - rib * 5 + (patina - .5) * .025
      const light = 255 * burn * seam * (v < lip ? .32 : v - lip < .03 ? 1.24 : 1)
        * (.73 + .36 * patina + .24 * random())
      albedo[p] = color.r * light
      albedo[p + 1] = color.g * light
      albedo[p + 2] = color.b * light
      albedo[p + 3] = 255
    }
  }
  const map = repeatingMap(albedo, width, height), normalMap = repeatingMap(normal, size, size)
  normalMap.repeat.set(width / size, height / size)
  const material = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: .92 })
  return { material, dispose() { material.dispose(); map.dispose(); normalMap.dispose() } }
}

type Slope = { seat: number; halfRidge: number; run: number; offset: number; tone: number }

/** Course ends are cut along the hip. The UVs follow the fall line so every
 * tile keeps its width, including the partial tiles on the two shorter slopes. */
function slope(batch: HouseMesh, tiles: HouseMesh, { seat, halfRidge, run, offset, tone }: Slope) {
  const rows = Math.round(Math.hypot(run, ridgeY - seat) / .139)
  const apex: Point = [halfRidge, ridgeY - .019, EAVE - run]
  const end: Point = halfRidge ? [-halfRidge, apex[1], apex[2]] : apex
  batch.face([-EAVE, seat - .019, EAVE], [EAVE, seat - .019, EAVE], apex, end, '#64301e')
  const uv = ([x, , z]: Point): [number, number] => [
    ((x + EAVE) / pitch + offset) / columns,
    (EAVE - z) * rows / run / courses,
  ]
  for (let row = 0; row < rows; row++) {
    const t = row / rows, taper = (EAVE - halfRidge) / rows
    const exposure = tone * (.86 + .2 * Math.sin(Math.PI * t))
    const half = EAVE - row * taper, h = seat + t * (ridgeY - seat), z = EAVE - t * run
    const top = h + (ridgeY - seat) / rows - .005, next = z - run / rows
    const corner: Point = [half - taper, top, next]
    if (!row) {
      // Join the fluted first course to a straight edge under the next overlap.
      const edge = (i: number): Point => [-EAVE + i * pitch / 6, seat + flute(i / 6), EAVE]
      const above = (x: number): Point => [x * (half - taper) / half, top, next]
      for (let i = 0; i < pans * 6; i++) {
        const a = edge(i), b = edge(i + 1)
        batch.face([a[0], seat - .031, z], [b[0], seat - .031, z], b, a, '#863e27', tone * .45, tone)
        tiles.face(a, b, above(b[0]), above(a[0]), '#ffffff', exposure, exposure * .59, uv)
      }
    } else {
      const a: Point = [-half, h, z], b: Point = [half, h, z]
      batch.face([-half, h - .005, z], [half, h - .005, z], b, a, '#8b492e', tone * .76, tone * .85)
      const tip = row === rows - 1 && !halfRidge
      tiles.face(a, b, corner, tip ? corner : [taper - half, top, next], '#ffffff', exposure, exposure * .59, uv)
    }
  }
}

/** Overlapping half-round cover tiles down a hip or along the ridge. */
function cover(batch: HouseMesh, from: Point, to: Point, ridge = false) {
  const dx = to[0] - from[0], dz = to[2] - from[2]
  batch.orient(Math.atan2(dx, dz), from[0], from[2])
  const length = Math.hypot(dx, dz), count = Math.ceil(length / .156)
  for (let i = 0; i < count; i++) {
    const color = clay[(i * 5 + 1) % clay.length]
    const start = i * length / count, end = (i + 1) * length / count
    const height = (s: number) => from[1] + (to[1] - from[1]) * s / length
      + (ridge ? Math.max(0, 1 - Math.min(s, length - s) / .105) * .045 : 0)
    const arc = (j: number, s: number, radius: number): Point =>
      [-Math.cos(Math.PI * j / 6) * radius, height(s) + Math.sin(Math.PI * j / 6) * radius, s]
    // A bed of mortar under the roll closes both flanks at grazing angles.
    const base = (s: number) => from[1] + (to[1] - from[1]) * s / length - .055
    const left: Point = [-.058, base(end), end], right: Point = [.058, base(end), end]
    const backLeft: Point = [-.043, base(start), start], backRight: Point = [.043, base(start), start]
    batch.face(backLeft, left, arc(0, end, .058), arc(0, start, .043), color, .32, .78)
    batch.face(right, backRight, arc(6, start, .043), arc(6, end, .058), color, .32, .78)
    batch.face(left, right, arc(6, end, .058), arc(0, end, .058), color, .38, .65)
    if (!i) batch.face(backRight, backLeft, arc(0, start, .043), arc(6, start, .043), color, .38, .65)
    for (let j = 0; j < 6; j++) {
      const a = arc(j, end, .058), b = arc(j + 1, end, .058)
      const c = arc(j + 1, start, .043), d = arc(j, start, .043)
      batch.face(a, b, c, d, color, 1.12, .86)
      const centre: Point = [0, height(end), end]
      batch.face(b, a, centre, centre, color, .62)
      if (!i) {
        const back: Point = [0, height(start), start]
        batch.face(d, c, back, back, color, .65)
      }
    }
  }
}

export function createHipRoof(ceiling: number, ridge: number, seed: number, tone: number) {
  const batch = new HouseMesh(), tiles = new HouseMesh(), random = seededRandom(seed)
  const seat = ceiling + .079
  for (let i = 0; i < 4; i++) {
    batch.orient(i * Math.PI / 2)
    tiles.orient(i * Math.PI / 2)
    slope(batch, tiles, { seat, halfRidge: i % 2 ? 0 : ridge, run: i % 2 ? EAVE - ridge : EAVE, offset: Math.floor(random() * columns), tone })
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    cover(batch, [x * ridge, ridgeY, 0], [x * (EAVE - .056), seat + .024, z * (EAVE - .056)])
  }
  cover(batch, [-ridge - .04, ridgeY, 0], [ridge + .04, ridgeY, 0], true)
  // Author in wall space, then return to the original roof's local coordinates.
  return { frame: batch.geometry(ROOF_ORIGIN).rotateY(-ROOF_YAW), tiles: tiles.geometry(ROOF_ORIGIN).rotateY(-ROOF_YAW) }
}
