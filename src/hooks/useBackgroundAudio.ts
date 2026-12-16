import { useCallback, useEffect, useRef, useState } from "react"

const SOUNDTRACK_URL = `${import.meta.env.BASE_URL}audio/site-soundtrack.mp3`
const SOUND_PREFERENCE_KEY = "background-music-user-muted-v2"
const LEGACY_SOUND_PREFERENCE_KEY = "background-music-muted"
const FADE_DURATION_MS = 850
const UNLOCK_EVENTS = ["pointerdown", "touchstart", "keydown"] as const
const UNLOCK_LISTENER_OPTIONS = { capture: true, passive: true } as const

type AudioController = {
  setBackgroundEnabled: (enabled: boolean) => void
  setExternalPlaying: (playing: boolean) => void
}

function readInitialSoundPreference() {
  try {
    localStorage.removeItem(LEGACY_SOUND_PREFERENCE_KEY)
    return localStorage.getItem(SOUND_PREFERENCE_KEY) !== "true"
  } catch {
    return true
  }
}

function clampVolume(volume: number) {
  return Math.min(Math.max(volume, 0), 1)
}

/**
 * Plays the looping site soundtrack. Browsers block audio until the visitor
 * interacts, so playback starts on the first click, tap or key press.
 * While another player on the page (the Spotify embed) is playing, the
 * soundtrack fades out and resumes when that player stops.
 */
export default function useBackgroundAudio() {
  const [soundEnabled, setSoundEnabled] = useState(readInitialSoundPreference)
  const soundEnabledRef = useRef(soundEnabled)
  const controllerRef = useRef<AudioController | null>(null)

  useEffect(() => {
    const backgroundAudio = new Audio(SOUNDTRACK_URL)
    let fadeFrame = 0
    let listeningForUnlock = false
    let playInFlight = false
    let requestId = 0
    let externalPlaying = false
    let disposed = false

    backgroundAudio.loop = true
    backgroundAudio.preload = "auto"
    backgroundAudio.volume = 0
    backgroundAudio.load()

    function canPlay() {
      return !disposed && soundEnabledRef.current && !externalPlaying
    }

    function cancelFade() {
      if (fadeFrame) window.cancelAnimationFrame(fadeFrame)
      fadeFrame = 0
    }

    function fadeTo(targetVolume: number, onComplete?: () => void) {
      cancelFade()
      const startVolume = backgroundAudio.volume
      const destination = clampVolume(targetVolume)
      const startedAt = performance.now()

      function step(now: number) {
        const progress = Math.min((now - startedAt) / FADE_DURATION_MS, 1)
        backgroundAudio.volume = clampVolume(
          startVolume + (destination - startVolume) * progress,
        )
        if (progress < 1) {
          fadeFrame = window.requestAnimationFrame(step)
        } else {
          fadeFrame = 0
          onComplete?.()
        }
      }

      fadeFrame = window.requestAnimationFrame(step)
    }

    function fadeOutAndPause() {
      ++requestId
      playInFlight = false
      removeUnlockListeners()
      if (backgroundAudio.paused) {
        backgroundAudio.volume = 0
      } else {
        fadeTo(0, () => backgroundAudio.pause())
      }
    }

    function removeUnlockListeners() {
      if (!listeningForUnlock) return
      for (const eventName of UNLOCK_EVENTS) {
        document.removeEventListener(eventName, handleUnlock, UNLOCK_LISTENER_OPTIONS)
      }
      listeningForUnlock = false
    }

    function addUnlockListeners() {
      if (listeningForUnlock || !canPlay()) return
      for (const eventName of UNLOCK_EVENTS) {
        document.addEventListener(eventName, handleUnlock, UNLOCK_LISTENER_OPTIONS)
      }
      listeningForUnlock = true
    }

    function play() {
      if (!canPlay() || playInFlight) return
      const thisRequest = ++requestId
      playInFlight = true
      cancelFade()
      backgroundAudio.volume = 0

      backgroundAudio
        .play()
        .then(() => {
          if (thisRequest !== requestId || !canPlay()) {
            backgroundAudio.pause()
            return
          }
          removeUnlockListeners()
          fadeTo(1)
        })
        .catch(() => {
          if (thisRequest === requestId) addUnlockListeners()
        })
        .finally(() => {
          if (thisRequest === requestId) playInFlight = false
        })
    }

    function handleUnlock(event: Event) {
      const target = event.target
      if (target instanceof Element && target.closest("[data-audio-control]")) {
        return
      }
      play()
    }

    controllerRef.current = {
      setBackgroundEnabled(enabled) {
        if (enabled) play()
        else fadeOutAndPause()
      },
      setExternalPlaying(playing) {
        if (playing === externalPlaying) return
        externalPlaying = playing
        if (playing) fadeOutAndPause()
        else play()
      },
    }

    if (soundEnabledRef.current) {
      addUnlockListeners()
      play()
    }

    return () => {
      disposed = true
      ++requestId
      cancelFade()
      removeUnlockListeners()
      backgroundAudio.pause()
      backgroundAudio.src = ""
      controllerRef.current = null
    }
  }, [])

  const toggleSound = useCallback(() => {
    const next = !soundEnabledRef.current
    soundEnabledRef.current = next
    setSoundEnabled(next)
    try {
      localStorage.setItem(SOUND_PREFERENCE_KEY, String(!next))
    } catch {
      // The control still works for this session when storage is unavailable.
    }
    controllerRef.current?.setBackgroundEnabled(next)
  }, [])

  const setExternalPlaying = useCallback((playing: boolean) => {
    controllerRef.current?.setExternalPlaying(playing)
  }, [])

  return { soundEnabled, toggleSound, setExternalPlaying }
}
