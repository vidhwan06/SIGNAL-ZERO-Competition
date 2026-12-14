import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef, type MutableRefObject } from 'react'
import { getMissionTerrain, type Vec3 } from '../mission'
import { horizontalDistance, type Waypoint } from './guidance'
import { projectWaypoint, viewportAnchor } from './navigation'

const keepOverlayVisible = () => {} // Our projection handles behind-camera targets, not Html's world-origin visibility.

export function NavigationWaypoint({ target, livePosition }: { target: Waypoint | null; livePosition: MutableRefObject<Vec3> }) {
  const marker = useRef<HTMLDivElement>(null), arrow = useRef<HTMLSpanElement>(null), distance = useRef<HTMLSpanElement>(null)
  useFrame(({ camera }) => {
    if (!target || !marker.current) return
    camera.updateMatrixWorld()
    const point = { ...target.position, y: getMissionTerrain()(target.position.x, target.position.z) + 4 }
    const projected = projectWaypoint(point, camera)
    marker.current.style.left = `${projected.left}%`; marker.current.style.top = `${projected.top}%`
    marker.current.dataset.offscreen = String(projected.offscreen)
    if (arrow.current) arrow.current.style.transform = `rotate(${projected.angle}deg)`
    if (distance.current) {
      const range = horizontalDistance(livePosition.current, target.position)
      distance.current.textContent = target.kind === 'search' ? range <= target.radius ? 'SCAN HERE · F' : `${Math.ceil(range - target.radius)} m to scan` : `${Math.round(range)} m`
      marker.current.dataset.scanReady = String(target.kind === 'search' && range <= target.radius)
    }
  })
  if (!target) return null
  const ground = getMissionTerrain()(target.position.x, target.position.z)
  return <group userData={{ auraCaptureExclude: true }}>
    {target.kind !== 'search' && <mesh position={[target.position.x, ground + .25, target.position.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[target.radius - .2, target.radius, 48]} /><meshBasicMaterial color="#a8e0bb" transparent opacity={.75} depthWrite={false} side={2} />
    </mesh>}
    <Html fullscreen calculatePosition={viewportAnchor} onOcclude={keepOverlayVisible} zIndexRange={[1, 0]} style={{ pointerEvents: 'none' }}>
      <div className="hud-navigation" aria-label="Navigation waypoint" ref={marker}>
        <span className="hud-navigation-arrow" ref={arrow} aria-hidden>↑</span><span className="hud-navigation-diamond" aria-hidden>◇</span>
        <b>{target.label}</b><span ref={distance} className="hud-mono" />
      </div>
    </Html>
  </group>
}
