export type RuntimeMode = 'hosted' | 'local'
export type RuntimeModeSource = 'query' | 'build' | 'loopback' | 'development' | 'default'

export type RuntimeCapabilities =
  | { mode: 'hosted'; source: RuntimeModeSource; localVision: false; endpoint: null }
  | { mode: 'local'; source: RuntimeModeSource; localVision: true; endpoint: string }

export const LOCAL_VISION_ENDPOINT = 'http://127.0.0.1:8765'
export const HOSTED_VISION_NOTICE = 'Local OpenVINO Vision is available in the local demonstration edition.'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'])

function parseMode(value: string | null | undefined): RuntimeMode | null {
  const normalized = value?.trim().toLowerCase()
  return normalized === 'local' || normalized === 'hosted' ? normalized : null
}

/** Explicit hosted override always wins; local override is limited to local/dev hosts so a public page cannot opt into loopback inference. */
export function resolveRuntimeMode(input: { search?: string; hostname?: string; configured?: string; development?: boolean }): { mode: RuntimeMode; source: RuntimeModeSource } {
  const loopback = LOOPBACK_HOSTS.has((input.hostname ?? '').trim().toLowerCase())
  const query = parseMode(new URLSearchParams(input.search ?? '').get('runtime'))
  if (query === 'hosted') return { mode: 'hosted', source: 'query' }
  if (query === 'local' && (loopback || input.development)) return { mode: 'local', source: 'query' }
  const configured = parseMode(input.configured)
  if (configured) return { mode: configured, source: 'build' }
  if (loopback) return { mode: 'local', source: 'loopback' }
  if (input.development) return { mode: 'local', source: 'development' }
  return { mode: 'hosted', source: 'default' }
}

export function runtimeCapabilities(mode: RuntimeMode, source: RuntimeModeSource = 'default'): RuntimeCapabilities {
  return mode === 'local'
    ? { mode, source, localVision: true, endpoint: LOCAL_VISION_ENDPOINT }
    : { mode, source, localVision: false, endpoint: null }
}

export function resolveRuntime(input: { search?: string; hostname?: string; configured?: string; development?: boolean }): RuntimeCapabilities {
  const { mode, source } = resolveRuntimeMode(input)
  return runtimeCapabilities(mode, source)
}
