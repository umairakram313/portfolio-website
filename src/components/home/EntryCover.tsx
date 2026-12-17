import { useEffect, useRef, useState } from "react"
import UaLogoStroke from "../UaLogoStroke"

const COVER_EXIT_DURATION_MS = 900
// The logo draws on (0.25–1.8s), then the name follows; Enter appears after.
const ENTRY_REVEAL_DELAY_MS = 2200
const REDUCED_MOTION_REVEAL_DELAY_MS = 1700
const REDUCED_MOTION_EXIT_DURATION_MS = 30

type EntryCoverProps = {
  onEnter: () => void
  onExited: () => void
}

export default function EntryCover({ onEnter, onExited }: EntryCoverProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  const animationFrameRef = useRef<number | null>(null)
  const revealTimerRef = useRef<number | null>(null)
  const exitTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
    document.body.style.overflow = "hidden"
    animationFrameRef.current = window.requestAnimationFrame(() => {
      animationFrameRef.current = window.requestAnimationFrame(() => {
        setIsPlaying(true)
      })
    })
    revealTimerRef.current = window.setTimeout(
      () => setIsReady(true),
      reducedMotion ? REDUCED_MOTION_REVEAL_DELAY_MS : ENTRY_REVEAL_DELAY_MS,
    )

    return () => {
      document.body.style.overflow = previousOverflow
      if (animationFrameRef.current) {
        window.cancelAnimationFrame(animationFrameRef.current)
      }
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current)
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current)
    }
  }, [])

  function handleEnter() {
    if (!isReady || isExiting) return

    onEnter()
    setIsExiting(true)

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
    exitTimerRef.current = window.setTimeout(
      onExited,
      reducedMotion ? REDUCED_MOTION_EXIT_DURATION_MS : COVER_EXIT_DURATION_MS,
    )
  }

  return (
    <section
      className={`entry-cover${isPlaying ? " is-playing" : ""}${
        isReady ? " is-ready" : ""
      }${isExiting ? " is-exiting" : ""}`}
      aria-label="Website introduction"
    >
      <div className="entry-cover-atmosphere" aria-hidden="true">
        <span className="entry-cover-axis entry-cover-axis-horizontal" />
        <span className="entry-cover-axis entry-cover-axis-vertical" />
        <span className="entry-cover-register" />
      </div>

      <div className="entry-cover-frame">
        <div className="entry-cover-identity">
          <p>Umair Akram</p>
          <p className="entry-cover-context">2026 — Islamabad, PK</p>
        </div>

        <div className="entry-cover-title-group">
          <div className="entry-cover-lockup">
            <UaLogoStroke className="entry-cover-logo" />
            <p className="entry-cover-name" aria-hidden="true">
              <span>Umair</span>
              <span>Akram</span>
            </p>
          </div>
          <div className="entry-cover-disciplines">
            <span>Engineering</span>
            <span>Systems</span>
            <span>Ideas</span>
          </div>
        </div>

        <div className="entry-cover-action-row">
          <span className="entry-cover-rule" aria-hidden="true" />
          <button
            type="button"
            className="entry-cover-enter"
            onClick={handleEnter}
            disabled={!isReady || isExiting}
            aria-label="Enter Umair Akram's website"
          >
            <span>Enter</span>
            <span className="entry-cover-enter-arrow" aria-hidden="true">
              →
            </span>
          </button>
        </div>
      </div>
    </section>
  )
}
