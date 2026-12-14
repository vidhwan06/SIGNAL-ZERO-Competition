/** Stationary value noise in metres. The same point always samples the same
 * landscape, independent of draw order, camera motion or mission state. */
function lattice(x: number, z: number) {
  let n = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(z, 0x68bc21eb)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

export function field(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z)
  const u = x - i, v = z - j, sx = u * u * (3 - 2 * u), sz = v * v * (3 - 2 * v)
  const a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1)
  return (a + sx * (b - a)) * (1 - sz) + (c + sx * (d - c)) * sz
}

/** Small shared shader fragment for continuous weathering, without extra samplers. */
export const FIELD_GLSL = `
  float hash2(vec2 p) {
    vec3 h = fract(p.xyx * vec3(.1031, .1030, .0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }
  float field(vec2 p) {
    vec2 i = floor(p), t = fract(p);
    t = t*t*(3.-2.*t);
    return mix(mix(hash2(i), hash2(i+vec2(1.,0.)), t.x),
               mix(hash2(i+vec2(0.,1.)), hash2(i+1.), t.x), t.y);
  }
`
