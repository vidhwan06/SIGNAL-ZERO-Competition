import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { MISSION, terrainHeight } from '../mission'
import { createGroundRibbon } from './geometry'
import { createHouseFinish, createSettlement } from './settlement'
import { HouseMesh, timber } from './settlementMesh'
import { SETTLEMENTS } from './settlementLayout'

export function useHouseFinish() {
  const finish = useMemo(createHouseFinish, [])
  useEffect(() => finish.dispose, [finish])
  return finish
}

export const SettlementDetails = memo(function SettlementDetails({ index, finish }: { index: number; finish: ReturnType<typeof createHouseFinish> }) {
  const settlement = useMemo(() => {
    const site = SETTLEMENTS[index], { x, z } = site.buildings[0], datum = terrainHeight(x, z)
    const root = new THREE.Group()
    const houses = site.buildings.map((building, houseIndex) => {
      const house = createSettlement(index, finish, houseIndex)
      house.root.position.set(building.x - x, terrainHeight(building.x, building.z) - datum, building.z - z)
      root.add(house.root)
      return house
    })
    const props = new HouseMesh()
    // Bench layouts mark the valley court, hillside turnout and outpost meeting point.
    const seats = [[[-1.8, 1.6], [1.6, 1.9]], [[-.9, -1.45], [1.7, -1.3]], [[-1.7, -.7], [-1.8, .5]]][index]
    for (const [dx, dz] of seats) {
      const bx = site.court.x + dx, bz = site.court.z + dz, h = terrainHeight(bx, bz) - datum
      props.box(bx - x, h + .29, bz - z, 1.08, .09, .33, timber)
      for (const offset of [-.39, .39]) {
        const bottom = terrainHeight(bx + offset, bz) - datum - .08
        const top = h + .255
        props.box(bx - x + offset, (top + bottom) / 2, bz - z, .16, top - bottom, .24, '#796652')
      }
    }
    const geometry = props.geometry()
    const furniture = new THREE.Mesh(geometry, finish.walls)
    furniture.receiveShadow = true
    root.add(furniture)
    return { root, dispose() { houses.forEach(house => house.dispose()); geometry.dispose() } }
  }, [index, finish])
  useEffect(() => settlement.dispose, [settlement])
  return <primitive object={settlement.root} dispose={null} />
})

/** Ground-painted launch marking, not another building or a new gameplay device. */
export function BaseDetails() {
  const geometry = useMemo(() => {
    const { x, z } = MISSION.base.position
    return createGroundRibbon(Array.from({ length: 65 }, (_, i) => ({ x: x + Math.cos(i / 64 * Math.PI * 2) * 2.7, z: z + Math.sin(i / 64 * Math.PI * 2) * 2.7 })), .12, .08, '#c2af7d')
  }, [])
  const supports = useMemo(() => {
    const { x, z } = MISSION.base.position, y = terrainHeight(x, z), points: THREE.Vector3[] = []
    for (let i = 0; i < 3; i++) {
      const angle = i / 3 * Math.PI * 2, ax = x + Math.cos(angle) * 1.6, az = z + Math.sin(angle) * 1.6
      points.push(new THREE.Vector3(x, y + 1.8, z), new THREE.Vector3(ax, terrainHeight(ax, az) + .08, az))
    }
    return new THREE.BufferGeometry().setFromPoints(points)
  }, [])
  useEffect(() => () => { geometry.dispose(); supports.dispose() }, [geometry, supports])
  const { x, z } = MISSION.base.position
  return <group userData={{ auraCaptureExclude: true }}>
    <mesh geometry={geometry}><meshStandardMaterial vertexColors roughness={1} side={THREE.DoubleSide} /></mesh>
    <lineSegments geometry={supports}><lineBasicMaterial color="#9d997c" /></lineSegments>
    <mesh position={[x, terrainHeight(x, z) + 1.45, z]}><boxGeometry args={[1.2, .065, .075]} /><meshStandardMaterial color="#b8bdab" roughness={.8} /></mesh>
  </group>
}
