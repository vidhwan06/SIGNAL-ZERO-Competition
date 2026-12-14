import { useEffect, useRef } from 'react'
import { visionInvestigationAdvice, type AuraScanState } from '../aura-inference'
import { scanPresentation } from './tactical'

export function ScanPanel({ state, expanded, onToggle, onRetry, localVision = true }: { state: AuraScanState; expanded: boolean; onToggle: () => void; onRetry?: () => void; localVision?: boolean }) {
  const presentation = scanPresentation(state)
  const hostedOnly = !localVision && state.status === 'Unavailable'
  const label = hostedOnly ? 'Optional · not enabled here' : presentation.label
  const tone = hostedOnly ? 'neutral' : presentation.tone
  const investigation = visionInvestigationAdvice(state)
  const snapshot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (expanded) snapshot.current?.scrollIntoView({ block: 'nearest' })
  }, [expanded, state.imageUrl])
  return <section className={`hud-vision hud-glass hud-tone--${tone}`} aria-label="AURA Vision structure scan">
    <header className="hud-instrument-heading"><span>AURA Vision</span><span className="hud-mono">{localVision ? 'OPENVINO / LOCAL' : 'HOSTED'}</span></header>
    <div className="hud-vision-content">
      <div className="hud-scan-state" role="status"><span className="hud-state-symbol" aria-hidden="true">{tone === 'warning' ? '◇' : tone === 'critical' ? '!' : state.status === 'Scanning' ? '◎' : '⌖'}</span>{state.result?.detections.length ? <span className="hud-detection-count"><b className="hud-mono">{state.result.detections.length.toString().padStart(2, '0')}</b> structures detected</span> : label}</div>
      {state.status === 'Scanning' && <div className="hud-scan-track" aria-hidden="true"><i /></div>}
      {state.status === 'Scanning' && <p className="hud-vision-note">Analyzing the captured image for structures.</p>}
      {state.status === 'Error' && state.message && <p className="hud-vision-message">{state.message}</p>}
      {state.result && <>
        <p className="hud-inference hud-mono">{state.result.inference_latency_ms.toFixed(2)} ms inference · {state.result.execution_devices.join(', ')}</p>
        {investigation && <p className="hud-vision-note">{investigation}</p>}
        {state.status === 'No structures detected' && <p className="hud-vision-note">Change your view or keep following the distress sector clues.</p>}
        {state.imageUrl && <>
          <button className="hud-snapshot-toggle" onClick={event => { event.currentTarget.blur(); onToggle() }} aria-expanded={expanded} aria-controls="aura-captured-frame">{expanded ? '− Close captured frame' : '+ Review captured frame'}</button>
          {expanded && <div ref={snapshot} id="aura-captured-frame" className="aura-snapshot" style={{ aspectRatio: `${state.result.width} / ${state.result.height}` }}>
            <img alt="Captured scan snapshot — boxes refer to this frame, not the live camera" src={state.imageUrl} />
            <svg viewBox={`0 0 ${state.result.width} ${state.result.height}`} preserveAspectRatio="none" aria-label="Building detections on captured image">
              {state.result.detections.map((d, i) => { const [x1, y1, x2, y2] = d.bbox_xyxy; return <g key={i}><rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} /><text x={x1} y={Math.max(14, y1 - 4)}>{d.class_name} {(d.confidence * 100).toFixed(1)}%</text></g> })}
            </svg>
          </div>}
        </>}
        {state.result.detections.length > 0 && <details><summary>Detection confidence</summary><div className="hud-detections">{state.result.detections.map((d, i) => <div key={i}><span>{d.class_name}</span><span className="hud-mono">{(d.confidence * 100).toFixed(1)}%</span></div>)}</div></details>}
      </>}
      {state.status === 'Unavailable' && (localVision ? <>
        <p className="hud-vision-note">Distress scans still work. Start the Windows local launcher to restore Vision.</p>
        {onRetry && <button className="hud-snapshot-toggle" onClick={event => { event.currentTarget.blur(); onRetry() }}>Retry Vision connection</button>}
      </> : <p className="hud-vision-note">Local OpenVINO recognizes structures. Hosted flight uses deterministic radio scans and relay guidance.</p>)}
    </div>
  </section>
}
