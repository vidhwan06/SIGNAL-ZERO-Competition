import { HouseMesh, ironwood, timber, type Point } from './settlementMesh'
import { EAVE } from './settlementRoof'

/** Revolve the profile through the rim and back into the dark mouth of the pot. */
function vessel(batch: HouseMesh, x: number, y: number, z: number, size: number, planted: boolean) {
  const profile = planted
    ? [[.66, 0], [.98, 1.3], [1.07, 1.32], [1.07, 1.56], [.9, 1.56], [.9, 1.42]]
    : [[.47, 0], [.83, .27], [1, .93], [.91, 1.33], [.47, 1.69], [.44, 1.86], [.58, 1.94], [.54, 2.05], [.37, 2.05], [.37, 1.79]]
  const point = (j: number, i: number): Point => {
    const [r, h] = profile[j], a = i * Math.PI / 7
    return [x + Math.sin(a) * r * size, y + h * size, z + Math.cos(a) * r * size]
  }
  const rim = profile.length - 1, centre: Point = [x, y + size * profile[rim][1], z]
  for (let i = 0; i < 14; i++) {
    for (let j = 1; j <= rim; j++) {
      const paint = j === rim ? '#522e21' : j >= rim - 2 ? '#d8864f' : '#ab512d'
      batch.face(point(j - 1, i), point(j - 1, i + 1), point(j, i + 1), point(j, i), paint, j === 1 ? .44 : .89, 1.13)
    }
    batch.face(point(rim, i), point(rim, i + 1), centre, centre, '#38251a')
  }
  if (!planted) return
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.4
    const leaf = (r: number, h: number, w: number): Point => [
      x + size * (Math.sin(angle) * r + Math.cos(angle) * w), centre[1] + size * h,
      z + size * (Math.cos(angle) * r - Math.sin(angle) * w),
    ]
    const outer = i % 3, length = 1.34 + .32 * outer
    const l = leaf(length * .58, 1.58 - .24 * outer, -.31), r = leaf(length * .58, 1.58 - .24 * outer, .31)
    const tip = leaf(length, 2.26 - outer * .79, 0), vein = leaf(length * .62, 1.76 - .24 * outer, 0)
    const paint = ['#7b9c45', '#699239', '#598135'][outer]
    for (const [a, b] of [[l, r], [r, l]]) {
      batch.face(centre, a, tip, vein, paint, .5, 1.13)
      batch.face(centre, vein, tip, b, paint, .54, .97)
    }
  }
}

/** A handloom cloth folded over the front edge of the bench. */
function cloth(batch: HouseMesh, x: number, y: number, color: string) {
  const point = (i: number, z: number, drop: number): Point => {
    const fold = Math.sin(i * 2.1) * .006
    return [x + (i - 7) * .016, y + .007 - drop + fold * .6, z + fold]
  }
  for (let i = 0; i < 14; i++) {
    const fabric = [1, 3, 10, 12].includes(i) ? '#e5c696' : color
    batch.face(point(i, .968, 0), point(i + 1, .968, 0), point(i + 1, .8, 0), point(i, .8, 0), fabric, 1.1, .7)
    batch.face(point(i, .968, .173), point(i + 1, .968, .173), point(i + 1, .968, 0), point(i, .968, 0), fabric, .72, 1.08)
  }
}

type Vessel = { x: number; z: number; size: number; plant?: boolean; onSeat?: boolean }
const vessels: readonly Vessel[][] = [
  [{ x: -.815, z: .795, size: .078, plant: true }, { x: -.626, z: .86, size: .064 }],
  [{ x: .839, z: .906, size: .067, plant: true }, { x: -.83, z: .867, size: .071, onSeat: true }],
  [{ x: -.855, z: .786, size: .085 }, { x: .786, z: .857, size: .058, onSeat: true }],
]

type Porch = {
  floor: number; door: number; wall: number; bay: number; halfWall: number; rear: number
  index: number; ceiling: number; trim: string; plaster: string
}

export function verandah(batch: HouseMesh, plan: Porch) {
  const { floor, door, ceiling, wall, index } = plan
  batch.orient(0)
  const beam = ceiling - .069
  const inner = door + .336, columns = [-1.021, door - .336, inner, 1.021]
  const a = index === 1 ? -.95 : inner + .072, b = index === 1 ? door - .407 : .938
  const potShade = (x: number, z: number, seat: boolean) => {
    let level = 1
    for (const pot of vessels[index]) if (!!pot.onSeat === seat) {
      const radius = pot.plant ? .66 : .47
      const gap = Math.max(0, Math.hypot(x - pot.x, z - pot.z) / pot.size - radius)
      level *= 1 - .92 * Math.exp(-1.52 * gap)
    }
    return level
  }
  const brightness = (x: number, z: number) => {
    const depth = x > inner ? plan.bay : wall
    const distance = Math.hypot(Math.max(Math.abs(x) - plan.halfWall, 0), Math.max(z - depth, 0))
    let light = .34 + .68 * (1 - Math.exp(-distance * 9))
    const contact = (cx: number, cz: number, w: number, d: number) => {
      const gap = Math.hypot(Math.max(0, Math.abs(x - cx) - w), Math.max(0, Math.abs(z - cz) - d))
      return 1 - .89 * Math.exp(-gap * 28)
    }
    for (const post of columns) light *= contact(post, .896, .05, .05)
    if (index === 1) light *= contact((a + b) / 2, .866, (b - a) / 2, .078)
    else {
      for (const leg of [a + .035, b - .035]) light *= contact(leg, .866, .021, .074)
      const end = Math.max(0, a - x, x - b)
      light *= 1 - .53 * Math.exp(-58 * ((z - .866) ** 2 + end ** 2))
    }
    return light * potShade(x, z, false)
  }
  batch.box(0, floor - .0285, 0, 2.287, .057, 1.992, '#947c62', 1, 1, { from: wall, brightness })
  batch.box(0, ceiling + .024, 0, 2 * EAVE, .048, 2 * EAVE, ironwood, .75)
  for (let side = 0; side < 4; side++) {
    batch.orient(side * Math.PI / 2)
    batch.box(0, ceiling - .019, 1.246, 2.544, .038, .052, timber)
    batch.box(0, ceiling + .012, 1.284, 2.573, .021, .025, '#96603e')
    // Exposed rafter tails and the shadowed edge of the roof plate.
    for (let i = -6; i <= 6; i++) {
      const depth = side % 2 ? plan.halfWall : side ? -plan.rear : .933
      batch.box(.179 * i, ceiling - .021, (depth + 1.22) / 2, .044, .042, 1.22 - depth, '#805235')
    }
  }
  batch.orient(0)
  batch.box(0, beam + .0345, .896, 2.2, .069, .074, ironwood)
  batch.box(0, beam + .015, .939, 2.213, .017, .012, '#a56b43')
  for (const x of columns) {
    const foot = floor + .123
    batch.box(x, floor + .053, .896, .101, .106, .101, '#97846c')
    batch.box(x, foot - .0085, .896, .117, .017, .117, '#b39d81')
    batch.box(x, (foot + beam - .056) / 2, .896, .063, beam - .056 - foot, .063, timber, 1, 7)
    batch.box(x, foot + .028, .896, .073, .056, .073, ironwood)
    batch.box(x, beam - .043, .896, .101, .026, .077, ironwood)
    batch.box(x, beam - .015, .896, .168, .03, .086, timber)
    // Short timber knee braces, mortised into the post and lintel.
    for (const sign of [-1, 1]) {
      if (Math.abs(x + sign * .17) > 1.06) continue
      const a = x + sign * .03, b = x + sign * .155
      const low = beam - .156, high = beam
      const face = (z: number): Point[] => [
        [a, low, z], [b, high, z], [b - sign * .041, high, z], [a, low + .045, z],
      ]
      const [p, q, r, s] = face(.896 + sign * .022), [u, v, w, t] = face(.896 - sign * .022)
      batch.face(p, q, r, s, timber)
      batch.face(v, u, t, w, timber)
      batch.face(u, v, q, p, ironwood)
      batch.face(s, r, w, t, timber)
    }
  }
  // The enclosed bay leaves space for a short masonry seat left of the steps.
  if (index === 1) {
    batch.box((a + b) / 2, floor + .102, .866, b - a, .204, .155, plan.plaster)
  } else {
    for (const x of [a + .035, b - .035]) batch.box(x, floor + .102, .866, .041, .204, .147, ironwood)
    batch.box((a + b) / 2, floor + .132, .912, b - a, .034, .028, timber)
  }
  batch.box((a + b) / 2, floor + .222, .866, b - a + .032, .036, .18, index === 1 ? plan.trim : '#925938', 1, 1,
    { from: .776, brightness: (x, z) => potShade(x, z, true) })
  batch.box(door, floor + .004, wall + .132, .368, .008, .195, '#936a41', .82, 11)
  for (const side of [-1, 1]) batch.box(door + side * .149, floor + .0085, wall + .132, .021, .001, .195, '#613f2c')
  for (const pot of vessels[index]) vessel(batch, pot.x, floor + (pot.onSeat ? .24 : 0), pot.z, pot.size, !!pot.plant)
  if (index === 0) cloth(batch, .705, floor + .24, '#985040')
  if (index === 2) cloth(batch, .311, floor + .24, '#406779')
}
