import { Float32BufferAttribute, Vector3 } from 'three'
import { terrainHeight } from '../mission'
import { seededRandom } from './generation'
import { createBasaltGeometry } from './scree'
import { HouseMesh, ironwood, timber, type Point } from './settlementMesh'

const orange = '#e45d22', canvas = '#e0d5b9', steel = '#737978'
const ground = (x: number, z: number, lift = 0): Point => [x, terrainHeight(x, z) + lift, z]

// World-space batches use the same sampled ground as the house foundations.
// The flags have a separate, small position buffer so the rest stays static.
export function createLifeline() {
  const site = new HouseMesh(), cloth = new HouseMesh(), deposits = new HouseMesh()
  const depositOpacity: number[] = []
  const random = seededRandom(5027)

  function spar(start: Point, end: Point, radius: number, color: string, sides = 4, tip = radius) {
    const axis = new Vector3().fromArray(end).sub(new Vector3().fromArray(start)).normalize()
    const across = new Vector3(0, 1, 0)
    if (Math.abs(axis.y) > .95) across.set(1, 0, 0)
    across.cross(axis).normalize()
    const up = new Vector3().crossVectors(axis, across)
    const ring = (center: Point, r: number) => Array.from({ length: sides }, (_, i) => {
      const angle = (i + .5) * 2 * Math.PI / sides
      return new Vector3().fromArray(center).addScaledVector(across, Math.cos(angle) * r)
        .addScaledVector(up, Math.sin(angle) * r).toArray()
    })
    const a = ring(start, radius), b = ring(end, tip)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      site.face(a[i], a[j], b[j], b[i], color, .82, 1)
      site.face(a[j], a[i], start, start, color, .64)
      site.face(b[i], b[j], end, end, color, 1.2)
    }
  }

  function flag(x: number, z: number, height: number) {
    const y = terrainHeight(x, z) + height
    spar(ground(x, z, -.1), [x, y + .08, z], .042, steel)
    for (let i = 0; i < 8; i++) {
      const edge = (t: number, lower: boolean): Point =>
        [x + 1.38 * t, y - .28 * t - (lower ? .68 - .34 * t : 0), z + .29 * t]
      const t = i / 8, u = (i + 1) / 8
      cloth.face(edge(t, true), edge(u, true), edge(u, false), edge(t, false), i === 2 ? canvas : orange, .76, 1)
    }
  }

  function barrier(x: number, z: number, yaw: number) {
    site.orient(yaw, x, z)
    const y = terrainHeight(x, z)
    for (const offset of [-.92, .92]) {
      const [px, , pz] = site.point(offset, 0, 0)
      const bottom = terrainHeight(px, pz) - .12, top = y + 1.06
      site.box(offset, (top + bottom) / 2, 0, .12, top - bottom, .12, ironwood)
    }
    for (let i = -3; i <= 3; i++) site.box(i * .36, y + .83, .095, .36, .31, .09, i % 2 ? orange : canvas)
    site.orient(0)
  }

  function supplies(x: number, z: number, yaw: number, tiers: number, scale = 1) {
    site.orient(yaw, x, z)
    const feet = [[-.41, -.29], [.41, -.29], [-.41, .29], [.41, .29]]
      .map(([dx, dz]) => {
        const [px, , pz] = site.point(dx * scale, 0, dz * scale)
        return { x: dx * scale, z: dz * scale, ground: terrainHeight(px, pz) - .07 }
      })
    const deck = Math.max(...feet.map(foot => foot.ground)) + .16
    for (const foot of feet) {
      site.box(foot.x, (deck + foot.ground) / 2, foot.z, .13, deck - foot.ground, .13, ironwood)
    }
    site.box(0, deck, 0, 1.03 * scale, .09, .71 * scale, timber)
    for (let i = 0; i < tiers; i++) {
      const width = scale * (i ? .67 : .94), depth = scale * (i ? .49 : .65)
      const dx = i * .09 * scale, h = deck + .195 + .31 * i
      site.box(dx, h, 0, width, .3, depth, i ? '#a98855' : '#526c69')
      site.box(dx, h + .143, 0, width + .025, .047, depth + .025, i ? '#bbb397' : '#778b80')
      for (const offset of [-.29, .31]) {
        site.box(dx + width * offset, h, 0, .036, .337, depth + .033, '#3d3c33')
      }
      site.box(dx, h + .169, depth * .13, .19, .008, .11, '#d8cfb4')
    }
    site.orient(0)
  }

  // Kelagur: a tongue of torn earth, broken fence and uprooted timber across the bend.
  function slide() {
    const banks = Array.from({ length: 19 }, (_, i) => {
      const width = .45 + Math.sin(Math.PI * i / 19) * 1.12
      const x = 59.3 - i * .28, z = -39.6 + i * .39
      return [ground(x - width * (.65 + random()), z, .078), ground(x, z, .16),
        ground(x + width * (.7 + random()), z, .082)]
    })
    for (let i = 1; i < banks.length; i++) {
      for (const j of [0, 1]) {
        site.face(banks[i - 1][j], banks[i - 1][j + 1], banks[i][j + 1], banks[i][j], '#7b452e', .54 + random() * .43, .8)
      }
    }
    const rock = createBasaltGeometry(0), vertices = rock.attributes.position
    for (let i = 0; i < 78; i++) {
      const t = random(), x = 59.3 - 5.5 * t + (random() - .5) * (1.2 + 4 * t), z = -39.6 + t * 7.6
      const r = .08 + random() ** 2 * .67
      site.orient(random() * 6, x, z)
      const y = terrainHeight(x, z) + r * .28 + .06
      const point = (index: number): Point => [vertices.getX(index) * r, y + vertices.getY(index) * r * .73, vertices.getZ(index) * r * .87]
      const color = ['#80513a', '#665c53', '#975839', '#574842'][i % 4]
      for (let j = 0; j < vertices.count; j += 3) {
        const c = point(j + 2)
        site.face(point(j), point(j + 1), c, c, color, .75 + .32 * vertices.getY(j), .75 + .32 * vertices.getY(j + 2))
      }
    }
    rock.dispose()
    site.orient(0)
    spar(ground(57, -31.9, .29), ground(58.3, -37.1, .18), .34, ironwood, 8, .19)
    spar(ground(57, -31.9, .29), ground(56.98, -31.82, .29), .26, '#b88d5e', 8)
    for (let i = 0; i < 6; i++) {
      const z = -32.6 - i * .72, x = 57 + (-z - 31.9) * .25
      spar(ground(x, z, .29 - i * .02), ground(x + (i % 2 ? 1 : -1) * (1 + random()), z - .63, .14 + random() * .7), .11, timber, 5, .033)
    }
    for (let i = 0; i < 4; i++) {
      const x = 53 + i * .95
      spar(ground(x, -36, -.1), ground(x + (i === 3 ? .58 : .04), -36, i === 3 ? .34 : 1), .084, timber)
    }
    for (const h of [.45, .83]) {
      spar(ground(53, -36, h), ground(54.9, -36, h), .07, timber)
      spar(ground(54.9, -36, h), ground(56.7, -35.6, .17), .06, timber)
    }
    barrier(51.6, -34.1, 1.48)
    flag(51.3, -32.5, 2.45)
  }

  // The red and white tower has buckled across the west road. Each bay
  // follows the grade so the broken end rests on the lower shoulder.
  function mast() {
    const x = -54.1, z = -21.9
    const corner = (bay: number, side: number): Point => {
      const s = bay < 0 ? 0 : bay
      const cx = x - s * .75, cz = z - s * .67
      const width = .5 - .033 * s
      if (bay < 0) return ground(x + (side === 2 ? 0 : side ? width : -width), z + (side === 2 ? width : -width), -.16)
      const h = terrainHeight(cx, cz) + 1.82 - .22 * s
      return [cx + (side - 1) * width, h + (side === 1 ? width : -width * .52), cz - (side - 1) * width]
    }
    for (let bay = -1; bay < 6; bay++) {
      const paint = bay === -1 ? steel : bay % 4 < 2 ? '#da4528' : canvas
      for (let j = 0; j < 3; j++) {
        const a = corner(bay, j), b = corner(bay + 1, j), c = corner(bay + 1, (j + 1) % 3)
        spar(a, b, .095, paint)
        spar(b, c, .062, paint)
        spar(a, c, .049, paint)
      }
    }
    const [tx, ty, tz] = corner(6, 1)
    spar([tx, ty, tz], [tx - 1.7, ty - .65, tz - .6], .065, steel)
    for (const t of [.28, .64, 1]) {
      const px = tx - t, py = ty - t * .38, pz = tz - t * .35
      spar([px - .3, py, pz + .55], [px + .3, py, pz - .55], .045, canvas)
    }
    supplies(-52.8, -22.4, -.2, 1)
    flag(-53.1, -21.5, 2.64)
  }

  function sandbags(x: number, z: number, dx: number, dz: number, count: number) {
    for (let i = 0; i < count; i++) {
      const t = i + (random() - .5) * .18, px = x + t * dx, pz = z + t * dz + (random() - .5) * .21
      spar(ground(px - dx * .47, pz - dz * .47, .11), ground(px + dx * .47, pz + dz * .47, .12),
        .145 + random() * .035, random() < .45 ? '#92815c' : '#ad9c75', 7, .13)
    }
  }

  // Thin deposits sample the same terrain as the road. Feather their edges
  // into the gravel and grass, and shade the waterlogged centres separately.
  function silt(x: number, z: number, width: number, length: number, yaw: number, wet: boolean) {
    const ringSize = 12
    const lift = wet ? .022 : 0
    const opacity = wet ? [.82, .67, .28, 0] : [.93, .84, .59, 0]
    const ring = Array.from({ length: ringSize }, (_, i) => {
      const a = i * Math.PI * 2 / ringSize, edge = .79 + random() * .36
      const u = Math.cos(a) * width * edge, v = Math.sin(a) * length * edge
      return [Math.cos(yaw) * u + Math.sin(yaw) * v, -Math.sin(yaw) * u + Math.cos(yaw) * v]
    })
    const layers = [.24, .52, .77, 1].map((t, i) => ring.map(([dx, dz]) =>
      ground(x + t * dx, z + t * dz, [.094, .092, .081, .068][i] + lift)))
    const middle = ground(x, z, .094 + lift)
    const soil = wet ? '#656860' : '#674b35'
    const core = wet ? '#6b756e' : '#584332'
    for (let i = 0; i < ringSize; i++) {
      const k = (i + 1) % ringSize, shade = .86 + random() * .22
      deposits.face(layers[0][k], layers[0][i], middle, middle, core, shade * .94, shade)
      depositOpacity.push(opacity[0], opacity[0], opacity[0])
      for (let j = 1; j < layers.length; j++) {
        deposits.face(layers[j][k], layers[j][i], layers[j - 1][i], layers[j - 1][k],
          j === 1 ? core : soil, shade * (j === 3 ? .84 : 1), shade, 2.3)
        depositOpacity.push(opacity[j], opacity[j], opacity[j - 1], opacity[j - 1])
      }
    }
  }

  function flood() {
    // Mud fans out from the ford and fills the damaged wheel tracks.
    silt(-5.72, 17.04, 2.45, 2, -.34, false)
    silt(-5.1, 16.85, .58, 1.21, -.29, true)
    silt(-4.39, 22.79, 2.12, 2.07, -.34, false)
    silt(-4.04, 23.66, .64, 1.16, -.36, true)
    silt(-7.55, 20.65, .81, 1.13, .92, false)
    barrier(-5.9, 15.7, .34)
    flag(-7.45, 16.45, 2.9)
    for (let i = 0; i < 8; i++) {
      site.box(-3.9, terrainHeight(-3.9, 19.6) + .052 + i * .18, 19.6, .13, .181, .13,
        i % 2 ? '#b8ad8d' : '#914831', i < 3 ? .66 : 1)
    }
    spar(ground(-6.75, 17.86, -.16), ground(-6.93, 17.96, .63), .09, ironwood, 5, .065)
    spar(ground(-7.66, 21.66, -.15), ground(-7.25, 21.42, .33), .1, timber, 5, .057)
    spar(ground(-6.91, 17.98, .48), ground(-7.02, 19.19, .12), .067, ironwood, 4, .04)
    spar(ground(-7.47, 21.36, .11), ground(-5.94, 20.49, .09), .16, '#533a2a', 7, .085)
    for (let i = 0; i < 15; i++) {
      const x = -7.84 + random() * 1.86, z = 21.04 + (random() - .5) * (i % 3 ? .72 : 2.7)
      const length = .24 + random() ** 2 * 1.33
      spar(ground(x, z, .075), ground(x + length, z + length * (random() - .56), .055),
        .028 + random() * .063, i % 4 ? '#65462e' : '#90734f', 5, .023)
    }
    sandbags(-3.75, 23.62, .53, -.11, 4)

    // A beached inflatable and paddles beside the ridge's raised supply cache.
    silt(17.84, 76.12, 1.4, 1.07, -.42, false)
    silt(19.72, 76.42, .71, .54, .23, true)
    sandbags(17.5, 77, .51, -.16, 5)
    supplies(19.12, 77.45, .47, 2, .86)
    supplies(20.15, 77.19, -.17, 1, .66)
    flag(21.06, 76.7, 2.32)
    const hull = [[16.92, 75.28], [16.75, 74.92], [16.87, 74.54], [17.2, 74.31], [17.83, 74.31],
      [18.8, 74.57], [19.65, 74.86], [19.92, 75.16], [19.83, 75.46], [19.46, 75.66], [18.55, 75.6], [17.49, 75.43]]
    const center = ground(18.3, 75, .08)
    hull.forEach(([x, z], i) => {
      const [nx, nz] = hull[(i + 1) % hull.length]
      const a = ground(x, z, .19), b = ground(nx, nz, .19)
      site.face(a, b, center, center, '#323d3b')
      spar(a, b, .203, '#a6482c', 9)
    })
    spar(ground(18.38, 74.47, .22), ground(18.15, 75.49, .23), .084, '#444b47')
    spar(ground(17.42, 74.99, .27), ground(19.25, 75.29, .27), .024, '#a9a599')
    spar(ground(19.24, 75.29, .27), ground(19.65, 75.37, .24), .075, '#2e3432', 4)
  }

  function roadsideAid() {
    // Pitched canvas with a windward skirt and clear access on the road side.
    // Keep the ridge level and seat each pole separately on the sloping verge.
    const x = 34.55, z = -24.35, yaw = .26
    const tent = (u: number, y: number, v: number): Point =>
      [x + Math.cos(yaw) * u + Math.sin(yaw) * v, y, z - Math.sin(yaw) * u + Math.cos(yaw) * v]
    const atGround = (u: number, v: number, offset: number) => {
      const [px, , pz] = tent(u, 0, v)
      return ground(px, pz, offset)
    }
    const eave = Math.max(atGround(-1.55, 1.13, 0)[1], atGround(1.55, -1.13, 0)[1]) + 1.79
    const roof = (u: number, v: number) => tent(u, eave + .61 * (1 - Math.abs(v) / 1.25)
      - .09 * (1 - (u / 1.68) ** 2) + .038 * u, v)
    for (const u of [-1.55, 1.55]) {
      for (const v of [-1.13, 1.13]) {
        const top = roof(u, v)
        spar(atGround(u, v, -.12), top, .039, ironwood, 6)
        const anchor = atGround(u * 1.32, v * 1.4, .025)
        spar(top, anchor, .011, '#a49d7a', 4)
        spar(atGround(u * 1.32, v * 1.4, -.1), anchor, .034, ironwood)
      }
      spar(roof(u, -1.17), roof(u, 0), .032, timber)
      spar(roof(u, 0), roof(u, 1.17), .032, timber)
    }
    const cuts = [-1.68, -.85, .04, .8, 1.68]
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i], fabric = '#327389'
      site.face(roof(a, 0), roof(b, 0), roof(b, -1.25), roof(a, -1.25), fabric, 1, .78)
      site.face(roof(b, 0), roof(a, 0), roof(a, 1.25), roof(b, 1.25), fabric, 1.04, .86)
      site.face(roof(a, 1.25), roof(b, 1.25), atGround(b, 1.21, .21), atGround(a, 1.21, .21),
        '#406777', .84, .68)
    }
    for (const [u, v, rotation, tiers, size] of [[-.78, .59, -.12, 2, .88], [.31, .62, .24, 1, .67]]) {
      const [px, , pz] = tent(u, 0, v)
      supplies(px, pz, yaw + rotation, tiers, size)
    }
    flag(36.52, -24.03, 2.43)
    barrier(-24, -14.6, .78)
    supplies(-25.9, -14.3, -.83, 2)
    flag(-26.6, -14, 2.3)
  }

  slide()
  mast()
  flood()
  roadsideAid()
  const staticGeometry = site.geometry(), flags = cloth.geometry(), sediment = deposits.geometry()
  const colors = sediment.getAttribute('color')
  const rgba = new Float32Array(colors.count * 4)
  for (let i = 0; i < colors.count; i++) {
    rgba[i * 4] = colors.getX(i)
    rgba[i * 4 + 1] = colors.getY(i)
    rgba[i * 4 + 2] = colors.getZ(i)
    rgba[i * 4 + 3] = depositOpacity[i]
  }
  sediment.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  const positions = flags.getAttribute('position')
  const rest = positions.array.slice()
  function flutter(seconds: number) {
    for (let i = 0; i < positions.count; i++) {
      const t = (Math.floor(i / 4) % 8 + (i % 4 === 1 || i % 4 === 2 ? 1 : 0)) / 8
      const phase = 3.3 * seconds - 5 * t + Math.floor(i / 32)
      positions.setZ(i, rest[i * 3 + 2] + .16 * t * Math.sin(phase))
    }
    positions.needsUpdate = true
  }
  return { staticGeometry, flags, sediment, flutter, dispose() { staticGeometry.dispose(); flags.dispose(); sediment.dispose() } }
}
