# Open Drive

A self-hosted file drive for one person. Upload PDFs, videos, images and anything else to **your own Cloudflare R2 bucket**, keep every file private until you choose to share it, and send a short link like `https://files.yourdomain.com/k3x9QaBc` that opens a clean viewer. You can see who opened each shared file, and how much of the R2 free plan you have used this month.

You run it yourself: your bucket, your database, your domain. Nothing goes through a third-party file service.

![Open Drive landing page](docs/landing-light.png)

## Use it with your agent

Open Drive comes with an [MCP server](mcp/) so Claude Code, Codex, Cursor or OpenCode can run your drive for you:

> "Upload ~/Downloads/resume.pdf and share it" · "Which file got the most views this week?" · "Delete old-resume.pdf"

Your agent can upload, share, rename and delete files, and read analytics and usage. Before deleting, renaming, changing a link or making a file private, it asks you first. Connect it from **Agents** in the app, or click **Onboard your agent** on the landing page and let the agent set up the whole drive for you. See [Connect your agent](#connect-your-agent-mcp).

## What it does

- **Upload anything.** Drag files anywhere on the page. Files go from the browser straight into R2 through presigned URLs, so large files never pass through your server. Files over 100 MB upload in parallel parts, and R2 objects can be up to about 5 TB.
- **Private by default.** Every upload starts private. A public link to a private file returns "not found", so nobody can tell it exists.
- **Share with one switch.** Make a file public and an 8-character link is copied. The link opens a viewer page: a PDF reader, a video player with seeking, images and audio, plus a download button.
- **Take a link back.** Make the file private again, or create a new link so the old one stops working at once.
- **Per-file analytics.** For each file you can see views and unique visitors per day, downloads, where visitors came from (WhatsApp, LinkedIn, X, email, direct and more), devices, browsers, operating systems, countries and recent activity. Bots, link previews and your own visits are not counted. Visitor IPs are never stored, only a salted hash.
- **Free-plan usage.** The Usage page shows storage and this month's uploads and views against the R2 free plan, with a bill estimate if you go over.
- **Your account.** You sign in with email and password. Passwords are hashed with scrypt, and sessions are signed tokens in an httpOnly cookie. Changing your password signs out every other device.
- **Let your agent run it.** Connect Claude Code, Codex, Cursor or OpenCode through MCP. Your agent can list, upload, share, rename and delete files, and read analytics and usage. It asks you before deleting, renaming, changing a link or making a file private.
- **Rename, new link, delete.** Deleting a file removes the object from R2 and frees the storage.
- **Light and dark themes**, a landing page, and a mobile layout.

## How it works

```
Browser ──► Node server (Express + TypeScript) ──► Postgres (files, users, analytics)
   │              │
   │              └─ signs short-lived R2 URLs
   └──────────────► Cloudflare R2 (file bytes go here directly)
```

- `server/` is the API (Express, TypeScript, Knex) in layers: routes → controllers → services → models.
- `web/` is the React + Vite app: landing page, drive, usage, account, analytics and the public viewer. In production the server serves its build, so you deploy one Node process.
- Postgres holds file details, users and analytics events. A free [Neon](https://neon.tech) database works.
- R2 holds the files. Egress (downloads) is free on R2.

## Self-hosting

### What you need

- Node.js 22.9 or newer, npm and git
- A Postgres database: [Neon](https://neon.tech) free tier works
- A Cloudflare account with [R2](https://developers.cloudflare.com/r2/) enabled (the free plan covers 10 GB of storage)
- Optional: a domain on Cloudflare, for a link like `files.yourdomain.com`

### 1. Clone and install

```sh
git clone https://github.com/Shobhnik13/open-drive.git
cd open-drive
npm install
cp .env.example .env
```

### 2. Create the R2 bucket and keys

1. In the Cloudflare dashboard, open **R2 Object Storage** → **Create bucket**.
2. Open **R2** → **Manage API tokens** → **Create API token**. Choose **Admin Read & Write**. This permission is needed once, to let browsers upload to the bucket (CORS).
3. Copy the **Account ID**, **Access Key ID** and **Secret Access Key**. The secret is shown only once.

### 3. Fill in `.env`

| Variable               | What it is                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`         | Postgres connection string. Keep `?sslmode=require` for Neon.                                         |
| `ADMIN_EMAIL`          | Email for your account. The account is created on first start.                                        |
| `ADMIN_PASSWORD`       | Password for your account, at least 8 characters. You can change it in the app later.                 |
| `JWT_SECRET`           | Random secret that signs sign-in tokens: `openssl rand -hex 32`                                       |
| `R2_ACCOUNT_ID`        | Cloudflare account ID                                                                                 |
| `R2_ACCESS_KEY_ID`     | R2 access key ID                                                                                      |
| `R2_SECRET_ACCESS_KEY` | R2 secret access key                                                                                  |
| `R2_BUCKET`            | Bucket name                                                                                           |
| `CORS_ORIGINS`         | Origins allowed to upload, comma separated, e.g. `http://localhost:5173,https://files.yourdomain.com` |
| `CF_API_TOKEN`         | Optional. A Cloudflare API token with **Account Analytics: Read**, to show R2 operation counts.       |
| `PORT`                 | Server port, `3000` by default                                                                        |

`.env` is git-ignored. Never commit it.

### 4. Set up the database and bucket

```sh
npm run db:init    # creates the tables; safe to run again
npm run r2:cors    # lets browsers upload to your bucket from CORS_ORIGINS
```

### 5. Run it

```sh
npm run dev        # web on http://localhost:5173, API on http://localhost:3000
```

Open http://localhost:5173/login and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. You land on the drive at `/app`. On first start the server creates that account. After that, change the email and password from **Account** in the app; the `.env` values are only used when there are no users yet.

### Deploy

Open Drive is one Node process plus a static build:

```sh
npm run build
NODE_ENV=production npm start   # serves the API and the web app on $PORT
```

Any Node host works: Render, Railway, Fly.io, a VPS with pm2 or systemd. Then:

1. Set the same environment variables on the host.
2. Point your domain (e.g. `files.yourdomain.com`) at the server. If the domain is proxied through Cloudflare, visitor countries appear in analytics automatically.
3. Add `https://files.yourdomain.com` to `CORS_ORIGINS` and run `npm run r2:cors` again.
4. Serve over HTTPS. In production the sign-in cookie is `Secure`.

### Connect your agent (MCP)

Open Drive ships an MCP server in `mcp/`, so coding agents can work with your drive.

1. In the app, open **Agents**, pick your agent, name the key and choose **Full access** or **Read only**.
2. Copy the setup line it shows and run it (or paste it into your agent's MCP config). The key is shown only once and stored hashed.
3. The page shows **Connected** as soon as the agent makes its first call. Revoke a key there at any time.

You can also create a key on the server: `npm run agent:key -- --name "Claude Code" [--scope read]`.

Tools: `list_files`, `get_file`, `upload_file` (local path or URL), `rename_file`, `share_file`, `unshare_file`, `new_share_link`, `delete_file`, `get_file_analytics`, `get_usage`.

Agent keys can't change your password or email, or manage keys. Read-only keys can't change anything. Risky tools (delete, rename, new link, make private) need your confirmation: agents that support MCP elicitation show you a yes/no prompt; others get a one-time confirmation token they may only use after asking you.

### Let a coding agent set it up

The landing page has an **Onboard your agent** button with a ready prompt for Claude Code, Codex, Cursor or OpenCode. The agent clones the repo, asks you for each key, sets up the database and bucket, starts the app, connects itself through MCP, and then asks what you want next.

## Using it

- **Upload:** press Upload or drop files anywhere on the Uploads page.
- **Share:** flip a file's switch to public. The link is copied for you.
- **Track a link:** add `?s=` to tell where a link was posted, e.g. `files.yourdomain.com/k3x9QaBc?s=linkedin`. Apps like WhatsApp often hide where a visit came from, so this keeps your sources accurate.
- **Analytics:** click a file's view count, or choose **Analytics** in its menu.
- **Embed or direct download:** `/api/public/<id>/raw` redirects to the file; add `?download=1` to download it.

## API

All responses use `{code, error, message, data}`. Every `/api` route needs a sign-in token (cookie or `Authorization: Bearer <token>`) or an agent key (`Authorization: Bearer od_live_…`), except the ones marked public.

| Method | Path                        | Notes                                                                                                                              |
| ------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auths/login`          | public. `{email, password}`. Returns a token and sets the cookie. 10 tries per 15 minutes.                                         |
| POST   | `/api/auths/logout`         | public                                                                                                                             |
| GET    | `/api/auths`                | the signed-in user                                                                                                                 |
| GET    | `/api/users/:id`            | your own profile                                                                                                                   |
| PUT    | `/api/users/:id`            | `{current_password, new_password?, email?}`. A new password signs out other devices.                                               |
| POST   | `/api/files`                | `{name, mime_type, size_bytes}`. Returns the file and its presigned upload URL(s).                                                 |
| GET    | `/api/files`                | your files. `?status=&visibility=`                                                                                                 |
| GET    | `/api/files/:id`            | one file, with short-lived view and download URLs                                                                                  |
| PUT    | `/api/files/:id`            | `{status: 'ready', parts?}` finishes an upload. Also `{name}`, `{visibility}`, `{rotate_share_id: true}`, `{active: 0}` to delete. |
| GET    | `/api/files/:id/analytics`  | `?days=7\|30\|90`. Totals, daily series and breakdowns.                                                                            |
| POST   | `/api/api-keys`             | `{name, scope: 'full'\|'read'}`. Returns the key once. Sign-in only.                                                               |
| GET    | `/api/api-keys`             | your agent keys. Sign-in only.                                                                                                     |
| PUT    | `/api/api-keys/:id`         | `{active: 0}` revokes, `{name}` renames. Sign-in only.                                                                             |
| GET    | `/api/usage`                | this month's R2 usage against the free plan                                                                                        |
| GET    | `/api/public/:share_id`     | public. A public file and its viewer URLs; records a view.                                                                         |
| GET    | `/api/public/:share_id/raw` | public. Redirects to the file; `?download=1` records a download.                                                                   |

## Scripts

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | API and web app with live reload                          |
| `npm run build`     | builds the web app and the server                         |
| `npm start`         | runs the built server                                     |
| `npm run typecheck` | TypeScript checks for both apps                           |
| `npm run db:init`   | creates or updates the database tables                    |
| `npm run r2:cors`   | sets the bucket's CORS rules from `CORS_ORIGINS`          |
| `npm run agent:key` | creates an agent key: `-- --name "Claude" [--scope read]` |
| `npm run beautify`  | formats the code with Prettier                            |

## R2 free plan

Per Cloudflare account, per month: 10 GB of storage, 1 million Class A operations (uploads and lists) and 10 million Class B operations (reads). Egress is free. One upload costs 1 Class A operation (a multipart upload costs 2, plus 1 per part). One view or download costs 1 Class B operation, and video seeking adds a few more. Check Cloudflare's pricing page for current numbers.

## Notes

- There is no public sign-up. The drive is for its owner; the first account comes from `.env`.
- Deleting a file deletes the R2 object. The database keeps a soft-deleted row.
- View and download URLs are presigned and expire after 6 hours. The viewer page asks for fresh ones on every visit.
- Analytics days are counted in UTC.

## License

[MIT](LICENSE)
