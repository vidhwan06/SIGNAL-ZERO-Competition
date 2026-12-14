// Loaded only by the deferred pilot's temporary Vite fixture, never production.
import { planPilot, pilotCandidate, PILOT_LIMITS } from '../src/vision-pilot'
import { WORLD_LIGHTING } from '../src/environment/atmosphere'
import { recoveryCandidates } from './vision-recovery-client.js'

export function captureRunPlan(seed, smoke = false) {
  const plan = planPilot(seed)
  return { plan: smoke ? plan.filter(s => [0, 1, 2, 3, 5, 22].includes(s.index)) : plan,
    attemptsPerFrame: smoke ? 1 : PILOT_LIMITS.attemptsPerFrame, totalAttempts: smoke ? 6 : PILOT_LIMITS.totalAttempts }
}

export async function runRepresentativePilot(api, world, config, telemetry) {
  const send = async (name, body, json = false) => {
    const res = await fetch(config.prefix + name, { method: 'POST', body: json ? JSON.stringify(body) : body })
    if (!res.ok) throw Error(await res.text())
    return res.json()
  }
  const { scene, gl, THREE } = world
  const bounds = () => {
    const values = []
    scene.traverse(o => { if (o.userData.auraBuilding) values.push(new THREE.Box3().setFromObject(o, true)) })
    return JSON.stringify(values)
  }
  const before = bounds(), acceptedSlots = new Set()
  const selected = captureRunPlan(config.seed, config.smoke)
  const plan = config.recovery ? selected.plan.filter(s => config.recovery.missingSlots.includes(s.index)) : selected.plan
  const attemptsPerFrame = config.recovery ? 16 : selected.attemptsPerFrame
  const totalAttempts = config.recovery ? config.recovery.maxAttempts : selected.totalAttempts
  const frameTimingsMs = []
  let gameplay = null, textureAudit = null
  const errors = () => {
    const context = gl.getContext()
    for (let i = 0; i < 16; i++) {
      const error = context.getError()
      if (error === 0) break
      telemetry.glErrors.push(error)
    }
    if (context.isContextLost()) throw Error('WebGL context lost')
    if (telemetry.assetFallbacks.length || telemetry.glErrors.length) throw Error('Asset fallback or WebGL error; refusing capture')
  }
  let attempts = 0, failure = null
  try {
    if (!scene.environment || bounds() === '[]') throw Error('Accepted scene not ready')
    errors()
    if (config.expectedEmbeddedImages !== undefined) {
      const images = new Set()
      scene.traverse(object => {
        for (const material of object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : []) {
          for (const value of Object.values(material)) {
            if (value?.isTexture && typeof ImageBitmap !== 'undefined' && value.image instanceof ImageBitmap && value.image.width > 0 && value.image.height > 0) images.add(value.image)
          }
        }
      })
      textureAudit = { decodedEmbeddedImages: images.size, expectedEmbeddedImages: config.expectedEmbeddedImages,
        loadedModels: [...new Set(telemetry.loadedModels ?? [])], expectedModels: config.expectedModels }
      textureAudit.complete = images.size === config.expectedEmbeddedImages && textureAudit.loadedModels.length === config.expectedModels
      if (!textureAudit.complete) throw Error('Incomplete decoded GLTF texture/model inventory')
    }
    if (config.smoke) {
      gameplay = { camera: api.cameraInfo(), renderer: api.rendererInfo(), original: 'gameplay.png' }
      await send('gameplay', await api.captureLive())
      errors()
      world.pauseGameplay()
    }
    for (const slot of plan) {
      const candidates = config.recovery ? recoveryCandidates(slot, world) : null
      for (let attempt = 0; attempt < (candidates?.length ?? attemptsPerFrame) && attempts < totalAttempts; attempt++) {
        attempts++
        const candidate = candidates ? candidates[attempt] : pilotCandidate(slot, attempt)
        const oldFog = scene.fog
        let frame
        errors()
        try {
          if (!oldFog?.isFog) throw Error('Expected accepted linear world fog')
          scene.fog = oldFog.clone()
          scene.fog.near = candidate.scene.fog[0]; scene.fog.far = candidate.scene.fog[1]
          const started = performance.now()
          frame = await api.render(candidate.pose, 1280, 720, candidate.scene, true)
          frameTimingsMs.push(performance.now() - started)
        } finally { scene.fog = oldFog }
        errors()
        if (!frame.training) throw Error('Missing opt-in projected-triangles-amodal-v2 annotations')
        await send('metadata', { ...candidate, renderCamera: { near: world.camera.near, far: world.camera.far, aspect: 1280 / 720, fov: candidate.pose.fov },
          training: frame.training, glErrors: [...telemetry.glErrors], assetFallbacks: [...telemetry.assetFallbacks] }, true)
        const result = await send('image', frame.blob)
        if (result.accepted) { acceptedSlots.add(slot.index); break }
        await new Promise(resolve => requestAnimationFrame(resolve))
      }
      if (attempts >= totalAttempts) break
    }
    errors()
  } catch (error) { failure = error.stack ?? String(error) }
  const context = gl.getContext(), debug = context.getExtension('WEBGL_debug_renderer_info')
  return send('finish', { failure, missedSlots: plan.filter(s => !acceptedSlots.has(s.index)).map(s => s.index), attempts, boundsUnchanged: before === bounds(),
    runKind: config.recovery ? 'targeted-recovery' : config.smoke ? 'capture-smoke-only' : 'representative-pilot', gameplay, textureAudit, frameTimingsMs,
    cspViolations: telemetry.cspViolations ?? [], glErrors: telemetry.glErrors, assetFallbacks: telemetry.assetFallbacks, browser: navigator.userAgent,
    adapter: debug ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unavailable', acceptedLighting: WORLD_LIGHTING,
    renderer: { colorSpace: gl.outputColorSpace, toneMapping: gl.toneMapping, exposure: gl.toneMappingExposure }, render: api.rendererInfo() }, true)
}
