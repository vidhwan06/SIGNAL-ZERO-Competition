import { useEffect, useRef, useState } from 'react'
import { useLoopVolume } from './useLoopVolume'

// Loops the collected forest ambience during gameplay. Native <audio>
// only — no extra dependencies. Playback auto-starts when `active`
// (gameplay) and pauses when it becomes inactive; the manual controls
// below remain available as before, and a manual pause is respected
// when gameplay starts again.
// Referenced from public/assets/audio/environment/forest_ambience.wav.
const FOREST_AMBIENCE_SRC = '/assets/audio/environment/forest_ambience.wav'

export default function ForestAmbiencePlayer({ active = false, gain, muted }: {
  active?: boolean; gain: number; muted: boolean
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(0.7)
  const [error, setError] = useState(false)
  const [controlsOpen, setControlsOpen] = useState(false)
  // Player's explicit pause via the speaker controls. Persists across
  // gameplay sessions (pause/resume, new launches) until the player
  // presses PLAY again; auto-start must not override it. Automatic
  // pauses from leaving gameplay do NOT set this.
  const userPausedRef = useRef(false)

  useLoopVolume(audioRef, volume * gain)

  // The control belongs to gameplay only; hide it on menus, results and while
  // terrain loads so it cannot overlap menu content or the HUD.
  useEffect(() => {
    if (!active) setControlsOpen(false)
  }, [active])

  // Some browsers stop at the end of large WAV files despite the `loop`
  // attribute, so also enforce looping imperatively on the element.
  useEffect(() => {
    const audio = audioRef.current
    if (audio) audio.loop = true
  }, [])

  // Start automatically on entering gameplay, pause on leaving it.
  // Re-entering resumes from the paused position (no rewind), unless the
  // player manually paused — that choice is respected.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (active && !userPausedRef.current) {
      void audio.play().catch(() => setPlaying(false))
    } else {
      audio.pause()
    }
  }, [active])

  // If the browser rejected the autoplay attempt, retry on the next
  // pointer/key interaction during gameplay — without requiring a click
  // on this player's PLAY button, and never overriding a manual pause.
  useEffect(() => {
    if (!active) return
    const unlock = () => {
      const audio = audioRef.current
      if (audio?.paused && !userPausedRef.current) {
        void audio.play().catch(() => setPlaying(false))
      }
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [active])

  // Fallback restart if playback still reaches the end (e.g. loop ignored):
  // rewind and keep playing, but only while gameplay is active and the
  // player has not manually paused.
  // User-initiated PAUSE never fires `ended`, so pausing is unaffected.
  const restart = () => {
    if (!active || userPausedRef.current) return
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = 0
    void audio.play().catch(() => setPlaying(false))
  }

  const toggle = async () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      userPausedRef.current = false
      try {
        await audio.play()
      } catch {
        setPlaying(false)
      }
    } else {
      userPausedRef.current = true
      audio.pause()
    }
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: 32,
        right: 'calc(50% - 160px)',
        zIndex: 4,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 8,
      }}
    >
      <audio
        ref={audioRef}
        src={FOREST_AMBIENCE_SRC}
        loop
        muted={muted}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={restart}
        onError={() => setError(true)}
      />
      {active && <>
      <button
        type="button"
        onClick={(e) => {
          setControlsOpen((open) => !open)
          e.currentTarget.blur()
        }}
        onKeyDown={(e) => e.stopPropagation()}
        aria-expanded={controlsOpen}
        aria-controls={controlsOpen ? 'forest-ambience-controls' : undefined}
        aria-label={controlsOpen ? 'Hide forest ambience controls' : 'Show forest ambience controls'}
        title={controlsOpen ? 'Hide forest ambience controls' : 'Show forest ambience controls'}
        style={{
          width: 36,
          height: 36,
          minHeight: 36,
          padding: 0,
          display: 'grid',
          placeItems: 'center',
          cursor: 'pointer',
          background: controlsOpen
            ? 'var(--sz-surface-container-high, #2E3A37)'
            : 'var(--sz-glass-background, rgb(16 27 25 / 78%))',
          backdropFilter: 'blur(var(--sz-glass-blur, 8px))',
          WebkitBackdropFilter: 'blur(var(--sz-glass-blur, 8px))',
          border: 'var(--sz-border-hairline, 1px solid rgb(62 73 71 / 72%))',
          borderRadius: 'var(--sz-radius-sm, 2px)',
          color: playing || controlsOpen
            ? 'var(--sz-primary, #62D9C5)'
            : 'var(--sz-on-surface-muted, #A1AEAA)',
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M11 5 6.5 9H3v6h3.5L11 19V5Z" fill="currentColor" stroke="none" />
          <path
            d="M15 9.5a4 4 0 0 1 0 5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity={playing && volume > 0 ? 1 : 0.35}
          />
          <path
            d="M17.8 7a7.5 7.5 0 0 1 0 10"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity={playing && volume > 0 ? 0.7 : 0.15}
          />
        </svg>
      </button>
      {controlsOpen && (
        <div
          id="forest-ambience-controls"
          role="group"
          aria-label="Forest ambience controls"
          style={{
            marginTop: 28,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 9px',
            background: 'var(--sz-glass-background, rgb(16 27 25 / 78%))',
            backdropFilter: 'blur(var(--sz-glass-blur, 8px))',
            WebkitBackdropFilter: 'blur(var(--sz-glass-blur, 8px))',
            border: 'var(--sz-border-hairline, 1px solid rgb(62 73 71 / 72%))',
            borderRadius: 'var(--sz-radius, 4px)',
            boxShadow: 'var(--sz-elevation-overlay, 0 12px 32px rgb(0 0 0 / 28%))',
            color: 'var(--sz-on-surface, #E7EDE8)',
            font: 'var(--sz-type-mono-sm, 11px/14px "IBM Plex Mono", Consolas, monospace)',
            whiteSpace: 'nowrap',
          }}
        >
          <span
            style={{
              color: 'var(--sz-on-surface-muted, #A1AEAA)',
              font: 'var(--sz-type-label-sm, 500 11px/14px Inter, "Segoe UI", Arial, sans-serif)',
              letterSpacing: '.65px',
            }}
          >
            FOREST AMBIENCE
          </span>
          {error ? (
            <span style={{ color: 'var(--sz-critical, #E46C60)' }}>FILE NOT FOUND</span>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  void toggle()
                  e.currentTarget.blur()
                }}
                onKeyDown={(e) => e.stopPropagation()}
                style={{
                  minHeight: 30,
                  padding: '5px 9px',
                  background: 'var(--sz-primary, #62D9C5)',
                  color: 'var(--sz-on-primary, #00201B)',
                  border: '1px solid var(--sz-primary, #62D9C5)',
                  borderRadius: 'var(--sz-radius-sm, 2px)',
                  font: 'var(--sz-type-label-sm, 500 11px/14px Inter, "Segoe UI", Arial, sans-serif)',
                  letterSpacing: '.65px',
                  cursor: 'pointer',
                }}
              >
                {playing ? 'PAUSE' : 'PLAY'}
              </button>
              <input
                type="range"
                aria-label="Forest ambience volume"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                onKeyDown={(e) => e.stopPropagation()}
                style={{ width: 76, accentColor: 'var(--sz-primary, #62D9C5)' }}
              />
              <span>{Math.round(volume * 100)}%</span>
            </>
          )}
        </div>
      )}
      </>}
    </div>
  )
}
