import { describe, expect, it, vi } from 'vitest'
import { MISSION, terrainHeight } from '../mission'
import { RELAY_CLEARINGS } from './generation'
import { createLifeline } from './lifeline'

describe('Operation Lifeline scenery', () => {
  it('keeps deterministic batches bounded, anchored and clear of mission sites', () => {
    const first = createLifeline(), second = createLifeline()
    const { staticGeometry, flags, sediment } = first
    try {
      expect((staticGeometry.index!.count + sediment.index!.count) / 3).toBeLessThan(6500)
      expect(flags.index!.count / 3).toBeLessThanOrEqual(100)
      expect(staticGeometry.attributes.position.array).toEqual(second.staticGeometry.attributes.position.array)
      const sites = [MISSION.base.position, ...RELAY_CLEARINGS, ...MISSION.villages.map(v => v.position)]
      const mud = sediment.attributes.color
      expect(mud.itemSize).toBe(4)
      expect(Array.from({ length: mud.count }, (_, i) => mud.getW(i))).toContain(0)
      for (const geometry of [staticGeometry, flags, sediment]) {
        const positions = geometry.attributes.position
        let clearance = Infinity, min = Infinity, max = -Infinity
        for (let i = 0; i < positions.count; i++) {
          const x = positions.getX(i), z = positions.getZ(i)
          const height = positions.getY(i) - terrainHeight(x, z)
          min = Math.min(min, height)
          max = Math.max(max, height)
          for (const site of sites) clearance = Math.min(clearance, Math.hypot(site.x - x, site.z - z))
        }
        expect(min).toBeGreaterThan(-1)
        expect(max).toBeLessThan(4)
        expect(clearance).toBeGreaterThan(2)
      }
    } finally {
      first.dispose()
      second.dispose()
    }
  })

  it('moves only the fabric in place and releases all buffers', () => {
    const batch = createLifeline()
    const fixed = vi.spyOn(batch.staticGeometry, 'dispose'), moving = vi.spyOn(batch.flags, 'dispose')
    const sediment = vi.spyOn(batch.sediment, 'dispose')
    const fabric = batch.flags.attributes.position
    const rest = fabric.array.slice()
    const original = batch.staticGeometry.attributes.position.array.slice()
    batch.flutter(1)
    expect(batch.flags.attributes.position).toBe(fabric)
    expect(fabric.array).not.toEqual(rest)
    for (let i = 0; i < fabric.count; i += 32) expect(fabric.getZ(i)).toBe(rest[i * 3 + 2])
    expect(batch.staticGeometry.attributes.position.array).toEqual(original)
    batch.dispose()
    expect(fixed).toHaveBeenCalledOnce()
    expect(moving).toHaveBeenCalledOnce()
    expect(sediment).toHaveBeenCalledOnce()
  })
})
