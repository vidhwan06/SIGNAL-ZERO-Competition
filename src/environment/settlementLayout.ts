import { MISSION } from '../mission'

export type BuildingSite = { x: number; z: number; yaw: number; size: number }

// Local metres, independently authored around the distress house. Porches face local +Z.
const compounds = [
  { yaw: 0, court: [1, 3.5], homes: [
    [-6.5, -.4, .18, .93], [6.2, -.9, -.19, 1.08], [11, 1.5, -.65, .83],
    [-8.4, 8.4, 2.82, .85], [-3, 8, 3.31, .98], [3.6, 8.8, 2.91, 1.04], [9.6, 8.8, 3.46, .88],
  ] },
  { yaw: -.16, court: [1, 3.7], homes: [
    [-6.6, -2.7, .26, .91], [-11.2, -.1, .55, 1.08], [-6.2, 6.3, 2.8, .86],
    [4.7, 7.3, 3.02, 1], [9.2, 1.1, -.48, .92], [9.5, 9.8, 3.37, .79],
  ] },
  { yaw: Math.PI, court: [0, -4.5], homes: [
    [-8.2, 8, Math.PI, 1.03], [9.8, -2.5, -1.84, .84], [3.9, -11.3, -.24, .96],
    [-9.2, -10.3, .73, .88], [10.3, -18, -.55, .94],
  ] },
] as const

export const SETTLEMENTS = MISSION.villages.map(({ id, position }, index) => {
  const { x, z } = position, compound = compounds[index]
  const buildings: BuildingSite[] = [{ x, z, yaw: compound.yaw, size: 1 },
    ...compound.homes.map(([dx, dz, yaw, size]) => ({ x: x + dx, z: z + dz, yaw, size }))]
  return { id, buildings, court: { x: x + compound.court[0], z: z + compound.court[1] } }
})
