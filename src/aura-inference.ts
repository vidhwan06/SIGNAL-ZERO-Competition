export type AuraDetection = { class_name: string; confidence: number; bbox_xyxy: [number, number, number, number] }
export type AuraResult = { width: number; height: number; detections: AuraDetection[]; inference_latency_ms: number; processing_latency_ms: number; execution_devices: string[] }
export type AuraScanState = { status: 'Unavailable' | 'Ready' | 'Scanning' | 'Results available' | 'No structures detected' | 'Error'; result?: AuraResult; imageUrl?: string; message?: string }
class AuraServiceUnavailable extends Error {}

/** Frame-only advice: image boxes are not world positions or distress confirmations. */
export function visionInvestigationAdvice(state: AuraScanState): string | null {
  if (state.status !== 'Results available' || !state.result) return null
  const { detections, width } = state.result
  const strongest = detections.reduce<AuraDetection | null>((best, d) => /^(building|structure)$/i.test(d.class_name) && (!best || d.confidence > best.confidence) ? d : best, null)
  if (!strongest) return null
  const center = (strongest.bbox_xyxy[0] + strongest.bbox_xyxy[2]) / (2 * width)
  const region = center < 1 / 3 ? 'left third' : center > 2 / 3 ? 'right third' : 'middle third'
  return `Strongest match (${(strongest.confidence * 100).toFixed(1)}%) in the ${region} of the captured frame. Approach visually and use F nearby to check for distress.`
}
export function validateAuraResult(value: unknown): AuraResult {
  if (!value || typeof value !== 'object') throw new Error('Malformed inference response')
  const r = value as Record<string, unknown>
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  if (!Number.isInteger(r.width) || !Number.isInteger(r.height) || (r.width as number) <= 0 || (r.height as number) <= 0 ||
      !Array.isArray(r.detections) || !finite(r.inference_latency_ms) || !finite(r.processing_latency_ms) ||
      !Array.isArray(r.execution_devices) || !r.execution_devices.length || !r.execution_devices.every(d => typeof d === 'string')) throw new Error('Malformed inference response')
  const detections = r.detections.map((item): AuraDetection => {
    if (!item || typeof item !== 'object') throw new Error('Malformed detection')
    const d = item as Record<string, unknown>
    if (typeof d.class_name !== 'string' || !finite(d.confidence) || d.confidence < 0 || d.confidence > 1 || !Array.isArray(d.bbox_xyxy) || d.bbox_xyxy.length !== 4 || !d.bbox_xyxy.every(finite)) throw new Error('Malformed detection')
    return { class_name: d.class_name, confidence: d.confidence, bbox_xyxy: d.bbox_xyxy as [number, number, number, number] }
  })
  return { width: r.width as number, height: r.height as number, detections, inference_latency_ms: r.inference_latency_ms, processing_latency_ms: r.processing_latency_ms, execution_devices: r.execution_devices as string[] }
}

export async function checkAuraHealth(endpoint: string, signal: AbortSignal): Promise<boolean> {
  const response = await fetch(`${endpoint}/health`, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error(`Inference service health check failed (${response.status})`)
  const body = await response.json() as { ready?: unknown }
  return body.ready === true
}

export async function requestAuraDetection(endpoint: string, image: Blob, signal: AbortSignal): Promise<AuraResult> {
  let response: Response
  try {
    response = await fetch(`${endpoint}/detect`, { method: 'POST', headers: { 'Content-Type': image.type }, body: image, signal })
  } catch (error) {
    if (signal.aborted) throw error
    throw new AuraServiceUnavailable('Local Vision is offline.')
  }
  if (response.status === 503) throw new AuraServiceUnavailable('Local Vision is starting or unavailable.')
  if (response.status === 429) throw new Error('Vision is busy. Try again after processing ends.')
  if (!response.ok) throw new Error(`Inference service error (${response.status})`)
  return validateAuraResult(await response.json())
}

export class AuraScanGate {
  private pending = false
  private generation = 0
  invalidate() { this.generation++; this.pending = false }
  async run(capture: () => Promise<Blob>, detect: (image: Blob) => Promise<AuraResult>, publish: (state: AuraScanState) => void) {
    if (this.pending) return false
    this.pending = true
    const generation = this.generation
    publish({ status: 'Scanning' })
    try {
      const image = await capture()
      if (generation !== this.generation) return false
      const result = await detect(image)
      if (generation !== this.generation) return false
      publish({ status: result.detections.length ? 'Results available' : 'No structures detected', result, imageUrl: URL.createObjectURL(image) })
      return true
    } catch (error) {
      if (generation === this.generation) publish(error instanceof AuraServiceUnavailable ? { status: 'Unavailable' } : { status: 'Error', message: error instanceof Error ? error.message : 'Inference failed' })
      return false
    } finally { if (generation === this.generation) this.pending = false }
  }
}
