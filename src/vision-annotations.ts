import * as THREE from 'three'
import type { NormalizedBox } from './vision-dataset'

export const ANNOTATION_POLICY = 'projected-triangles-amodal-v2'
export type TrainingLabel = {
  buildingIndex: number; box: NormalizedBox; visibleSamples: number; totalSamples: number
  occludedSamples: number; meanTransmission: number
}
export type TrainingAnnotations = {
  policy: typeof ANNOTATION_POLICY; status: 'positive' | 'negative' | 'ambiguous'
  labels: TrainingLabel[]; candidates: Array<{ buildingIndex: number; box: NormalizedBox | null; reason: string; visibleSamples?: number; totalSamples?: number; occludedSamples?: number; meanTransmission?: number }>
}

const finite = (values: number[]) => values.every(Number.isFinite)
export function captureVisible(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) {
    if (!node.visible || node.userData.auraCaptureExclude) return false
  }
  return true
}
function owner(object: THREE.Object3D): THREE.Object3D | null {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (node.userData.auraBuilding) return node
  return null
}

// Homogeneous Sutherland–Hodgman clipping. Clip triangles, not an enclosing
// 3D box (nor merely their vertices), including triangles crossing the near plane.
const planes = [
  (p: THREE.Vector4) => p.w + p.x, (p: THREE.Vector4) => p.w - p.x,
  (p: THREE.Vector4) => p.w + p.y, (p: THREE.Vector4) => p.w - p.y,
  (p: THREE.Vector4) => p.w + p.z, (p: THREE.Vector4) => p.w - p.z,
]
function clipTriangle(points: THREE.Vector4[]) {
  let polygon = points
  for (const distance of planes) {
    const next: THREE.Vector4[] = []
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length], da = distance(a), db = distance(b)
      if (da >= 0) next.push(a)
      if ((da >= 0) !== (db >= 0)) next.push(a.clone().lerp(b, da / (da - db)))
    }
    polygon = next
    if (!polygon.length) break
  }
  return polygon
}

/** Tight, clipped, full-object image extent. No world/local AABB corners enter it.
 * Only visible, owned, opaque static triangle meshes are supported; fail closed
 * for invalid/unsupported geometry rather than inventing a negative label. */
export function projectBuildingGeometry(building: THREE.Object3D, camera: THREE.Camera): { box: NormalizedBox | null; error: string | null } {
  building.updateWorldMatrix(true, true)
  camera.updateWorldMatrix(true, false)
  if (!finite([...camera.projectionMatrix.elements, ...camera.matrixWorldInverse.elements])
    || Math.abs(camera.projectionMatrix.determinant()) < 1e-12 || Math.abs(camera.matrixWorldInverse.determinant()) < 1e-12) return { box: null, error: 'invalid camera' }
  const viewProjection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity, clipped = false, triangles = 0
  let error: string | null = null
  building.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !captureVisible(mesh) || !camera.layers.test(mesh.layers) || owner(mesh) !== building) return
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    if (!materials.some(material => material.visible)) return
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh
      || Object.keys(mesh.geometry.morphAttributes).length || materials.some(material => !material.visible || material.transparent || material.alphaTest > 0)) {
      error = 'unsupported non-opaque or deformed building geometry'; return
    }
    const geometry = mesh.geometry, positions = geometry.getAttribute('position'), index = geometry.getIndex()
    if (!positions || positions.itemSize !== 3 || !finite(mesh.matrixWorld.elements)) { error = 'invalid building geometry'; return }
    const matrix = new THREE.Matrix4().multiplyMatrices(viewProjection, mesh.matrixWorld)
    const count = index?.count ?? positions.count
    const start = geometry.drawRange.start, end = Math.min(count, start + geometry.drawRange.count)
    if (start % 3 || end % 3 || start < 0) { error = 'invalid triangle draw range'; return }
    const transformed = new Map<number, THREE.Vector4>()
    for (let i = start; i < end; i += 3) {
      const points: THREE.Vector4[] = []
      for (let j = 0; j < 3; j++) {
        const vertex = index ? index.getX(i + j) : i + j
        if (!Number.isInteger(vertex) || vertex < 0 || vertex >= positions.count) { error = 'invalid triangle index'; break }
        let p = transformed.get(vertex)
        if (!p) {
          p = new THREE.Vector4(positions.getX(vertex), positions.getY(vertex), positions.getZ(vertex), 1).applyMatrix4(matrix)
          transformed.set(vertex, p)
        }
        if (!finite(p.toArray())) { error = 'non-finite building vertex'; break }
        points.push(p)
      }
      if (points.length !== 3) continue
      triangles++
      if (points.some(p => planes.some(distance => distance(p) < 0))) clipped = true
      for (const p of clipTriangle(points)) {
        if (p.w <= 1e-12) continue
        const x = THREE.MathUtils.clamp(p.x / p.w, -1, 1), y = THREE.MathUtils.clamp(p.y / p.w, -1, 1)
        left = Math.min(left, x); right = Math.max(right, x); bottom = Math.min(bottom, y); top = Math.max(top, y)
      }
    }
  })
  if (!triangles && !error) error = 'no supported building triangles'
  if (error) return { box: null, error }
  if (!(right > left && top > bottom)) return { box: null, error: null }
  return { box: { x: (left + right + 2) / 4, y: (2 - top - bottom) / 4,
    width: (right - left) / 2, height: (top - bottom) / 2, clipped }, error: null }
}

/** Deterministic screen-grid rays first intersect the isolated owner, then the
 * actual scene. Self-occlusion is not external occlusion. These are sampling
 * estimates, NOT pixel masks. Uncertain in-frustum owners invalidate the frame. */
export function collectTrainingAnnotations(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number): TrainingAnnotations {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new RangeError('Invalid annotation resolution')
  if (!(camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera)) throw new TypeError('Unsupported annotation camera')
  scene.updateMatrixWorld(true)
  camera.updateWorldMatrix(true, false)
  const buildings: THREE.Object3D[] = [], meshes: THREE.Mesh[] = []
  scene.traverse(object => {
    if (!captureVisible(object)) return
    if (object.userData.auraBuilding) buildings.push(object)
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && camera.layers.test(mesh.layers) && (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some(material => material.visible)) meshes.push(mesh)
  })
  const labels: TrainingLabel[] = [], candidates: TrainingAnnotations['candidates'] = []
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), point = new THREE.Vector3()
  ray.layers.mask = camera.layers.mask
  const scale = Math.min(640 / width, 640 / height)
  buildings.forEach((building, index) => {
    const buildingIndex = building.userData.auraBuildingIndex ?? index
    const projection = projectBuildingGeometry(building, camera), box = projection.box
    if (projection.error) { candidates.push({ buildingIndex, box, reason: projection.error }); return }
    if (!box) return // Only geometric off-frame absence can automatically be negative.
    const ownMeshes = meshes.filter(mesh => owner(mesh) === building)
    let visibleSamples = 0, totalSamples = 0, transmission = 0
    const grid = 12
    for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) {
      ndc.set(2 * (box.x - box.width / 2 + box.width * (x + .5) / grid) - 1,
        1 - 2 * (box.y - box.height / 2 + box.height * (y + .5) / grid))
      ray.setFromCamera(ndc, camera)
      ray.near = 0; ray.far = Infinity
      const surface = ray.intersectObjects(ownMeshes, false)[0]
      if (!surface) continue
      const depth = -point.copy(surface.point).applyMatrix4(camera.matrixWorldInverse).z
      if (depth < camera.near || depth > camera.far) continue
      totalSamples++
      ray.far = surface.distance + 1e-4
      const first = ray.intersectObjects(meshes, false)[0]
      if (!first || owner(first.object) !== building) continue
      visibleSamples++
      const fog = scene.fog
      transmission += fog instanceof THREE.Fog ? 1 - THREE.MathUtils.smoothstep(depth, fog.near, fog.far)
        : fog instanceof THREE.FogExp2 ? Math.exp(-(fog.density ** 2) * depth ** 2) : 1
    }
    const fraction = totalSamples ? visibleSamples / totalSamples : 0
    const meanTransmission = visibleSamples ? transmission / visibleSamples : 0
    const reason = Math.min(box.width * width, box.height * height) * scale < 8 ? 'under 8 pixels at model scale'
      : totalSamples < 4 || visibleSamples < 4 ? 'insufficient visible surface evidence'
        : fraction < .25 ? 'severe external occlusion'
          : meanTransmission < .35 ? 'heavy haze' : null
    if (reason) candidates.push({ buildingIndex, box, reason, visibleSamples, totalSamples, occludedSamples: totalSamples - visibleSamples, meanTransmission })
    else labels.push({ buildingIndex, box, visibleSamples, totalSamples, occludedSamples: totalSamples - visibleSamples, meanTransmission })
  })
  return { policy: ANNOTATION_POLICY, status: candidates.length ? 'ambiguous' : labels.length ? 'positive' : 'negative', labels, candidates }
}
