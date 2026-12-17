import { get, list, type ListBlobResultBlob } from "@vercel/blob"

/**
 * GET /api/soundtrack
 *
 * Vercel serverless function behind the site's background music. The song
 * lives in the project's Vercel Blob store (Vercel → Storage → the Blob
 * store → Browser → Upload). Policy when the store holds more than one audio
 * file: the most recently uploaded one plays. Returns { url } for the page.
 *
 * Public stores hand back the file's own URL. Private stores can't be read
 * by browsers, so the file is streamed through GET /api/soundtrack?play=<path>.
 *
 * Needs the Blob store connected to this project (Vercel adds
 * BLOB_READ_WRITE_TOKEN itself). Answers are cached on Vercel's CDN for 15
 * seconds, so a newly uploaded song plays within about a minute.
 */

const AUDIO_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|webm|flac)$/i
const MAX_PAGES = 10

function json(body: unknown, status: number, cacheSeconds = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // Only a found song is cached; errors are never cached so a fix or a
      // new upload shows up on the next page load.
      "Cache-Control":
        cacheSeconds > 0
          ? `public, max-age=0, s-maxage=${cacheSeconds}, stale-while-revalidate=60`
          : "no-store",
    },
  })
}

async function findLatestAudio() {
  let latest: ListBlobResultBlob | null = null
  let cursor: string | undefined

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await list({ cursor, limit: 1000 })
    for (const blob of result.blobs) {
      if (!AUDIO_FILE.test(blob.pathname)) continue
      if (!latest || new Date(blob.uploadedAt) > new Date(latest.uploadedAt)) {
        latest = blob
      }
    }
    if (!result.hasMore || !result.cursor) break
    cursor = result.cursor
  }

  return latest
}

function isPrivate(blob: ListBlobResultBlob) {
  return new URL(blob.url).hostname.includes(".private.")
}

/** Streams a file from a private store, passing range requests through. */
async function streamPrivate(pathname: string, request: Request) {
  const latest = await findLatestAudio()
  // Only the current soundtrack can be streamed, not any file in the store.
  if (!latest || latest.pathname !== pathname) {
    return json({ error: "Not the current soundtrack" }, 404)
  }

  const range = request.headers.get("range")
  const result = await get(pathname, {
    access: "private",
    ...(range ? { headers: { range } } : {}),
  })
  if (!result) return json({ error: "Soundtrack not found" }, 404)

  const headers = new Headers({ "Cache-Control": "private, max-age=300" })
  for (const name of ["content-type", "content-length", "content-range", "accept-ranges", "etag"]) {
    const value = result.headers.get(name)
    if (value) headers.set(name, value)
  }
  return new Response(result.stream, {
    status: result.headers.get("content-range") ? 206 : 200,
    headers,
  })
}

export async function GET(request: Request) {
  try {
    const play = new URL(request.url).searchParams.get("play")
    if (play) return await streamPrivate(play, request)

    const latest = await findLatestAudio()
    if (!latest) return json({ error: "No audio file in the Blob store" }, 404)

    const url = isPrivate(latest)
      ? `/api/soundtrack?play=${encodeURIComponent(latest.pathname)}`
      : latest.url
    return json({ url, name: latest.pathname }, 200, 15)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error"
    return json({ error: message }, 500)
  }
}
