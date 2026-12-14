import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { nextRainVolume, rainVolumeTarget } from './audio-cues'

const RAIN_SRC = '/assets/audio/environment/rain_ambience.mp3'

type Props = {
  active: boolean
  gain: number
  muted: boolean
  stormIntensity: RefObject<number>
  cueUntil: RefObject<number>
}

/** One native loop. Read the rendered weather timeline without updating React every frame. */
export default function RainAmbiencePlayer({ active, gain, muted, stormIntensity, cueUntil }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const gainRef = useRef(gain)
  const pendingPlay = useRef<Promise<void> | null>(null)
  useLayoutEffect(() => { gainRef.current = gain }, [gain])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    let frame = 0
    let last = performance.now()
    let attempted = false
    let recoveredPause = false

    const wet = () => active && !document.hidden && (stormIntensity.current ?? 0) > 0
    const attempt = () => {
      if (!wet() || !audio.paused || audio.error || pendingPlay.current) return
      attempted = true
      const play = audio.play()
      pendingPlay.current = play
      void play.catch((error: unknown) => {
        if (error instanceof DOMException && (error.name === 'AbortError' || error.name === 'NotAllowedError')) return
        console.warn('Rain ambience playback failed', error)
      }).finally(() => {
        if (pendingPlay.current === play) pendingPlay.current = null
      })
    }
    const silence = () => {
      audio.volume = 0
      audio.pause()
    }
    const tick = (now: number) => {
      const raining = wet()
      const cuePlaying = now < (cueUntil.current ?? 0)
      if (raining && !attempted) {
        // A previous start may still be settling across pause/resume.
        if (audio.paused) attempt()
        else attempted = true
      }
      if (!raining) {
        attempted = false
        recoveredPause = false
      }
      const target = rainVolumeTarget(raining && !audio.paused ? stormIntensity.current ?? 0 : 0, gainRef.current, cuePlaying)
      audio.volume = nextRainVolume(audio.volume, target, Math.max(0, Math.min(.1, (now - last) / 1000)), cuePlaying)
      last = now
      if (!raining && audio.volume === 0 && (!audio.paused || pendingPlay.current)) silence()
      if (!document.hidden && (active || audio.volume > 0)) frame = requestAnimationFrame(tick)
    }
    const visibility = () => {
      cancelAnimationFrame(frame)
      if (document.hidden) {
        attempted = false
        silence()
      } else {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    }
    const unlock = () => attempt()
    const recover = () => {
      // Some browsers can pause a playing element during a seek or at a
      // loop boundary. Retry once while the scene is still wet and active.
      if (!wet() || audio.error || recoveredPause) return
      recoveredPause = true
      attempted = false
    }
    document.addEventListener('visibilitychange', visibility)
    audio.addEventListener('pause', recover)
    audio.addEventListener('ended', recover)
    if (active) {
      window.addEventListener('pointerdown', unlock)
      window.addEventListener('keydown', unlock)
    }
    if (document.hidden) silence()
    else frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', visibility)
      audio.removeEventListener('pause', recover)
      audio.removeEventListener('ended', recover)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [active, cueUntil, stormIntensity])

  useLayoutEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = 0
    return () => { audio.pause() }
  }, [])

  return <audio ref={audioRef} src={RAIN_SRC} loop preload="auto" muted={muted} />
}
