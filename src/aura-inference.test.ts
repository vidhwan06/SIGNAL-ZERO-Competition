import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuraScanGate, checkAuraHealth, requestAuraDetection, validateAuraResult, type AuraResult } from './aura-inference'
import { LOCAL_VISION_ENDPOINT } from './runtime'

const result: AuraResult = { width: 4, height: 3, detections: [], inference_latency_ms: 3, processing_latency_ms: 4, execution_devices: ['CPU'] }
afterEach(() => vi.unstubAllGlobals())
describe('AURA service integration', () => {
  it('uses only the endpoint explicitly supplied by local runtime capabilities', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => result }))
    vi.stubGlobal('fetch', fetchMock)
    const image = new Blob(['frame'], { type: 'image/png' }), signal = new AbortController().signal
    expect(await requestAuraDetection(LOCAL_VISION_ENDPOINT, image, signal)).toEqual(result)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(`${LOCAL_VISION_ENDPOINT}/detect`, expect.objectContaining({ method: 'POST', body: image, signal }))
  })
  it('reports local readiness only when the local health contract says ready', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ ready: true }) }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await checkAuraHealth(LOCAL_VISION_ENDPOINT, new AbortController().signal)).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith(`${LOCAL_VISION_ENDPOINT}/health`, expect.any(Object))
  })
  it('reports a failed local transport as offline and can publish a later real response', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: true, json: async () => result })
    vi.stubGlobal('fetch', fetchMock)
    const gate = new AuraScanGate(), publish = vi.fn()
    const run = () => gate.run(async () => new Blob(), image => requestAuraDetection(LOCAL_VISION_ENDPOINT, image, new AbortController().signal), publish)
    expect(await run()).toBe(false)
    expect(publish).toHaveBeenLastCalledWith({ status: 'Unavailable' })
    expect(await run()).toBe(true)
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'No structures detected', result }))
  })
  it('validates response contract and rejects malformed results', () => {
    expect(validateAuraResult(result)).toEqual(result)
    expect(() => validateAuraResult({ ...result, inference_latency_ms: NaN })).toThrow()
  })
  it('publishes a result only after accepted scan caller invokes it and prevents duplicate requests', async () => {
    const gate = new AuraScanGate(), publish = vi.fn()
    let release!: (v: AuraResult) => void
    const detect = vi.fn(() => new Promise<AuraResult>(resolve => { release = resolve }))
    const first = gate.run(async () => new Blob(['x'], { type: 'image/png' }), detect, publish)
    expect(await gate.run(async () => new Blob(), detect, publish)).toBe(false)
    expect(detect).toHaveBeenCalledTimes(1)
    release(result); await first
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'No structures detected' }))
  })
  it('handles unavailable service and recovers on a later request', async () => {
    const gate = new AuraScanGate(), publish = vi.fn()
    await gate.run(async () => new Blob(), async () => { throw new Error('offline') }, publish)
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Error' }))
    await gate.run(async () => new Blob(), async () => ({ ...result, detections: [{ class_name: 'building', confidence: .7, bbox_xyxy: [0, 0, 1, 1] }] }), publish)
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Results available' }))
  })
  it('discards response after lifecycle invalidation', async () => {
    const gate = new AuraScanGate(), publish = vi.fn()
    let release!: (v: AuraResult) => void
    let started!: () => void
    const detecting = new Promise<void>(resolve => { started = resolve })
    const pending = gate.run(async () => new Blob(), () => new Promise(resolve => { release = resolve; started() }), publish)
    await detecting
    gate.invalidate(); release(result); await pending
    expect(publish).toHaveBeenCalledTimes(1)
  })
  it('does not start inference if a pending capture belongs to an abandoned mission', async () => {
    const gate = new AuraScanGate(), publish = vi.fn(), detect = vi.fn(async () => result)
    let release!: (image: Blob) => void
    const pending = gate.run(() => new Promise(resolve => { release = resolve }), detect, publish)
    gate.invalidate(); release(new Blob()); await pending
    expect(detect).not.toHaveBeenCalled(); expect(publish).toHaveBeenCalledTimes(1)
  })
  it('an old response cannot replace a new mission scan or unlock its pending gate', async () => {
    const gate = new AuraScanGate(), oldPublish = vi.fn(), newPublish = vi.fn()
    let releaseOld!: (value: AuraResult) => void, releaseNew!: (value: AuraResult) => void
    const old = gate.run(async () => new Blob(), () => new Promise(resolve => { releaseOld = resolve }), oldPublish)
    await Promise.resolve(); gate.invalidate()
    const fresh = gate.run(async () => new Blob(), () => new Promise(resolve => { releaseNew = resolve }), newPublish)
    await Promise.resolve(); releaseOld(result); await old
    expect(oldPublish).toHaveBeenCalledTimes(1)
    expect(await gate.run(async () => new Blob(), async () => result, newPublish)).toBe(false)
    releaseNew(result); await fresh
    expect(newPublish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'No structures detected', result }))
  })
})
