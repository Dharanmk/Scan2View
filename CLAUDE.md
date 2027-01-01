# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Scan2View is a public website: upload a file, get a QR code, and anyone who scans it can preview the file in 2D or 3D until it expires (1, 7, or 30 days). It is being built in stages; upload, QR code, basic viewers, download, and delete work end to end. Uploads are rate limited, start as private drafts, and are published after a review step, where images can be resized and compressed. The privacy and terms pages (`/privacy`, `/terms`) are drafts that a lawyer must review before launch. Not built yet: PDF compression. It targets a long-running Node server, not serverless functions, because uploads go up to 25 MB.

## Commands

```bash
npm install         # also generates the Prisma client
npm run db:start    # local PostgreSQL in the background; db:stop stops it
npm run db:migrate  # creates or updates the tables
npm run dev         # needs .env (copy .env.example) and the database
npm run lint
npm run typecheck   # generates Next.js route types, then runs tsc
npm test            # all tests
npx vitest run lib/env.test.ts        # one file
npx vitest run -t "rejects a path"    # by test name
npm run test:pages  # requests /privacy and /terms; run npm run build first
npm run test:integration  # real bucket; skipped unless .env.test.local has TEST_S3_*
npm run build
npm run cleanup     # deletes expired files and drafts; safe to repeat
```

## Architecture notes

- Next.js 16 differs from older versions (for example `proxy.ts` replaces `middleware.ts`, and error boundaries receive `retry`). Read the matching guide in `node_modules/next/dist/docs/` before using a Next.js API.
- `lib/env.ts` is the only place that reads configuration from `process.env`. `instrumentation-node.ts` calls it at startup and exits on bad configuration. It is not evaluated during `next build`.
- Upload flow: `app/api/files/route.ts` caps the body while reading it, validates fields with zod, then checks content in `lib/validation/file-content.ts`. `lib/files/service.ts` owns everything that touches both storage and the database; routes and pages go through it.
- Every upload is a draft first (`lib/files/drafts.ts`): `POST /api/files` creates it, `/process` (images) stores a second copy, `/publish` makes one version public and deletes the other. `/publish` requires an explicit `version`, so an original with location data is never published as a silent fallback; keep it that way.
- `GET /api/files/[id]/process` returns that second copy to the uploader for the Result preview. It needs the draft token, counts as a download, and must never write anything.
- Home page preview (`components/upload/preview-panel.tsx`): shows the chosen file in the public viewers through a `blob:` URL, without uploading it. Always get that URL from `useObjectUrl`, which revokes it. The public page must keep working when a viewer changes for the preview, and the other way round.
- `secondaryStorageKey` tracks that second copy until its bytes are gone. Any code that stores or drops bytes must keep it accurate, or files are left behind that nothing cleans up.
- Default quality is 100 for PNG (lossless; anything lower means at most 256 colors and visible banding) and 90 for JPG and WEBP. This was a deliberate product decision.
- Image processing (`lib/processing/image.ts`) uses sharp. Its `timeout()` does not reliably interrupt encoding, so `IMAGE_LIMITS` is what bounds processing time. Measure again before raising those limits or changing encoder effort.
- Storage: `STORAGE_DRIVER` selects `local` or `s3` (R2 and AWS) behind `StorageAdapter`; both must pass `lib/storage/contract.ts`. Buckets stay private and files are always streamed through the app, never through signed URLs, so deletion and expiry take effect at once. The S3 client turns off the SDK's default CRC32 headers, which R2 does not document. A stream from `get` holds a connection until it is read or cancelled.
- `lib/validation/file-formats.ts` is the single list of accepted formats (extensions, MIME type, preview kind). A new format also needs a check in `file-content.ts`.
- File `status` is `draft`, `active`, or `deleted`. Pages must read through `findAvailableFile`, which never returns drafts; the download route uses `findReadableFile`, which returns a draft only with its token (`x-draft-token` header). Unknown, expired, deleted, and locked files must all look the same to clients, also when deleting with a wrong token. Never return `storageKey` or `deleteTokenHash` to clients.
- Security headers: `next.config.ts` sets the general ones, and `proxy.ts` adds a CSP with a per-request nonce (`lib/security/csp.ts`). The proxy must not match `/api/`, because it would cut upload bodies off at 10 MB. `connect-src` needs `data:` and `blob:` for textures and buffers inside glTF files. Inline scripts and `style` attributes in server HTML are blocked. After changing a viewer or the CSP, test every file type in a browser.
- Viewers: images and PDFs share `zoom.ts` and `ZoomControls`; 3D goes through `model-scene.ts`, which draws only on change. `ImageViewer` is server-rendered, so it must not have a `style` prop on first render (the CSP blocks it). Viewers report errors through `onFailure`; `FilePreview` picks the message, and `SharedFile` hides the download button when the server answered 429. PDF decoders, character maps, and fonts are served from `public/pdfjs/`, which `npm install` fills and git ignores.
- `GET /api/files/[id]` always sends an attachment with a sandbox CSP. Viewers load that same URL through `<img>` or fetch, so uploaded SVG scripts never run.
- The privacy page describes what the code stores, counts, and deletes. Update it when any of that changes, and keep its draft banner until the legal review.
- Rate limiting: `lib/rate-limit/` limits uploads, image processing, and downloads (previews included) per client IP in fixed windows behind the `RateLimitStore` interface. The in-memory store only works for a single server process. The IP comes only from `TRUSTED_CLIENT_IP_HEADER`; Next.js route handlers cannot see the socket address, and `X-Forwarded-For` is refused because visitors can forge it.
- Tests that need a database use `lib/testing/test-app.ts`, which starts an in-memory PostgreSQL (PGlite) from the real migrations. PGlite runs one query at a time, so it cannot prove behavior under true parallel load.
- Prisma stays on 7.x: the client and PostgreSQL adapter have no 8.x release matching the CLI. The client is generated into `lib/generated/` (gitignored). After changing `prisma/schema.prisma`, run `npx prisma migrate dev --name <change>`.
- Theme: an explicit choice is stored in a `theme` cookie and rendered by the root layout as `data-theme`; without a cookie, CSS follows the system preference. Reading the cookie makes every page dynamic, which the CSP nonces also require.
- Colors are CSS variables in `app/globals.css`, exposed as Tailwind tokens (`bg-surface`, `text-muted`). The dark palette appears twice there; keep both copies in sync. `lib/theme/contrast.test.ts` checks that, and WCAG AA contrast for every pair; add new pairs to it. `border` is decorative and too faint for form controls, which `control` is meant for.
- Home page background (`components/background/`): a static cloud in the server HTML, replaced by a three.js animation only where `shouldAnimate` allows it. Text directly on it must have `data-over-background` (the footer is included), because the shader limits the cloud to `--scene-limit` there. Keep normal blending: additive blending would break that limit. It pauses in hidden tabs and must not run on phones or with reduced motion. `motion-state.ts` connects it to the pause button in the header, which appears only while the animation is available; a pause is remembered in the `background` cookie. While paused, the same frame is drawn again when the text or colors change, so the limit follows the text.

## Working rules

- Ask before adding dependencies beyond those already approved.
- Ask before running commands that delete files or modify git history.
- Do not commit or push; the user reviews and commits.
- UI: Lucide icons only, no emoji, gradients, or glass effects. The glow behind the home page cloud is the only exception. Use the accent color only for primary buttons, focus rings, and active states.
