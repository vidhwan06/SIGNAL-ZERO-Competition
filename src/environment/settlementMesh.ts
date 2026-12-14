import * as THREE from 'three'
import { field } from './field'
import { seededRandom } from './generation'

export type Point = [number, number, number]
type Projection = (point: Point) => [number, number]
export const timber = '#68412a', ironwood = '#442e22'
type TopShade = { from: number; brightness: (x: number, z: number) => number }

/** A static batch. Each wall is drawn in its own front elevation (+Z out, +X right).
 * Hard edges and face colours survive batching, including on the offscreen camera. */
export class HouseMesh {
  private positions: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  private tint = new THREE.Color()
  private cosine = 1
  private sine = 0
  private ox = 0
  private oz = 0

  orient(yaw: number, x = 0, z = 0) {
    this.cosine = Math.cos(yaw)
    this.sine = Math.sin(yaw)
    this.ox = x
    this.oz = z
  }

  point(x: number, y: number, z: number): Point {
    return [this.ox + this.cosine * x + this.sine * z, y, this.oz - this.sine * x + this.cosine * z]
  }

  /** Shade the near and far edges independently for light falloff under eaves and ledges. */
  face(a: Point, b: Point, c: Point, d: Point, color: string, start = 1, end = start, grain: number | Projection = 1) {
    const index = this.positions.length / 3
    this.tint.set(color)
    const across = Math.abs(a[0] - b[0]) >= Math.abs(a[2] - b[2])
    const flat = Math.abs(c[1] - a[1]) < .00001
    for (const p of d === c ? [a, b, c] : [a, b, c, d]) {
      const value = p === a || p === b ? start : end
      this.positions.push(...this.point(...p))
      this.colors.push(this.tint.r * value, this.tint.g * value, this.tint.b * value)
      if (typeof grain === 'function') this.uv.push(...grain(p))
      else {
        const u = across ? p[0] : p[2], v = across ? p[2] : p[0]
        this.uv.push(u * grain + (flat ? 0 : v * .37), flat ? v : p[1] / Math.sqrt(grain))
      }
    }
    this.indices.push(index, index + 1, index + 2)
    if (d !== c) this.indices.push(index, index + 2, index + 3)
  }

  /** Bake small contact shadows into the exposed part of a horizontal surface.
   * These contacts are smaller than a texel of the valley's shared shadow map. */
  private shadedTop(left: number, right: number, front: number, y: number, color: string, shade: TopShade) {
    const nx = Math.ceil((right - left) / .034), nz = Math.ceil((front - shade.from) / .034)
    this.tint.set(color)
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = left + (right - left) * i / nx, z = front - (front - shade.from) * j / nz
      const n = this.positions.length / 3, light = shade.brightness(x, z)
      this.positions.push(...this.point(x, y, z))
      this.colors.push(this.tint.r * light, this.tint.g * light, this.tint.b * light)
      this.uv.push(x, z)
      if (i < nx && j < nz) this.indices.push(n, n + 1, n + nx + 1, n + 1, n + nx + 2, n + nx + 1)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, depth: number, color: string, light = 1, grain = 1, shade?: TopShade) {
    const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2, f = z + depth / 2, k = z - depth / 2
    const lf: Point = [l, b, f], rf: Point = [r, b, f], lk: Point = [l, b, k], rk: Point = [r, b, k]
    const tl: Point = [l, t, f], tr: Point = [r, t, f], bl: Point = [l, t, k], br: Point = [r, t, k]
    this.face(lf, rf, tr, tl, color, light, light, grain)
    this.face(rk, lk, bl, br, color, light, light, grain)
    this.face(lk, lf, tl, bl, color, light, light, grain)
    this.face(rf, rk, br, tr, color, light, light, grain)
    if (shade) {
      this.shadedTop(l, r, f, t, color, shade)
      if (shade.from > k) this.face([l, t, shade.from], [r, t, shade.from], br, bl, color, light)
    } else this.face(tl, tr, br, bl, color, light)
    this.face(lk, rk, rf, lf, color, light * .65)
  }

  geometry(originY = 0) {
    const mesh = new THREE.BufferGeometry()
    // Translate before Float32 conversion to keep the checkpoint's local-space rounding.
    const positions = new Float32Array(this.positions.length)
    for (let i = 0; i < positions.length; i++) positions[i] = this.positions[i] - (i % 3 === 1 ? originY : 0)
    mesh.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    mesh.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    mesh.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    mesh.setIndex(this.indices)
    mesh.computeVertexNormals()
    return mesh
  }
}

export function repeatingMap(pixels: Uint8Array, width: number, height: number) {
  const map = new THREE.DataTexture(pixels, width, height)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

/** A seamless linear detail map shared by the three houses. Stretched along timber,
 * it gives vertical grain. On plaster, clay and rock it breaks up the lime wash. */
export function createWallFinish() {
  const n = 256, pixels = new Uint8Array(n * n * 4), random = seededRandom(413)
  const sample = (x: number, y: number) => .38 * field(6 * x, 5 * y) + .32 * field(19 * x, 18 * y)
    + .18 * field(39 * x, 37 * y) + .12 * field(116 * x, 107 * y)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n, p = 4 * (i + j * n)
    const row = (y: number) => sample(u, y) * (1 - u) + sample(u - 1, y) * u
    const f = row(v) * (1 - v) + row(v - 1) * v
    const patina = Math.max(0, .42 - f) * 1.5
    const value = THREE.MathUtils.clamp(195 + (f - .5) * 175 + (random() - .5) * 61 - patina * 58, 94, 255)
    pixels[p] = value
    pixels[p + 1] = value * (1 - patina * .18)
    pixels[p + 2] = value * (1 - patina * .32)
    pixels[p + 3] = 255
  }
  const map = repeatingMap(pixels, n, n)
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .003, vertexColors: true, roughness: .91 })
  return { material, dispose() { material.dispose(); map.dispose() } }
}
