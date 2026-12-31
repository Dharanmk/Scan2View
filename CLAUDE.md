# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Scan2View is a public website: upload a file, get a QR code, and anyone who scans it can preview the file in 2D or 3D until it expires (1, 7, or 30 days). It is being built in stages; upload, QR code, basic viewers, download, and delete work end to end. Not built yet: rate limiting, site-wide security headers and CSP nonces, the S3 storage driver, PostgreSQL, cleanup, legal pages, and the full viewer controls. It targets a long-running Node server, not serverless functions, because uploads go up to 25 MB.

## Commands

```bash
npm install         # also generates the Prisma client
npm run db:migrate  # creates or updates the database
npm run dev         # needs .env (copy .env.example)
npm run lint
npm run typecheck   # generates Next.js route types, then runs tsc
npm test            # all tests
npx vitest run lib/env.test.ts        # one file
npx vitest run -t "rejects a path"    # by test name
npm run build
```

## Architecture notes

- Next.js 16 differs from older versions (for example `proxy.ts` replaces `middleware.ts`, and error boundaries receive `retry`). Read the matching guide in `node_modules/next/dist/docs/` before using a Next.js API.
- `lib/env.ts` is the only place that reads configuration from `process.env`. `instrumentation-node.ts` calls it at startup and exits on bad configuration. It is not evaluated during `next build`.
- Upload flow: `app/api/files/route.ts` caps the body while reading it, validates fields with zod, then checks content in `lib/validation/file-content.ts`. `lib/files/service.ts` owns everything that touches both storage and the database; routes and pages go through it.
- `lib/validation/file-formats.ts` is the single list of accepted formats (extensions, MIME type, preview kind). A new format also needs a check in `file-content.ts`.
- Reads must use `findAvailableFile`, which treats unknown, expired, and deleted files the same. Never return `storageKey` or `deleteTokenHash` to clients.
- `GET /api/files/[id]` always sends an attachment with a sandbox CSP. Viewers load that same URL through `<img>` or fetch, so uploaded SVG scripts never run.
- Prisma stays on 7.x: the client and SQLite adapter have no 8.x release matching the CLI. The client is generated into `lib/generated/` (gitignored). After changing `prisma/schema.prisma`, run `npx prisma migrate dev --name <change>`.
- Theme: an explicit choice is stored in a `theme` cookie and rendered by the root layout as `data-theme`; without a cookie, CSS follows the system preference. Reading the cookie makes every page dynamic, which the planned CSP nonces also require.
- Colors are CSS variables in `app/globals.css`, exposed as Tailwind tokens (`bg-surface`, `text-muted`). The dark palette appears twice there; keep both copies in sync.

## Working rules

- Ask before adding dependencies beyond those already approved.
- Ask before running commands that delete files or modify git history.
- Do not commit or push; the user reviews and commits.
- UI: Lucide icons only, no emoji, gradients, or glass effects. Use the accent color only for primary buttons, focus rings, and active states.
