/**
 * GET /api/now-listening?playlist=<playlist id>
 *
 * Vercel serverless function. Looks up a public Spotify playlist and returns
 * the song to feature on the site. Policy when the playlist holds more than
 * one song: the most recently added one wins (ties go to the later position).
 *
 * Needs SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Vercel's environment
 * variables. Responses are cached on Vercel's CDN for 15 seconds, so a song
 * change in Spotify shows up on the site within about a minute.
 */

type SpotifyImage = { url: string; width: number | null }

type SpotifyPlayable = {
  type?: string
  uri?: string
  name?: string
  is_local?: boolean
  artists?: { name: string }[]
  album?: { images?: SpotifyImage[] }
  show?: { name: string; images?: SpotifyImage[] }
  images?: SpotifyImage[]
  external_urls?: { spotify?: string }
}

type PlaylistEntry = {
  added_at?: string | null
  item?: SpotifyPlayable | null
  track?: SpotifyPlayable | null
}

type PlaylistPage = { items?: PlaylistEntry[]; next?: string | null }

const MAX_PAGES = 10

let cachedToken: { value: string; expiresAt: number } | null = null

async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value
  }
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) throw new HttpError(500, "Spotify keys are not configured")

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  })
  if (!res.ok) throw new HttpError(502, `Spotify token request failed (${res.status})`)
  const data = (await res.json()) as { access_token: string; expires_in: number }
  cachedToken = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }
  return cachedToken.value
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

async function spotifyGet(url: string, token: string) {
  return fetch(url, { headers: { Authorization: `Bearer ${token}` } })
}

/** Reads every entry of the playlist (newer `/items` endpoint, then `/tracks`). */
async function getPlaylistEntries(playlistId: string, token: string) {
  const base = `https://api.spotify.com/v1/playlists/${playlistId}`
  let lastStatus = 0

  for (const path of ["items", "tracks"]) {
    let url: string | null = `${base}/${path}?limit=50`
    const entries: PlaylistEntry[] = []
    let ok = true

    for (let page = 0; url && page < MAX_PAGES; page++) {
      const res = await spotifyGet(url, token)
      if (!res.ok) {
        lastStatus = res.status
        ok = false
        break
      }
      const data = (await res.json()) as PlaylistPage
      entries.push(...(data.items ?? []))
      url = data.next ?? null
    }

    if (ok) return entries
  }

  throw new HttpError(
    lastStatus === 404 ? 404 : 502,
    `Spotify playlist request failed (${lastStatus})`,
  )
}

function pickMostRecent(entries: PlaylistEntry[]) {
  let best: { playable: SpotifyPlayable; time: number } | null = null
  for (const entry of entries) {
    const playable = entry.item ?? entry.track
    if (!playable?.uri || playable.is_local) continue
    const time = entry.added_at ? Date.parse(entry.added_at) || 0 : 0
    if (!best || time >= best.time) best = { playable, time }
  }
  return best?.playable ?? null
}

/** Picks a ~300px image: big enough to look sharp, small enough to load fast. */
function pickImage(images: SpotifyImage[] | undefined) {
  if (!images?.length) return null
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
  return (sorted.find((image) => (image.width ?? 0) >= 250) ?? sorted[sorted.length - 1]).url
}

/**
 * Only a found song is cached. Errors (an empty playlist, Spotify down) are
 * never cached, so adding a song to an empty playlist shows up on the next
 * page load instead of the "empty" answer lingering on Vercel's CDN.
 */
function json(body: unknown, status: number, cacheSeconds = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // Browsers always ask again; Vercel's CDN reuses a song briefly so
      // visits don't each hit Spotify, and serves the old one at most once
      // more while it fetches the new one in the background.
      "Cache-Control":
        cacheSeconds > 0
          ? `public, max-age=0, s-maxage=${cacheSeconds}, stale-while-revalidate=60`
          : "no-store",
    },
  })
}

export async function GET(request: Request) {
  const playlistId = new URL(request.url).searchParams.get("playlist") ?? ""
  if (!/^[A-Za-z0-9]{10,40}$/.test(playlistId)) {
    return json({ error: "A valid playlist id is required" }, 400)
  }

  try {
    let entries: PlaylistEntry[]
    try {
      entries = await getPlaylistEntries(playlistId, await getAccessToken())
    } catch (error) {
      // Spotify refused (token rejected, rate limit, brief outage): get a
      // fresh token and try once more.
      if (!(error instanceof HttpError) || error.status !== 502) throw error
      cachedToken = null
      entries = await getPlaylistEntries(playlistId, await getAccessToken())
    }

    const playable = pickMostRecent(entries)
    if (!playable?.uri) {
      lastGoodSong.delete(playlistId)
      return json({ error: "The playlist is empty" }, 404)
    }

    const isEpisode = playable.type === "episode"
    const song = {
      uri: playable.uri,
      name: playable.name ?? "",
      artists: isEpisode
        ? [playable.show?.name ?? ""].filter(Boolean)
        : (playable.artists ?? []).map((artist) => artist.name),
      image: pickImage(isEpisode ? (playable.images ?? playable.show?.images) : playable.album?.images),
      url: playable.external_urls?.spotify ?? null,
    }
    lastGoodSong.set(playlistId, song)
    return json(song, 200, 15)
  } catch (error) {
    // Spotify hiccup: keep showing the last song we found rather than the
    // fallback card. Not cached, so the next visit asks Spotify again.
    const remembered = lastGoodSong.get(playlistId)
    if (remembered) return json(remembered, 200)

    const status = error instanceof HttpError ? error.status : 500
    const message = error instanceof Error ? error.message : "Unknown error"
    return json({ error: message }, status)
  }
}

/** Last song found per playlist, kept while this server instance is warm. */
const lastGoodSong = new Map<string, unknown>()
