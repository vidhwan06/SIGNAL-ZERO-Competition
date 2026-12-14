import { Vector3, type Camera } from 'three'
import type { Vec3 } from '../mission'

/** Drei's fullscreen HTML still needs a fixed viewport anchor, not a projected world origin. */
export const viewportAnchor = (_object: unknown, _camera: unknown, size: { width: number; height: number }): [number, number] => [size.width / 2, size.height / 2]

/** Camera projection, including the behind-camera case. No mission/settlement data is accepted. */
export function projectWaypoint(position: Vec3, camera: Camera) {
  const point = new Vector3(position.x, position.y, position.z), local = point.clone().applyMatrix4(camera.matrixWorldInverse)
  const projected = point.project(camera), behind = local.z >= 0
  let x = projected.x, y = -projected.y
  if (behind) { x = local.x; y = -local.y; if (Math.abs(x) + Math.abs(y) < .001) y = 1 }
  // Keep labels in the unobstructed flight corridor rather than over peripheral instruments.
  const offscreen = behind || projected.z < -1 || projected.z > 1 || Math.abs(x) > .32 || Math.abs(y) > .45
  if (offscreen) {
    const scale = Math.max(Math.abs(x) / .32, Math.abs(y) / .45, .001)
    x /= scale; y /= scale
  }
  return { left: (x + 1) * 50, top: (y + 1) * 50, angle: Math.atan2(y, x) * 180 / Math.PI + 90, offscreen }
}
