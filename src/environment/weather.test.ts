import { describe, expect, it, vi } from 'vitest'
import { DirectionalLight, Fog, HemisphereLight, Scene } from 'three'
import { bindWeatherAtmosphere, createBackdropMaterial, WORLD_LIGHTING } from './atmosphere'
import { createRain } from './rain'
import { FIRST_DISTANT_LIGHTNING, RAIN_BUDGET, WeatherTimeline } from './weather'

const firstPulse = Math.round((FIRST_DISTANT_LIGHTNING + .15) / .05)

function run(timeline: WeatherTimeline, frames: number, reducedMotion = false, resetToken = 1) {
  for (let i = 0; i < frames; i++) timeline.advance(.05, 'active', true, reducedMotion, resetToken)
}

describe('mission weather timeline', () => {
  it('waits for assets, then ramps smoothly from light to moderate and back', () => {
    const timeline = new WeatherTimeline()
    timeline.advance(5, 'active', false, false, 1)
    expect(timeline.elapsed).toBe(0)
    expect(timeline.intensity).toBe(0)
    timeline.advance(0, 'active', true, false, 1)
    expect(timeline.intensity).toBeCloseTo(.24)
    run(timeline, 289)
    const previous = timeline.intensity
    run(timeline, 1)
    expect(timeline.intensity).toBeCloseTo(.51)
    expect(timeline.intensity - previous).toBeLessThan(.002)
    run(timeline, 290)
    expect(timeline.intensity).toBeCloseTo(.78)
    run(timeline, 580)
    expect(timeline.intensity).toBeCloseTo(.24)
  })

  it('freezes during pause and ignores catch-up time on resume', () => {
    const timeline = new WeatherTimeline()
    run(timeline, 240)
    const elapsed = timeline.elapsed, intensity = timeline.intensity
    timeline.advance(60, 'paused', true, false, 1)
    expect(timeline.elapsed).toBe(elapsed)
    expect(timeline.intensity).toBe(intensity)
    timeline.advance(60, 'active', true, false, 1)
    expect(timeline.elapsed - elapsed).toBeCloseTo(.05)
  })

  it('drops an in-progress pulse when paused and does not replay it on resume', () => {
    const timeline = new WeatherTimeline()
    run(timeline, firstPulse)
    expect(timeline.flash).toBeGreaterThan(.9)
    timeline.advance(0, 'paused', true, false, 1)
    expect(timeline.flash).toBe(0)
    run(timeline, 8)
    expect(timeline.flash).toBe(0)
    run(timeline, 952)
    expect(timeline.flash).toBeGreaterThan(.9)
  })

  it('suppresses lightning when motion is reduced and clears a pulse if that setting changes mid-pulse', () => {
    const timeline = new WeatherTimeline()
    run(timeline, firstPulse, true)
    expect(timeline.flash).toBe(0)
    expect(timeline.intensity).toBeGreaterThan(.6)
    run(timeline, 960)
    expect(timeline.flash).toBeGreaterThan(.9)
    timeline.advance(0, 'active', true, true, 1)
    expect(timeline.flash).toBe(0)
    timeline.advance(0, 'active', true, false, 1)
    expect(timeline.flash).toBe(0)
  })

  it.each(['ready', 'completed', 'failed'] as const)('clears at %s and starts a new run at light rain', status => {
    const timeline = new WeatherTimeline()
    run(timeline, firstPulse)
    timeline.advance(.05, status, true, false, 1)
    expect(timeline.intensity).toBe(0)
    expect(timeline.elapsed).toBe(0)
    expect(timeline.flash).toBe(0)
    run(timeline, firstPulse, false, 2)
    expect(timeline.flash).toBeGreaterThan(.9)
    run(timeline, 1, false, 3)
    expect(timeline.elapsed).toBeCloseTo(.05)
    expect(timeline.intensity).toBeCloseTo(.24)
    expect(timeline.flash).toBe(0)
  })
})

describe('weather rendering resources', () => {
  it.each(['low', 'standard'] as const)('uses one bounded %s rain batch with reusable buffers and disposes it', quality => {
    const rain = createRain(quality)
    const { lines } = rain
    const positions = lines.geometry.getAttribute('position'), colors = lines.geometry.getAttribute('color')
    const disposeGeometry = vi.spyOn(lines.geometry, 'dispose'), disposeMaterial = vi.spyOn(lines.material, 'dispose')
    expect(lines.visible).toBe(false)
    expect(lines.isLineSegments).toBe(true)
    expect(lines.userData.auraCaptureExclude).toBe(true)
    expect(lines.material.depthTest).toBe(true)
    expect(lines.material.depthWrite).toBe(false)
    expect(positions.count).toBe(RAIN_BUDGET[quality] * 2)
    expect(colors.itemSize).toBe(4)
    const forward = { x: 0, y: 0, z: -1 }
    rain.update(23.5, .7, 125, 30, -117, forward)
    expect(lines.visible).toBe(true)
    let visibleAhead = 0, visibleFar = 0
    for (let i = 0; i < positions.count; i += 2) {
      const far = i / 2 % 3 === 2, radius = far ? 19.5 : 10
      expect(Math.abs(positions.getX(i + 1) - 125)).toBeLessThanOrEqual(radius)
      expect(Math.abs(positions.getY(i + 1) - 30)).toBeLessThanOrEqual(9)
      expect(Math.abs(positions.getZ(i + 1) + 117 + (far ? 19 : 7))).toBeLessThanOrEqual(radius)
      const depth = -117 - positions.getZ(i + 1)
      if (depth < 2.4) expect(colors.getW(i + 1)).toBe(0)
      if (colors.getW(i + 1) > .1) {
        visibleAhead++
        if (depth > 17) visibleFar++
      }
      const length = positions.getY(i) - positions.getY(i + 1)
      expect(length).toBeGreaterThan(0)
      expect((positions.getX(i + 1) - positions.getX(i)) / length).toBeCloseTo(.21, 3)
      expect(colors.getW(i)).toBeCloseTo(colors.getW(i + 1) * .55)
      expect(colors.getW(i + 1)).toBeGreaterThanOrEqual(0)
      expect(colors.getW(i + 1)).toBeLessThan(.64)
    }
    expect(visibleAhead).toBeGreaterThan(RAIN_BUDGET[quality] / 3)
    expect(visibleFar).toBeGreaterThan(8)
    const worldPoints = positions.array.slice()
    rain.update(23.5, .7, 125.3, 30, -117, { x: .02, y: 0, z: -Math.sqrt(1 - .02 ** 2) })
    let unchanged = 0
    for (let i = 0; i < positions.array.length; i++) if (positions.array[i] === worldPoints[i]) unchanged++
    expect(unchanged).toBeGreaterThan(worldPoints.length * .95)
    rain.update(24, .7, -231, 7, 211, forward)
    expect(lines.geometry.getAttribute('position')).toBe(positions)
    expect(lines.geometry.getAttribute('color')).toBe(colors)
    rain.update(0, 0, 0, 0, 0, forward)
    expect(lines.visible).toBe(false)
    rain.dispose()
    expect(disposeGeometry).toHaveBeenCalledOnce()
    expect(disposeMaterial).toHaveBeenCalledOnce()
  })

  it('keeps nearby visibility and restores exact baseline fog and lighting for captures', () => {
    const scene = new Scene()
    const fog = scene.fog = new Fog(WORLD_LIGHTING.background, ...WORLD_LIGHTING.fog)
    const sun = new DirectionalLight(undefined, WORLD_LIGHTING.directional)
    const sky = new HemisphereLight(undefined, undefined, WORLD_LIGHTING.hemisphere)
    const mountainWeather = { value: 0 }
    const mountainFlash = { value: 0 }
    const mountain = createBackdropMaterial(mountainWeather, mountainFlash)
    const atmosphere = bindWeatherAtmosphere(scene, fog, sun, sky, mountainWeather, mountainFlash)
    atmosphere.apply(.78, 0)
    const unlit = { sun: sun.intensity, sky: sky.intensity }
    atmosphere.apply(.78, .5)
    const weatherFog = scene.fog
    expect(weatherFog).not.toBe(fog)
    expect(weatherFog.near).toBeGreaterThan(Math.hypot(5.2, 10))
    expect(weatherFog.far).toBeGreaterThan(245)
    expect(weatherFog.far).toBeLessThan(260)
    expect(weatherFog.color.equals(mountain.uniforms.stormHaze.value)).toBe(true)
    expect(sun.intensity).toBe(unlit.sun)
    expect(sky.intensity).toBe(unlit.sky)
    expect(sun.intensity).toBeLessThan(WORLD_LIGHTING.directional)
    expect(sky.intensity).toBeGreaterThan(WORLD_LIGHTING.hemisphere)
    expect(mountain.uniforms.weather.value).toBe(.78)
    expect(mountain.uniforms.flash.value).toBe(.5)
    const restore = atmosphere.suspend()
    expect(scene.fog).toBe(fog)
    expect(sun.intensity).toBe(WORLD_LIGHTING.directional)
    expect(sky.intensity).toBe(WORLD_LIGHTING.hemisphere)
    expect(mountain.uniforms.weather.value).toBe(0)
    expect(mountain.uniforms.flash.value).toBe(0)
    restore?.()
    expect(scene.fog).toBe(weatherFog)
    expect(mountain.uniforms.weather.value).toBe(.78)
    expect(mountain.uniforms.flash.value).toBe(.5)

    // The pilot's explicit fog override still takes precedence during capture.
    const customFog = scene.fog = new Fog('#93acb3', 25, 200)
    const restoreCustom = atmosphere.suspend()
    expect(scene.fog).toBe(customFog)
    restoreCustom?.()
    expect(scene.fog).toBe(customFog)
    scene.fog = weatherFog
    atmosphere.apply(0, 0)
    expect(scene.fog).toBe(fog)
    expect(atmosphere.suspend()).toBeUndefined()
    mountain.dispose()
  })
})
