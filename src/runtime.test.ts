import { describe, expect, it } from 'vitest'
import { HOSTED_VISION_NOTICE, LOCAL_VISION_ENDPOINT, resolveRuntime, resolveRuntimeMode } from './runtime'

describe('hosted and local runtime capability resolution', () => {
  it('treats a production preview opened on loopback as the local demonstration edition', () => {
    const runtime = resolveRuntime({ hostname: 'localhost', search: '' })
    expect(runtime).toMatchObject({ mode: 'local', source: 'loopback', localVision: true, endpoint: LOCAL_VISION_ENDPOINT })
    expect(resolveRuntime({ hostname: '127.0.0.1' }).mode).toBe('local')
    expect(resolveRuntime({ hostname: '::1' }).mode).toBe('local')
  })

  it('treats a public host as hosted and exposes no local inference endpoint', () => {
    const runtime = resolveRuntime({ hostname: 'signal-zero.vercel.app', search: '' })
    expect(runtime).toEqual({ mode: 'hosted', source: 'default', localVision: false, endpoint: null })
    expect(runtime.endpoint).toBeNull()
    expect(HOSTED_VISION_NOTICE).toContain('local demonstration edition')
  })

  it('allows an explicit hosted override on any host and a local query only on local/dev hosts', () => {
    expect(resolveRuntime({ hostname: 'localhost', configured: 'local', search: '?runtime=hosted' })).toMatchObject({ mode: 'hosted', source: 'query' })
    expect(resolveRuntime({ hostname: 'localhost', search: '?runtime=local' })).toMatchObject({ mode: 'local', source: 'query', endpoint: LOCAL_VISION_ENDPOINT })
  })

  it('prevents a public hosted page from opting into loopback inference through the URL', () => {
    expect(resolveRuntime({ hostname: 'signal-zero.vercel.app', search: '?runtime=local' })).toEqual({ mode: 'hosted', source: 'default', localVision: false, endpoint: null })
    expect(resolveRuntime({ hostname: 'signal-zero.vercel.app', configured: 'hosted', search: '?runtime=local' })).toMatchObject({ mode: 'hosted', source: 'build', localVision: false })
  })

  it('supports a local production build on a non-loopback host through build configuration', () => {
    expect(resolveRuntime({ hostname: '192.168.1.20', configured: 'local', search: '?runtime=local' })).toMatchObject({ mode: 'local', source: 'build', localVision: true })
    expect(resolveRuntime({ hostname: '192.168.1.20', configured: 'hosted' })).toMatchObject({ mode: 'hosted', source: 'build', localVision: false })
  })

  it('uses development mode as a fallback signal, not as the only signal', () => {
    expect(resolveRuntime({ hostname: '192.168.1.20', development: true })).toMatchObject({ mode: 'local', source: 'development' })
    expect(resolveRuntime({ hostname: 'signal-zero.vercel.app', development: false })).toMatchObject({ mode: 'hosted', source: 'default' })
  })

  it('ignores unknown or malformed overrides instead of selecting a mode implicitly', () => {
    expect(resolveRuntimeMode({ hostname: 'signal-zero.vercel.app', search: '?runtime=cloud', configured: 'auto' })).toEqual({ mode: 'hosted', source: 'default' })
    expect(resolveRuntimeMode({ hostname: 'localhost', search: '?runtime=LOCAL' })).toEqual({ mode: 'local', source: 'query' })
  })
})
