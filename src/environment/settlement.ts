import * as THREE from 'three'
import { terrainHeight } from '../mission'
import { field } from './field'
import { pathDistance, ROAD_PATHS, scarWeight, seededRandom } from './generation'
import { createWallFinish, HouseMesh, ironwood, timber, type Point } from './settlementMesh'
import { createHipRoof, createTileFinish, ROOF_ORIGIN, ROOF_YAW } from './settlementRoof'
import { verandah } from './verandah'
import { SETTLEMENTS } from './settlementLayout'

const styles = [
  { plaster: '#f1dbaf', trim: '#935139', shutters: '#41736a', door: -.08, ridge: .41, wall: .54, bay: .54, ceiling: 1.403, clay: 1.04 },
  { plaster: '#f3daae', trim: '#9a5e42', shutters: '#794932', door: -.28, ridge: .28, wall: .47, bay: .816, ceiling: 1.495, clay: 1.23 },
  { plaster: '#eae2c5', trim: '#7a5940', shutters: '#4c6875', door: -.35, ridge: .465, wall: .565, bay: .565, ceiling: 1.473, clay: .82 },
]
const BODY_ORIGIN = .8
const laterite = ['#996249', '#8c5941', '#936a55', '#885842', '#9a6a4f', '#805746', '#805641']
const stone = ['#726756', '#827460', '#796652', '#8b7863', '#897863', '#706455', '#6e6258']
const baseX = 1.106, baseZ = .956, halfWall = 1.067, rear = -.914

export function housePlan(index: number, houseIndex = 0) {
  const style = styles[index], site = SETTLEMENTS[index].buildings[houseIndex]
  const { x, z, yaw, size } = site, datum = terrainHeight(x, z), c = Math.cos(yaw), s = Math.sin(yaw)
  const grade = (u: number, v: number) =>
    (terrainHeight(x + size * (c * u + s * v), z + size * (c * v - s * u)) - datum) / size
  let high = -Infinity
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    high = Math.max(high, grade(baseX * (i / 4 - 1), .996 * (j / 4 - 1)))
  }
  const entryGrade = (v: number) => Math.max(...[-.27, 0, .27].map(dx => grade(style.door + dx, v)))
  const floor = Math.max(high, entryGrade(1.18)) + .107
  const steps = Math.max(1, Math.ceil((floor - entryGrade(1.18) - .045) / .16))
  const run = .17 * steps
  const treadLevels = Array.from({ length: steps }, (_, i) => {
    const near = .996 + run * i / steps, far = near + .17
    const ground = Math.max(entryGrade(near), entryGrade((near + far) / 2), entryGrade(far))
    const graded = floor + (entryGrade(.996 + run) + .05 - floor) * (i + 1) / steps
    return Math.max(ground + .04, Math.min(floor - .045, graded))
  })
  const trackLift = scarWeight(x, z) <= .16 && ROAD_PATHS.some(road => pathDistance(site, road) < 1.6) ? .055 / size : 0
  const wallLift = Math.max(0, floor - .28)
  return { ...style, site, datum, grade, floor, halfWall, rear, steps, run, treadLevels, trackLift,
    ceiling: style.ceiling + wallLift, wallLift, index, seed: 701 + index * 23 + houseIndex * 47 }
}
type Plan = ReturnType<typeof housePlan>

/** Detailed contact at the distress house complements the shared terrain shadow. */
function groundContact(plan: Plan) {
  const geometry = new THREE.PlaneGeometry(4, 4, 4, 4)
  const p = geometry.attributes.position
  // The intact track sits above the ground and writes no depth. Match that
  // elevation on those two sites to avoid a light seam at the foot of the wall.
  for (let i = 0; i < p.count; i++) p.setZ(i, plan.grade(p.getX(i), -p.getY(i)) + plan.trackLift)
  geometry.rotateX(-Math.PI / 2)
  const size = 128, pixels = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5) * 4 / size - 2, z = 2 - (j + .5) * 4 / size
    const wall = Math.hypot(Math.max(0, Math.abs(x) - baseX), Math.max(0, Math.abs(z) - baseZ))
    const stair = Math.hypot(Math.max(0, Math.abs(x - plan.door) - .27), Math.max(0, .996 - z, z - .996 - plan.run))
    const distance = Math.min(wall, stair)
    pixels[(j * size + i) * 4 + 1] = Math.round(132 * Math.exp(-11 * distance) + 58 * Math.exp(-4 * distance))
  }
  const alphaMap = new THREE.DataTexture(pixels, size, size)
  alphaMap.magFilter = alphaMap.minFilter = THREE.LinearFilter
  alphaMap.needsUpdate = true
  const material = new THREE.MeshBasicMaterial({ color: '#211d17', alphaMap, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.renderOrder = 2
  return { mesh, dispose() { geometry.dispose(); material.dispose(); alphaMap.dispose() } }
}

function stonework(house: HouseMesh, fill: HouseMesh, plan: Plan) {
  const random = seededRandom(plan.seed), cap = plan.floor - .057
  const upper = plan.index === 1 ? Math.max(.025, cap - .138) : cap
  const courses = Math.max(1, Math.round(upper / .113)), rise = upper / courses
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2, half = i % 2 ? baseZ : baseX, depth = i % 2 ? baseX : baseZ
    house.orient(angle)
    fill.orient(angle)
    const grade = (x: number) => {
      const [u, , v] = house.point(x, 0, depth)
      return plan.grade(u, v)
    }
    house.face([-half, 0, depth], [half, 0, depth], [half, upper, depth], [-half, upper, depth], '#57483d')
    // A continuous mortar bed behind the stones follows the slope below the datum.
    // This is terrain infill. Only the plinth above it belongs to the AURA envelope.
    const bottom = (x: number) => Math.min(-.012, grade(x) - .055)
    for (let s = 0; s < 12; s++) {
      const a = half * (s / 6 - 1), b = half * ((s + 1) / 6 - 1)
      fill.face([a, bottom(a), depth], [b, bottom(b), depth], [b, 0, depth], [a, 0, depth], '#372b23')
    }
    const first = Math.floor(Math.min(bottom(-half), bottom(half)) / rise)
    // Break up the bed joints while keeping the top and the label datum level.
    const joint = (row: number, x: number) => row * rise
      + (row === 0 || row === courses ? 0 : .031 * (field(x * 2.4, 5.2 * row + i) - .5))
    for (let row = first; row < courses; row++) {
      const batch = row < 0 ? fill : house
      let x = -half
      while (x < half) {
        const width = x === -half && (row + i) % 2 ? .134 : .154 + .21 * random()
        const next = x + width + .105 > half ? half : x + width
        const l = x + .002, r = next - .002
        x = next
        const low = Math.min(bottom(l), bottom(r)), tl = joint(row + 1, l), tr = joint(row + 1, r)
        const bl = Math.max(joint(row, l), low), br = Math.max(joint(row, r), low)
        const height = Math.min(tl - bl, tr - br)
        if (height < .035 || Math.max(tl, tr) < Math.min(grade(l), grade(r)) - .02) continue
        const palette = row < 0 || plan.index === 2 ? stone : laterite
        const color = palette[Math.floor(random() * palette.length)]
        const front = depth + .01 + random() * .013
        const chip = () => .002 + random() * Math.min(.014, height * .28)
        const a: Point = [l + chip(), bl + chip(), front], c: Point = [r - chip(), br + chip(), front]
        const d: Point = [r - chip(), tr - chip(), front], e: Point = [l + chip(), tl - chip(), front]
        const light = .24 + .76 * THREE.MathUtils.smoothstep((tl + tr) / 2 - grade((l + r) / 2), .08, .42)
        batch.face(a, c, d, e, color, .78 * light, light)
        batch.face(e, d, [r, tr, depth], [l, tl, depth], color, light)
        batch.face([l, bl, depth], [r, br, depth], c, a, color, .42 * light)
        batch.face([l, bl, depth], a, e, [l, tl, depth], color, .62 * light)
        batch.face(c, [r, br, depth], [r, tr, depth], d, color, .62 * light)
      }
    }
  }
  house.orient(0)
  if (upper < cap) {
    house.box(0, (upper + cap - .016) / 2, 0, 2.264, cap - upper - .016, 1.964, '#c0a785')
    house.box(0, upper - .009, 0, 2.273, .018, 1.975, '#957553')
  }
  house.box(0, cap - .008, 0, 2.271, .016, 1.973, '#604334')
  const tread = plan.run / plan.steps
  for (let i = 0; i < plan.steps; i++) {
    const level = plan.treadLevels[i], z = .996 + (i + .5) * tread
    const low = Math.min(...[-.27, 0, .27].flatMap(dx => [-.5, .5].map(dz => plan.grade(plan.door + dx, z + dz * tread)))) - .07
    house.box(plan.door, (level - .024 + low) / 2, z, .518, level - .024 - low, tread, '#77513b')
    const from = z - tread / 2
    house.box(plan.door, level - .012, z, .538, .024, tread, '#ae9472', 1, 1,
      { from, brightness: (_, v) => 1 - .55 * Math.exp(-32 * (v - from)) })
  }
}

type Opening = { x: number; width: number; kind: 'door' | 'open' | 'closed' }

function joinery(batch: HouseMesh, plan: Plan, opening: Opening, z: number, bottom: number, top: number) {
  const { x, width, kind } = opening
  const l = x - width / 2, r = x + width / 2, h = top - bottom, y = (bottom + top) / 2
  // Deep reveals, a projecting drip mould and a dark back to each opening.
  batch.face([l, bottom, z - .058], [r, bottom, z - .058], [r, top, z - .058], [l, top, z - .058], '#171615')
  for (const edge of [l, r]) batch.box(edge, y, z - .015, .035, h, .09, ironwood, 1, 7)
  batch.box(x, top + .001, z - .013, width + .073, .058, .095, timber)
  batch.box(x, top + .036, z + .02, width + .095, .019, .059, '#865638')
  batch.box(x, bottom + .005, z - .005, width + .068, .047, .109, kind === 'door' ? '#917562' : timber)

  if (kind === 'open') {
    // A folded curtain inside the recess leaves part of the room in shadow.
    const side = x > 0 ? 1 : -1, frame = x + side * width / 2
    const fabric = ['#d1af76', '#b69266', '#839690'][plan.index]
    for (let i = 0; i < 6; i++) {
      const at = (j: number, base: boolean): Point => [
        frame - side * j * width * (base ? .041 : .072),
        base ? bottom + .02 : top - .016, z - .054 + (j % 2) * .011,
      ]
      const a = side > 0 ? i + 1 : i, b = side > 0 ? i : i + 1
      batch.face(at(a, true), at(b, true), at(b, false), at(a, false), fabric, i % 2 ? .52 : .28, .115, 4)
    }
    for (let i = 1; i < 5; i++) batch.box(l + i * width / 5, y, z - .025, .009, h - .04, .012, '#675647')
    batch.box(x, y, z - .007, .021, h - .04, .026, timber)
    batch.box(x, top - .109, z - .008, width - .035, .018, .023, timber)
  }
  for (const sign of [-1, 1]) {
    const door = kind === 'door', open = kind === 'open'
    const w = width / 2 - .021, centre = x + sign * (open ? width / 2 + w / 2 + .019 : w / 2 + .002)
    const paint = door ? timber : plan.shutters, front = z + (open ? .035 : -.013)
    batch.box(centre, y, front - .012, w, h - .051, .024, paint, door ? .73 : .36, 9)
    for (const side of [-1, 1]) {
      batch.box(centre + side * (w / 2 - .012), y, front + .005, .024, h - .05, .012, paint, 1.21, 7)
    }
    for (const offset of [-1, 0, 1]) {
      batch.box(centre, y + offset * (h / 2 - .044), front + .006, w - .048, .037, .013, paint, 1.16)
    }
    if (door) {
      for (const level of [-1, 1]) {
        batch.box(centre, y + level * (h / 4 - .02), front + .004, w - .069, h / 2 - .108, .009, '#895734', .97, 9)
      }
      batch.box(centre - sign * (w / 2 - .017), y, front + .021, .012, .058, .02, '#dba450')
      for (const level of [-1, 1]) {
        batch.box(centre + sign * (w / 2 - .02), y + level * h * .347, front + .014, .041, .014, .006, '#382c1f')
      }
    } else {
      const blade = (h / 2 - .082) / 4, a = centre - w / 2 + .024, b = centre + w / 2 - .024
      for (const level of [-1, 1]) for (let j = 0; j < 4; j++) {
        const low = y + level * (.02 + (j + .5) * blade) - blade / 2, high = low + blade * .89
        batch.face([a, low, front + .015], [b, low, front + .015], [b, high, front], [a, high, front], paint, 1.14, .65)
      }
    }
  }
}

function walls(batch: HouseMesh, plan: Plan) {
  const { floor, ceiling, plaster, trim, wall, bay, index, door } = plan
  const front: Opening[] = [
    { x: index ? -.811 : -.713, width: .286, kind: index ? 'closed' : 'open' },
    { x: door, width: .363, kind: 'door' },
    { x: [.635, .557, .432][index], width: .343, kind: 'open' },
  ]
  const back: Opening[] = index === 1
    ? [{ x: .27, width: .313, kind: 'open' }]
    : [{ x: -.541, width: .301, kind: 'closed' }, { x: .48, width: .322, kind: index ? 'closed' : 'open' }]
  const elevation = (turn: number, leftEdge: number, rightEdge: number, z: number, openings: Opening[], shade = 1) => {
    batch.orient(turn * Math.PI / 2)
    // Cut the wall around real recesses. Darken the limewash progressively beneath the soffit.
    const band = floor + .128, lintel = ceiling - .236, windowSill = floor + .339
    const section = (l: number, r: number, bottom: number, top: number) => {
      const strip = (a: number, b: number, color: string, low: number, high: number) => {
        const y0 = Math.max(a, bottom), y1 = Math.min(b, top)
        if (y1 <= y0) return
        const light = (y: number) => (low + (high - low) * (y - a) / (b - a)) * shade
        batch.face([l, y0, z], [r, y0, z], [r, y1, z], [l, y1, z], color, light(y0), light(y1))
      }
      strip(floor, band, trim, .55, 1.03)
      strip(band, band + .017, '#b8835a', 1, 1)
      strip(band + .017, floor + .27, plaster, .86, 1.26)
      if (top === windowSill) strip(floor + .27, top, plaster, 1.26, .34)
      else strip(floor + .27, lintel, plaster, 1.26, 1.17)
      strip(lintel, ceiling, plaster, 1.17, .18)
    }
    let x = leftEdge
    for (const opening of openings) {
      const left = opening.x - opening.width / 2, right = opening.x + opening.width / 2
      const sill = opening.kind === 'door' ? floor + .027 : windowSill
      const top = ceiling - (opening.kind === 'door' ? .111 : .144)
      section(x, left, floor, ceiling)
      section(left, right, floor, sill)
      section(left, right, top, ceiling)
      joinery(batch, plan, opening, z, sill, top)
      x = right
    }
    section(x, rightEdge, floor, ceiling)
  }
  if (bay > wall) {
    // The west house encloses one end of the verandah. The return and side
    // elevations terminate at the new corners instead of passing through them.
    const corner = door + .336
    elevation(0, -halfWall, corner, wall, front.slice(0, 2), .77)
    elevation(3, wall, bay, -corner, [], .7)
    elevation(0, corner, halfWall, bay, front.slice(2))
  } else elevation(0, -halfWall, halfWall, wall, front, .82)
  elevation(1, -bay, -rear, halfWall, [{ x: -(bay + rear) / 2, width: .336, kind: index === 1 ? 'closed' : 'open' }])
  elevation(2, -halfWall, halfWall, -rear, back)
  elevation(3, rear, wall, halfWall, [{ x: (wall + rear) / 2, width: .355, kind: index === 0 ? 'closed' : 'open' }])
}

export function createHouseFinish() {
  const walls = createWallFinish(), tiles = createTileFinish()
  return { walls: walls.material, tiles: tiles.material, dispose() { walls.dispose(); tiles.dispose() } }
}

export function createSettlement(index: number, finish: ReturnType<typeof createHouseFinish>, houseIndex = 0) {
  const plan = housePlan(index, houseIndex)
  const main = new HouseMesh(), fill = new HouseMesh()
  stonework(main, fill, plan)
  walls(main, plan)
  verandah(main, plan)
  const solid = (geometry: THREE.BufferGeometry, material = finish.walls) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = houseIndex === 0
    mesh.receiveShadow = true
    return mesh
  }
  const body = solid(main.geometry(BODY_ORIGIN)), retaining = solid(fill.geometry())
  const geometry = createHipRoof(plan.ceiling - plan.wallLift, plan.ridge, plan.seed, plan.clay)
  const roof = solid(geometry.frame), tiles = solid(geometry.tiles, finish.tiles)
  roof.add(tiles)
  const contact = houseIndex === 0 ? groundContact(plan) : null
  body.position.y = BODY_ORIGIN
  roof.rotation.y = ROOF_YAW
  roof.position.y = ROOF_ORIGIN + plan.wallLift

  const root = new THREE.Group(), building = new THREE.Group()
  building.userData.auraBuilding = true
  // Preserve the three distress-house indices used by the offline pose/label planner.
  building.userData.auraBuildingIndex = houseIndex === 0 ? index : SETTLEMENTS.length
    + SETTLEMENTS.slice(0, index).reduce((count, site) => count + site.buildings.length - 1, 0) + houseIndex - 1
  building.add(body, roof)
  root.add(building, retaining)
  if (contact) root.add(contact.mesh)
  root.rotation.y = plan.site.yaw
  root.scale.setScalar(plan.site.size)
  return { root, building, body, roof, tiles, retaining, contact: contact?.mesh, dispose() {
    body.geometry.dispose(); retaining.geometry.dispose(); roof.geometry.dispose(); tiles.geometry.dispose(); contact?.dispose()
  } }
}
