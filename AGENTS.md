# Umair Akram — portfolio website

Single-page personal site. React 19 + TypeScript, built with Vite, styled with
Tailwind CSS v4 plus hand-written CSS. Deployed on Vercel: every push to `main`
on GitHub triggers a rebuild of the live site; other branches get preview URLs.

## Where things live

- `src/content.ts` — almost all site text: projects, thoughts, experience,
  "Currently" items, signature line, contact links. Edit here first.
- `src/App.tsx` — order of the page sections.
- `src/components/home/` — one component per section.
- `src/components/home/SpotifyEmbed.tsx` — the "Listening" Spotify player
  (set `spotifyPlaylistUrl` in `content.ts`).
- `api/now-listening.ts` — Vercel function that picks the song to show from
  that playlist (most recently added). Needs `SPOTIFY_CLIENT_ID` and
  `SPOTIFY_CLIENT_SECRET` in Vercel's environment variables.
- `src/hooks/useBackgroundAudio.ts` — looping site soundtrack and sound toggle.
  The song is not in the repo: it is the most recently uploaded audio file in
  the project's Vercel Blob store (Vercel → Storage), served by
  `api/soundtrack.ts`. To change it, upload a new file there.
- `src/index.css` — global styles, theme colours, fonts, section layouts.
- `public/` — images and audio served as-is (`/images/...`, `/audio/...`).
- `index.html` — page title, description and link-preview tags.

## Commands (pnpm, Node 22)

- `pnpm install` — install dependencies
- `pnpm dev` — local dev server with hot reload
- `pnpm typecheck` — TypeScript check
- `pnpm build` — production build into `dist/` (git-ignored; Vercel builds its own)

## Notes

- Images and audio are stored with Git LFS (see `.gitattributes`); Vercel's
  Git LFS setting must stay on or images break.
- Use double quotes for strings containing apostrophes.
- Export components as default exports.
