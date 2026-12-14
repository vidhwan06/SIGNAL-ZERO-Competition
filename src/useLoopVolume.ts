import { useLayoutEffect, type RefObject } from 'react'

/** Set the configured level before playback and on subsequent volume changes. */
export function useLoopVolume(ref: RefObject<HTMLAudioElement>, volume: number) {
  useLayoutEffect(() => {
    if (ref.current) ref.current.volume = volume
  }, [ref, volume])
}
