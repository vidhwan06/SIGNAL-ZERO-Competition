import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import type { DirectionalLight, Fog, HemisphereLight } from 'three'
import { Vector3 } from 'three'
import { getMission } from '../mission'
import { DistantMountains } from './Environment'
import { bindWeatherAtmosphere, WORLD_LIGHTING } from './atmosphere'
import { createRain } from './rain'
import { WeatherTimeline, type WeatherQuality } from './weather'

export type SuspendWeather = () => (() => void) | undefined

type Props = {
  resetToken: number
  paused: boolean
  sceneReady: MutableRefObject<boolean>
  quality: WeatherQuality
  reducedMotion: boolean
  suspendWeather: MutableRefObject<SuspendWeather | null>
  stormIntensity: MutableRefObject<number>
}

export function useReducedMotion(reducedMotion: boolean) {
  const [systemReducedMotion, setSystemReducedMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

  useEffect(() => {
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!preference) return
    const sync = () => setSystemReducedMotion(preference.matches)
    preference.addEventListener('change', sync)
    sync()
    return () => preference.removeEventListener('change', sync)
  }, [])
  return reducedMotion || systemReducedMotion
}

export function WorldAtmosphere({ resetToken, paused, sceneReady, quality, reducedMotion: motionReduced, suspendWeather, stormIntensity }: Props) {
  const scene = useThree(state => state.scene)
  const fog = useRef<Fog>(null), sun = useRef<DirectionalLight>(null), sky = useRef<HemisphereLight>(null)
  const mountainWeather = useMemo(() => ({ value: 0 }), [])
  const mountainFlash = useMemo(() => ({ value: 0 }), [])
  const [timeline] = useState(() => new WeatherTimeline())
  const forward = useMemo(() => new Vector3(), [])
  const atmosphere = useRef<ReturnType<typeof bindWeatherAtmosphere> | null>(null)
  const rain = useMemo(() => quality !== 'off' && !motionReduced ? createRain(quality) : null, [quality, motionReduced])
  useEffect(() => () => rain?.dispose(), [rain])

  useLayoutEffect(() => {
    if (!fog.current || !sun.current || !sky.current) return
    const bound = bindWeatherAtmosphere(scene, fog.current, sun.current, sky.current, mountainWeather, mountainFlash)
    atmosphere.current = bound
    suspendWeather.current = bound.suspend
    return () => {
      bound.apply(0, 0)
      stormIntensity.current = 0
      atmosphere.current = null
      suspendWeather.current = null
    }
  }, [scene, mountainWeather, mountainFlash, stormIntensity, suspendWeather])

  // Production pause stops the Canvas loop, so clear any pulse on the pause transition.
  useLayoutEffect(() => {
    timeline.advance(0, paused ? 'paused' : getMission().status, sceneReady.current, motionReduced || quality === 'off', resetToken)
    stormIntensity.current = quality === 'off' ? 0 : timeline.intensity
    atmosphere.current?.apply(stormIntensity.current, timeline.flash)
    if (rain && timeline.intensity === 0) rain.lines.visible = false
  }, [paused, sceneReady, motionReduced, quality, resetToken, timeline, rain, stormIntensity])

  useFrame(({ camera }, delta) => {
    if (quality === 'off' || paused) return
    const status = getMission().status
    timeline.advance(delta, status, sceneReady.current, motionReduced, resetToken)
    stormIntensity.current = timeline.intensity
    atmosphere.current?.apply(timeline.intensity, timeline.flash)
    if (rain && status === 'active' && sceneReady.current) {
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
      rain.update(timeline.elapsed, timeline.intensity, camera.position.x, camera.position.y, camera.position.z, forward)
    } else if (rain && timeline.intensity === 0) rain.lines.visible = false
  })

  return <>
    <fog ref={fog} attach="fog" args={[WORLD_LIGHTING.background, ...WORLD_LIGHTING.fog]} />
    <ambientLight color="#dce6df" intensity={WORLD_LIGHTING.ambient} />
    <hemisphereLight ref={sky} args={['#c8d9db', '#48523a', WORLD_LIGHTING.hemisphere]} />
    <directionalLight ref={sun} color="#f0e9d8" position={WORLD_LIGHTING.direction} intensity={WORLD_LIGHTING.directional} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-94} shadow-camera-right={94} shadow-camera-top={94} shadow-camera-bottom={-94} shadow-camera-near={1} shadow-camera-far={180} shadow-bias={-.0002} shadow-normalBias={.06} shadow-radius={3} />
    <DistantMountains weather={mountainWeather} flash={mountainFlash} />
    {rain && <primitive object={rain.lines} dispose={null} />}
  </>
}
