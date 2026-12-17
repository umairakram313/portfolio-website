import { useEffect, useRef, useState } from "react"

const IFRAME_API_SRC = "https://open.spotify.com/embed/iframe-api/v1"
const NOW_LISTENING_ENDPOINT = "/api/now-listening"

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

/** The song picked from the playlist by /api/now-listening. */
type NowListening = {
  uri: string
  name: string
  artists: string[]
  image: string | null
  url: string | null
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

/** Waits between lookup attempts; cut short if the component unmounts. */
const RETRY_DELAYS_MS = [1000, 3000]

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms)
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer)
      reject(new DOMException("Aborted", "AbortError"))
    })
  })
}

class EmptyPlaylistError extends Error {}

/**
 * Asks our serverless function which song in the playlist to feature.
 * A failed lookup (Spotify slow or briefly down) is retried twice before the
 * fallback card shows; an empty playlist shows the fallback straight away.
 */
async function fetchNowListening(playlistId: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(
        `${NOW_LISTENING_ENDPOINT}?playlist=${encodeURIComponent(playlistId)}`,
        { signal, cache: "no-store" },
      )
      const isJson = res.headers.get("content-type")?.includes("application/json")
      if (res.status === 404 && isJson) throw new EmptyPlaylistError("Playlist is empty")
      if (!res.ok || !isJson) throw new Error(`Now listening lookup failed (${res.status})`)
      const data = (await res.json()) as Partial<NowListening>
      if (!data.uri) throw new Error("Now listening lookup returned no song")
      return data as NowListening
    } catch (error) {
      const retryable =
        !signal.aborted &&
        !(error instanceof EmptyPlaylistError) &&
        attempt < RETRY_DELAYS_MS.length
      if (!retryable) throw error
      await wait(RETRY_DELAYS_MS[attempt], signal)
    }
  }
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

function toOpenUrl(uri: string) {
  const [, kind, id] = uri.split(":")
  return `https://open.spotify.com/${kind}/${id}`
}

type SpotifyEmbedProps = {
  /** A playlist (or track/album) spotify: URI. */
  uri: string
  title: string
  /** Shown in the orange fallback card if Spotify can't be reached. */
  fallbackName: string
  fallbackArtist: string
  onPlayingChange: (playing: boolean) => void
}

export default function SpotifyEmbed({
  uri,
  title,
  fallbackName,
  fallbackArtist,
  onPlayingChange,
}: SpotifyEmbedProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const onPlayingChangeRef = useRef(onPlayingChange)
  const [failed, setFailed] = useState(false)
  const [song, setSong] = useState<NowListening | null>(null)
  onPlayingChangeRef.current = onPlayingChange

  useEffect(() => {
    let controller: SpotifyController | null = null
    let cancelled = false
    const abort = new AbortController()
    setFailed(false)
    setSong(null)

    async function mount() {
      const [, kind, id] = uri.split(":")

      // A playlist is resolved to one song so the player shows that song's
      // own artwork and colours. A track or album link is embedded as is.
      let embedUri = uri
      if (kind === "playlist") {
        const picked = await fetchNowListening(id, abort.signal)
        if (cancelled) return
        setSong(picked)
        embedUri = picked.uri
      }

      const api = await loadSpotifyApi()
      if (cancelled || !hostRef.current) return
      // Spotify replaces the element it is given, so hand it a child node.
      const target = document.createElement("div")
      hostRef.current.replaceChildren(target)
      api.createController(
        target,
        { uri: embedUri, width: "100%", height: 80 },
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
    }

    mount().catch(() => {
      if (!cancelled) setFailed(true)
    })

    return () => {
      cancelled = true
      abort.abort()
      onPlayingChangeRef.current(false)
      controller?.destroy()
    }
  }, [uri])

  if (failed) {
    const name = song?.name || fallbackName
    const artist = song?.artists.join(", ") || fallbackArtist
    return (
      <a
        className="spotify-fallback"
        href={song?.url ?? toOpenUrl(uri)}
        target="_blank"
        rel="noreferrer"
        aria-label={`${name} by ${artist}. Open in Spotify`}
      >
        {song?.image ? (
          <img className="spotify-fallback-art" src={song.image} alt="" />
        ) : (
          <span className="spotify-fallback-art" aria-hidden="true" />
        )}
        <span className="spotify-fallback-text">
          <span className="spotify-fallback-name">{name}</span>
          <span className="spotify-fallback-artist">{artist}</span>
        </span>
        <span className="spotify-fallback-open" aria-hidden="true">
          Open in Spotify ↗
        </span>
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
