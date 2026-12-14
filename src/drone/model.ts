import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { DroneAnimation, NavigationSignal } from './animation'

export const DRONE_PALETTE = {
  obsidian: '#101B19', forest: '#29483C', graphite: '#26312F', titanium: '#899895', turquoise: '#62D9C5', amber: '#E7B96B',
} as const
// Same rotor centres and radius envelope as the accepted primitive drone. Front is -Z.
export const ROTORS = [
  { x: -1.18, z: -.9, direction: 1, phase: 0 },
  { x: 1.18, z: -.9, direction: -1, phase: .7 },
  { x: -1.18, z: .9, direction: -1, phase: .7 },
  { x: 1.18, z: .9, direction: 1, phase: 0 },
] as const

type Point = [number, number, number]
type Finish = 'shell' | 'metal' | 'rubber' | 'glass' | 'forest' | 'turquoise' | 'amber'

/** Original procedural, material-batched rescue airframe. No textures, assets or lights. */
export function createDroneModel() {
  const p = DRONE_PALETTE
  const materials = {
    shell: new THREE.MeshStandardMaterial({ color: p.graphite, roughness: .7, metalness: .25 }),
    metal: new THREE.MeshStandardMaterial({ color: p.titanium, roughness: .38, metalness: .8 }),
    rubber: new THREE.MeshStandardMaterial({ color: p.obsidian, roughness: .96, metalness: 0 }),
    glass: new THREE.MeshStandardMaterial({ color: p.obsidian, roughness: .12, metalness: .45 }),
    forest: new THREE.MeshStandardMaterial({ color: p.forest, roughness: .75, metalness: .2 }),
    turquoise: new THREE.MeshStandardMaterial({ color: p.turquoise, roughness: .6, metalness: .2 }),
    amber: new THREE.MeshStandardMaterial({ color: p.amber, roughness: .6, metalness: .2 }),
  }
  const root = new THREE.Group(), tilt = new THREE.Group()
  root.name = 'drone-capture-excluded'; root.userData.auraCaptureExclude = true
  tilt.name = 'visual-tilt-only'; root.add(tilt)
  const batches = new Map<Finish, THREE.BufferGeometry[]>()
  const geometries: THREE.BufferGeometry[] = []
  const add = (finish: Finish, geometry: THREE.BufferGeometry, position: Point = [0, 0, 0], rotation: Point = [0, 0, 0]) => {
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)))
    geometry.translate(...position)
    // Extrusions/primitives have different index layouts; normalise once during construction.
    const normalised = geometry.index ? geometry.toNonIndexed() : geometry
    if (normalised !== geometry) geometry.dispose()
    if (!batches.has(finish)) batches.set(finish, [])
    batches.get(finish)!.push(normalised)
  }
  const box = (finish: Finish, size: Point, position: Point, rotation?: Point) => add(finish, new THREE.BoxGeometry(...size), position, rotation)
  const rod = (finish: Finish, a: Point, b: Point, radius: number) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start)
    const geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), 8)
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()))
    add(finish, geometry, start.add(end).multiplyScalar(.5).toArray() as Point)
  }
  const plate = (finish: Finish, width: number, length: number, thickness: number, y: number) => {
    const w = width / 2, l = length / 2, cut = .18, shape = new THREE.Shape()
    shape.moveTo(-w + cut, -l); shape.lineTo(w - cut, -l); shape.lineTo(w, -l + cut)
    shape.lineTo(w, l - cut); shape.lineTo(w - cut, l); shape.lineTo(-w + cut, l)
    shape.lineTo(-w, l - cut); shape.lineTo(-w, -l + cut); shape.closePath()
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelSize: .025, bevelThickness: .02, bevelSegments: 1, steps: 1 })
    add(finish, geometry, [0, y, 0], [Math.PI / 2, 0, 0])
  }
  plate('metal', 1.36, 1.35, .08, -.1) // structural belly / bright silhouette edge
  plate('rubber', 1.4, 1.39, .09, .01) // continuous impact gasket
  plate('shell', 1.32, 1.32, .23, .24)
  plate('metal', 1.08, .9, .045, .29) // replaceable upper armour
  box('forest', [.72, .13, .54], [0, .24, .36]) // rear-access battery cassette
  box('rubber', [.56, .035, .06], [0, .315, .43])
  box('metal', [.24, .04, .055], [0, .34, .43]) // latch
  for (const side of [-1, 1]) {
    box('turquoise', [.035, .025, .49], [side * .5, .32, -.04])
    for (let i = 0; i < 5; i++) box('rubber', [.015, .075, .045], [side * .665, .12, -.23 + i * .09])
    for (const z of [-.46, .46]) {
      add('metal', new THREE.CylinderGeometry(.027, .027, .015, 6), [side * .5, .275, z])
      rod('metal', [side * .46, -.15, z], [side * .66, -.6, z * 1.15], .034)
    }
    box('metal', [.065, .065, 1.25], [side * .66, -.61, .02])
    for (const z of [-.51, .55]) box('rubber', [.105, .07, .24], [side * .66, -.66, z])
  }
  ROTORS.forEach(({ x, z }, index) => {
    const side = Math.sign(x), fore = Math.sign(z)
    // Twin spars terminate at both body and motor mounting plate, not floating crosses.
    rod('shell', [side * .48, 0, fore * .37], [x, .015, z], .085)
    rod('metal', [side * .4, -.13, fore * .52], [x, -.07, z], .038)
    box('metal', [.29, .055, .3], [x, -.01, z])
    add('rubber', new THREE.CylinderGeometry(.16, .17, .1, 12), [x, .06, z])
    add('metal', new THREE.CylinderGeometry(.13, .15, .19, 12), [x, .18, z])
    add('shell', new THREE.CylinderGeometry(.14, .14, .045, 12), [x, .25, z])
    for (let fin = 0; fin < 6; fin++) {
      const angle = fin * Math.PI / 3
      box('rubber', [.035, .1, .025], [x + Math.cos(angle) * .135, .17, z + Math.sin(angle) * .135], [0, -angle, 0])
    }
    add(index < 2 ? 'turquoise' : 'amber', new THREE.CylinderGeometry(.065, .065, .055, 10), [x, .345, z])
  })
  // Exposed U-yoke, transverse pivots, optical barrel and coated front element.
  box('shell', [.3, .12, .18], [0, -.22, -.49])
  for (const side of [-1, 1]) {
    box('metal', [.045, .25, .22], [side * .205, -.34, -.64])
    add('rubber', new THREE.CylinderGeometry(.065, .065, .06, 10), [side * .2, -.4, -.64], [0, 0, Math.PI / 2])
  }
  box('shell', [.33, .24, .3], [0, -.4, -.65])
  add('metal', new THREE.CylinderGeometry(.12, .13, .14, 16), [0, -.4, -.84], [Math.PI / 2, 0, 0])
  add('glass', new THREE.CylinderGeometry(.095, .095, .012, 16), [0, -.4, -.918], [Math.PI / 2, 0, 0])
  box('turquoise', [.04, .012, .008], [-.035, -.365, -.927]) // small glass glint, not a light
  add('rubber', new THREE.CylinderGeometry(.065, .08, .09, 10), [.26, .37, .49])
  rod('rubber', [.26, .4, .49], [.26, .76, .58], .022)
  box('amber', [.07, .025, .2], [-.33, .32, .13])

  // Tiny stencil lettering on the top armour, batched with titanium (no canvas/font fetch).
  const glyphs: Record<string, number[][]> = {
    S: [[1,0,0,0],[0,0,0,1],[0,1,1,1],[1,1,1,2],[1,2,0,2]], I: [[0,0,1,0],[.5,0,.5,2],[0,2,1,2]],
    G: [[1,0,0,0],[0,0,0,2],[0,2,1,2],[1,2,1,1],[1,1,.5,1]], N: [[0,2,0,0],[0,0,1,2],[1,2,1,0]],
    A: [[0,2,0,0],[0,0,1,0],[1,0,1,2],[0,1,1,1]], L: [[0,0,0,2],[0,2,1,2]], Z: [[0,0,1,0],[1,0,0,2],[0,2,1,2]],
    E: [[1,0,0,0],[0,0,0,2],[0,1,.8,1],[0,2,1,2]], R: [[0,2,0,0],[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,1,2]],
    O: [[0,0,1,0],[1,0,1,2],[1,2,0,2],[0,2,0,0]],
  }
  ;['SIGNAL', 'ZERO'].forEach((word, row) => {
    const s = .043, spacing = .065, start = -(word.length - 1) * spacing / 2 - s / 2
    Array.from(word).forEach((letter, i) => glyphs[letter].forEach(([ax, az, bx, bz]) => {
      const dx = (bx - ax) * s, dz = (bz - az) * s
      box('rubber', [.009, .008, Math.hypot(dx, dz) + .008], [start + i * spacing + (ax + bx) * s / 2, .317, -.3 + row * .14 + (az + bz) * s / 2], [0, Math.atan2(dx, dz), 0])
    }))
  })
  for (const [finish, parts] of batches) {
    const geometry = mergeGeometries(parts, false)!
    parts.forEach(part => part.dispose()); geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, materials[finish]); mesh.name = `airframe-${finish}`
    // Only substantial parts cast shadows; no stencil/rotor shadow shimmer.
    mesh.castShadow = finish === 'shell' || finish === 'metal' || finish === 'forest'
    tilt.add(mesh)
  }

  // Swept, tapered blade pair with a shallow physical airfoil thickness.
  const bladeShape = new THREE.Shape()
  bladeShape.moveTo(.07, -.025); bladeShape.lineTo(.22, -.07); bladeShape.lineTo(.5, -.045)
  bladeShape.lineTo(.52, .012); bladeShape.lineTo(.23, .045); bladeShape.lineTo(.07, .025); bladeShape.closePath()
  const blade = new THREE.ExtrudeGeometry(bladeShape, { depth: .018, bevelEnabled: false, steps: 1 })
  blade.rotateX(Math.PI / 2)
  const opposite = blade.clone().rotateY(Math.PI)
  const blades = mergeGeometries([blade, opposite], false)!
  blade.dispose(); opposite.dispose(); geometries.push(blades)
  const blurGeometry = new THREE.RingGeometry(.2, .51, 32); blurGeometry.rotateX(-Math.PI / 2); geometries.push(blurGeometry)
  const blurMaterial = new THREE.MeshBasicMaterial({ color: p.graphite, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  const rotors = ROTORS.map(({ x, z, phase }) => {
    const rotor = new THREE.Mesh(blades, materials.rubber); rotor.position.set(x, .31, z); rotor.rotation.y = phase
    rotor.name = 'propeller-blade-pair'; tilt.add(rotor)
    const blur = new THREE.Mesh(blurGeometry, blurMaterial); blur.position.set(x, .305, z); blur.visible = false; blur.name = 'rotor-blur'; tilt.add(blur)
    return { rotor, blur }
  })
  const signalMaterial = new THREE.MeshStandardMaterial({ color: p.turquoise, emissive: p.turquoise, emissiveIntensity: .35, roughness: .45 })
  const signalParts = [-1, 1].map(side => new THREE.BoxGeometry(.1, .05, .06).translate(side * .49, .09, .69))
  const signalGeometry = mergeGeometries(signalParts, false)!; signalParts.forEach(part => part.dispose()); geometries.push(signalGeometry)
  const lamps = new THREE.Mesh(signalGeometry, signalMaterial); lamps.name = 'mission-navigation-lamps'; tilt.add(lamps)
  let lastSignal: NavigationSignal | undefined
  return {
    root, tilt, rotors, materials, geometries,
    apply(state: DroneAnimation) {
      tilt.rotation.set(state.pitch, 0, state.roll)
      for (let i = 0; i < rotors.length; i++) {
        const { rotor, blur } = rotors[i]
        rotor.rotation.y = state.phase * ROTORS[i].direction + ROTORS[i].phase
        blur.visible = state.rotorSpeed > 60
      }
      blurMaterial.opacity = .065 * Math.min(1, state.rotorSpeed / 142)
      if (state.signal !== lastSignal) {
        lastSignal = state.signal
        const color = state.signal === 'low-battery' || state.signal === 'scan' ? p.amber : p.turquoise
        signalMaterial.color.set(color); signalMaterial.emissive.set(color)
        signalMaterial.emissiveIntensity = state.signal === 'off' ? 0 : state.signal === 'normal' ? .2 : state.signal === 'scan' ? .45 : .65
        lamps.visible = state.signal !== 'off'
      }
    },
    dispose() {
      geometries.forEach(geometry => geometry.dispose())
      Object.values(materials).forEach(material => material.dispose())
      blurMaterial.dispose(); signalMaterial.dispose()
    },
  }
}
