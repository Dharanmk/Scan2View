# Scan2View

Upload a file, get a QR code, and let anyone who scans it preview the file in 2D or 3D until it expires.

- **Preview:** PDF, PNG, JPG, WEBP, SVG, STL, OBJ, GLB, and GLTF
- **Download only:** STEP, 3MF, and DXF
- **Limits:** 25 MB per file, available for 1, 7, or 30 days
- **Images:** PNG, JPG, and WEBP can be resized and compressed, and their metadata is removed unless the uploader turns that off
- **Private drafts:** an upload is public only after the uploader confirms it. Unconfirmed drafts expire after one hour.

## Requirements

- Node.js 22.18 or newer
- Docker is not needed. The local PostgreSQL database runs through Prisma.

## Setup

1. Install the packages:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local`.
3. Start the local database. The command prints its address:
   ```bash
   npm run db:start
   ```
4. In `.env.local`, set `DATABASE_URL` to that address.
5. Create the tables, then start the site:
   ```bash
   npm run db:migrate
   npm run dev
   ```

After restarting your computer, run `npm run db:start` again. The data is kept.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Creates the production build |
| `npm start` | Runs the production build |
| `npm run db:start` | Starts the local database in the background |
| `npm run db:stop` | Stops the local database |
| `npm run db:migrate` | Creates or updates the database tables |
| `npm run cleanup` | Deletes expired files and drafts |
| `npm run lint` | Checks code style and common mistakes |
| `npm run typecheck` | Checks TypeScript types |
| `npm test` | Runs the unit tests |
| `npm run test:pages` | Checks pages of the production build |
| `npm run test:integration` | Runs the storage tests against a real test bucket |

## Environment variables

`.env.example` explains each one in detail. Never commit a file that contains real values. The server does not start when a required value is missing or not valid.

| Variable | Required | Secret | Purpose |
|---|---|---|---|
| **Site** | | | |
| `APP_URL` | Yes | No | Public address of the site. QR codes point here, so changing it breaks printed codes. |
| **Database** | | | |
| `DATABASE_URL` | Yes | **Yes** | PostgreSQL address, including the password |
| **Storage** | | | |
| `STORAGE_DRIVER` | No | No | `local` (default) or `s3` |
| `STORAGE_LOCAL_DIR` | No | No | Folder for files with the `local` driver |
| `S3_BUCKET` | With `s3` | No | Name of the private bucket |
| `S3_REGION` | With `s3` | No | Region of the bucket |
| `S3_ENDPOINT` | Cloudflare R2 only | No | Storage address. Leave empty for AWS. |
| `S3_ACCESS_KEY_ID` | With `s3` | **Yes** | Storage key name |
| `S3_SECRET_ACCESS_KEY` | With `s3` | **Yes** | Storage key |
| **Upload and download limits** | | | |
| `UPLOAD_RATE_LIMIT_MAX` | No | No | Uploads allowed per visitor in each window |
| `UPLOAD_RATE_LIMIT_WINDOW_SECONDS` | No | No | Length of the upload window |
| `DOWNLOAD_RATE_LIMIT_MAX` | No | No | Downloads and previews allowed per visitor in each window |
| `DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS` | No | No | Length of the download window |
| `TRUSTED_CLIENT_IP_HEADER` | In production | No | Header in which your host sends the visitor's IP address. Without it, all visitors share the same limits. |
| **Cleanup** | | | |
| `CLEANUP_TOKEN` | No | **Yes** | Protects the cleanup route. The route is off when this is empty. |

## Tests

`npm test` needs no database, accounts, or settings. Database tests use an in-memory PostgreSQL.

`npm run test:pages` starts the production build and requests its pages, so run `npm run build` first.

`npm run test:integration` uploads to and deletes from a real bucket. It skips every test unless `.env.test.local` contains these variables, which work like the ones above:

- `TEST_S3_BUCKET`, which **must end in `-test`** and must not be the bucket the site uses
- `TEST_S3_REGION`
- `TEST_S3_ENDPOINT` (Cloudflare R2 only)
- `TEST_S3_ACCESS_KEY_ID` (secret)
- `TEST_S3_SECRET_ACCESS_KEY` (secret)

Use a key that has access to the test bucket only.

## Cleanup

Expired files can no longer be opened, but they stay in storage until cleanup runs. Nothing runs it automatically yet, so schedule one of these:

- the command `npm run cleanup`
- a `POST` request to `/api/cleanup` with the header `Authorization: Bearer <CLEANUP_TOKEN>`

Both are safe to repeat. A file that could not be deleted is tried again on the next run.

## Not yet ready for public launch

- Production hosting, including scheduled cleanup
- A permanent domain
- HTTPS-only access (HSTS), once the domain is final
- A shared rate-limit store. The current one works for a single server and resets when it restarts.
- A privacy review, including a lawyer's review of the draft privacy and terms pages
