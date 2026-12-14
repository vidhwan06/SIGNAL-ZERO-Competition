// Offline-only geometry preselection. No rendering, visibility guesses or labels.
import { pilotCandidate } from '../src/vision-pilot'
import { projectBuildingGeometry, captureVisible } from '../src/vision-annotations'

export function recoveryCandidates(slot, world) {
  const { THREE, scene } = world, buildings = []
  scene.traverse(o => { if (o.userData.auraBuilding && captureVisible(o)) buildings.push(o) })
  if (buildings.length !== 3) throw Error('Expected all three original building owners')
  const camera = world.camera.clone()
  if (!camera.isPerspectiveCamera) throw Error('Expected original perspective capture camera')
  camera.aspect = 16 / 9; camera.fov = 52; camera.updateProjectionMatrix()
  const pool = []
  for (let poolIndex = 0; poolIndex < 128; poolIndex++) {
    const candidate = pilotCandidate(slot, poolIndex, true)
    if (!candidate.legal) continue
    camera.position.fromArray(candidate.pose.position)
    camera.lookAt(new THREE.Vector3().fromArray(candidate.pose.target))
    camera.updateMatrixWorld(true)
    const projections = buildings.map(b => projectBuildingGeometry(b, camera))
    if (projections.some(p => p.error)) continue
    const target = projections[slot.house].box
    if (slot.expected === 'negative') {
      if (projections.some(p => p.box)) continue // geometric absence, not occlusion
    } else if (!target || Math.min(target.width * 640, target.height * 360) < 8) continue
    const others = projections.filter((p, i) => i !== slot.house && p.box).length
    pool.push({ ...candidate, score: others, recovery: { version: 'sz05b3-recovery-v1', round: 1, poolIndex,
      subSeed: (slot.seed ^ Math.imul(poolIndex + 1, 0x85ebca6b) ^ 0x05b30001) >>> 0 } })
  }
  // Prefer removing incidental ambiguous owners; stable pool order breaks ties.
  return pool.sort((a, b) => a.score - b.score || a.recovery.poolIndex - b.recovery.poolIndex)
    .slice(0, 16).map((c, attempt) => ({ ...c, attempt }))
}
