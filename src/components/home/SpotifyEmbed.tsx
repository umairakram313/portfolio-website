import { useEffect, useRef, useState } from "react"

const IFRAME_API_SRC = "https://open.spotify.com/embed/iframe-api/v1"

type SpotifyController = {
  addListener: (
    event: "playback_update" | "ready",
    callback: (event: { data: { isPaused: boolean } }) => void,
  ) => void
  destroy: () => void
}

type SpotifyIFrameAPI = {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number },
    callback: (controller: SpotifyController) => void,
  ) => void
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void
  }
}

let apiPromise: Promise<SpotifyIFrameAPI> | null = null

/** Loads Spotify's iFrame API once for the whole page. */
function loadSpotifyApi() {
  if (apiPromise) return apiPromise
  apiPromise = new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve
    const script = document.createElement("script")
    script.src = IFRAME_API_SRC
    script.async = true
    script.onerror = () => {
      apiPromise = null
      reject(new Error("Spotify embed failed to load"))
    }
    document.body.appendChild(script)
  })
  return apiPromise
}

/** Turns a playlist share link (or a spotify: URI) into a spotify: URI. */
export function toSpotifyUri(link: string) {
  const trimmed = link.trim()
  if (trimmed.startsWith("spotify:")) return trimmed
  const match = trimmed.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|track|album)\/([A-Za-z0-9]+)/,
  )
  return match ? `spotify:${match[1]}:${match[2]}` : null
}

type SpotifyEmbedProps = {
  uri: string
  title: string
  onPlayingChange: (playing: boolean) => void
}

export default function SpotifyEmbed({
  uri,
  title,
  onPlayingChange,
}: SpotifyEmbedProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const onPlayingChangeRef = useRef(onPlayingChange)
  const [failed, setFailed] = useState(false)
  onPlayingChangeRef.current = onPlayingChange

  useEffect(() => {
    let controller: SpotifyController | null = null
    let cancelled = false

    loadSpotifyApi()
      .then((api) => {
        if (cancelled || !hostRef.current) return
        // Spotify replaces the element it is given, so hand it a child node.
        const target = document.createElement("div")
        hostRef.current.replaceChildren(target)
        api.createController(
          target,
          { uri, width: "100%", height: 152 },
          (created) => {
            if (cancelled) {
              created.destroy()
              return
            }
            controller = created
            created.addListener("playback_update", (event) => {
              onPlayingChangeRef.current(!event.data.isPaused)
            })
          },
        )
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      onPlayingChangeRef.current(false)
      controller?.destroy()
    }
  }, [uri])

  const [, kind, id] = uri.split(":")
  const openUrl = `https://open.spotify.com/${kind}/${id}`

  if (failed) {
    return (
      <a
        className="current-signal-listen-link"
        href={openUrl}
        target="_blank"
        rel="noreferrer"
      >
        Open in Spotify <span aria-hidden="true">↗</span>
      </a>
    )
  }

  return (
    <div
      ref={hostRef}
      className="current-signal-spotify"
      aria-label={title}
      data-audio-control
    />
  )
}
